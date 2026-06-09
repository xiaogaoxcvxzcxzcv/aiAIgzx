const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const packageDir = path.join(root, "runtime", "vm-real-install-smoke-package");
const defaultZipPath = path.join(root, "runtime", "vm-real-install-smoke-package.zip");
const zipPath = process.argv[2] ? path.resolve(process.argv[2]) : defaultZipPath;
const zipSha256Path = `${zipPath}.sha256`;
const vmExtractHelperPath = path.join(path.dirname(zipPath), "VERIFY-AND-EXTRACT-VM-SMOKE.ps1");
const zipLockPath = `${zipPath}.lock`;
const zipTempPath = `${zipPath}.${process.pid}.tmp.zip`;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function runNodeScript(script) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script)], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, `${script} failed`);
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function psSingleQuoted(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function wait(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function acquireZipLock(timeoutMs = 120000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const fd = fs.openSync(zipLockPath, "wx");
      fs.writeFileSync(fd, `${process.pid}\n${new Date().toISOString()}\n`, "utf8");
      return fd;
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      wait(500);
    }
  }
  throw new Error(`Timed out waiting for VM smoke zip lock: ${zipLockPath}`);
}

function releaseZipLock(fd) {
  try {
    fs.closeSync(fd);
  } catch {
    // Lock may already be closed.
  }
  try {
    fs.rmSync(zipLockPath, { force: true });
  } catch {
    // A stale lock only blocks the next run until timeout; do not hide the main result.
  }
}

function replaceFileWithRetry(source, destination, attempts = 20) {
  for (let index = 0; index < attempts; index += 1) {
    try {
      if (fs.existsSync(destination)) fs.rmSync(destination, { force: true });
      fs.renameSync(source, destination);
      return;
    } catch (error) {
      if (!["EBUSY", "EPERM", "EACCES"].includes(error?.code) || index === attempts - 1) throw error;
      wait(500);
    }
  }
}

assert(isInside(path.join(root, "runtime"), zipPath), "VM smoke zip output must stay inside runtime/");

const lockFd = acquireZipLock();

try {
  runNodeScript("prepare-vm-real-install-smoke-package.js");
  runNodeScript("verify-vm-real-install-smoke-package.js");

  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  if (fs.existsSync(zipTempPath)) fs.rmSync(zipTempPath, { force: true });

  const command = [
    "$ErrorActionPreference='Stop'",
    `$source=${psSingleQuoted(packageDir)}`,
    `$zip=${psSingleQuoted(zipTempPath)}`,
    "Compress-Archive -Path (Join-Path $source '*') -DestinationPath $zip -Force",
    "Get-Item -LiteralPath $zip | Select-Object FullName,Length",
  ].join("; ");

  const result = spawnSync("powershell.exe", ["-NoProfile", "-Command", command], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, "Compress-Archive failed");
  assert(fs.existsSync(zipTempPath), `temporary zip not written: ${zipTempPath}`);
  replaceFileWithRetry(zipTempPath, zipPath);
  assert(fs.existsSync(zipPath), `zip not written: ${zipPath}`);

  const zipHash = sha256File(zipPath);
  fs.writeFileSync(zipSha256Path, `${zipHash}  ${path.basename(zipPath)}\n`, "utf8");
  fs.writeFileSync(vmExtractHelperPath, [
  "$ErrorActionPreference = 'Stop'",
  "$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path",
  "$ZipPath = Join-Path $ScriptDir 'vm-real-install-smoke-package.zip'",
  "$HashPath = Join-Path $ScriptDir 'vm-real-install-smoke-package.zip.sha256'",
  "$ExtractDir = Join-Path $ScriptDir 'vm-real-install-smoke-package'",
  "if (!(Test-Path -LiteralPath $ZipPath)) { throw \"Missing zip: $ZipPath\" }",
  "if (!(Test-Path -LiteralPath $HashPath)) { throw \"Missing hash file: $HashPath\" }",
  "$Expected = (Get-Content -LiteralPath $HashPath -Raw).Trim().Split(' ')[0]",
  "$Actual = (Get-FileHash -LiteralPath $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()",
  "if ($Expected -ne $Actual) { throw \"Zip SHA256 mismatch. Expected $Expected but got $Actual\" }",
  "if (Test-Path -LiteralPath $ExtractDir) { Remove-Item -LiteralPath $ExtractDir -Recurse -Force }",
  "New-Item -ItemType Directory -Path $ExtractDir | Out-Null",
  "Expand-Archive -LiteralPath $ZipPath -DestinationPath $ExtractDir -Force",
  "$PackageZipHashPath = Join-Path $ExtractDir 'PACKAGE-ZIP-SHA256.txt'",
  "[System.IO.File]::WriteAllText($PackageZipHashPath, $Actual + [Environment]::NewLine, (New-Object System.Text.UTF8Encoding($false)))",
  "$SumsPath = Join-Path $ExtractDir 'SHA256SUMS.txt'",
  "if (!(Test-Path -LiteralPath $SumsPath)) { throw \"Missing package SHA256SUMS after extract: $SumsPath\" }",
  "$VerifiedCount = 0",
  "Get-Content -LiteralPath $SumsPath | ForEach-Object {",
  "  $Line = $_.Trim()",
  "  if ([string]::IsNullOrWhiteSpace($Line)) { return }",
  "  $Parts = $Line -split '\\s+', 2",
  "  if ($Parts.Count -ne 2) { throw \"Invalid SHA256SUMS line: $Line\" }",
  "  $ExpectedFileHash = $Parts[0].ToLowerInvariant()",
  "  $RelativeFile = $Parts[1] -replace '/', '\\'",
  "  if ($RelativeFile.StartsWith('..') -or [System.IO.Path]::IsPathRooted($RelativeFile)) { throw \"Unsafe SHA256SUMS path: $RelativeFile\" }",
  "  $FilePath = Join-Path $ExtractDir $RelativeFile",
  "  if (!(Test-Path -LiteralPath $FilePath)) { throw \"Missing package file listed in SHA256SUMS: $FilePath\" }",
  "  $ActualFileHash = (Get-FileHash -LiteralPath $FilePath -Algorithm SHA256).Hash.ToLowerInvariant()",
  "  if ($ExpectedFileHash -ne $ActualFileHash) { throw \"Package file SHA256 mismatch for $RelativeFile. Expected $ExpectedFileHash but got $ActualFileHash\" }",
  "  $VerifiedCount += 1",
  "}",
  "if ($VerifiedCount -lt 3) { throw \"Expected at least 3 package files in SHA256SUMS, verified $VerifiedCount\" }",
  "$ExePath = Join-Path $ExtractDir 'release\\AI-Toolbox.exe'",
  "if (!(Test-Path -LiteralPath $ExePath)) { throw \"Missing release executable after extract: $ExePath\" }",
  "Write-Host \"PASS zip and package SHA256SUMS verified and extracted.\"",
  "Write-Host \"Run this in the clean VM only:\"",
  "Write-Host $ExePath",
  "",
].join("\r\n"), "utf8");

  console.log(`PASS VM real install smoke package zip written: ${path.relative(root, zipPath)}`);
  console.log(`PASS VM real install smoke package zip sha256 written: ${path.relative(root, zipSha256Path)}`);
  console.log(`PASS VM smoke helper written: ${path.relative(root, vmExtractHelperPath)}`);
  console.log(`INFO zip sha256: ${zipHash}`);
} finally {
  try {
    if (fs.existsSync(zipTempPath)) fs.rmSync(zipTempPath, { force: true });
  } catch {
    // Temporary zip cleanup should not mask the main result.
  }
  releaseZipLock(lockFd);
}
