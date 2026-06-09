const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const zipPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, "runtime", "vm-real-install-smoke-package.zip");
const zipSha256Path = `${zipPath}.sha256`;
const vmExtractHelperPath = path.join(path.dirname(zipPath), "VERIFY-AND-EXTRACT-VM-SMOKE.ps1");
const extractDir = path.join(root, "runtime", "vm-real-install-smoke-package-unzip-check");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runPowerShell(command) {
  const result = spawnSync("powershell.exe", ["-NoProfile", "-Command", command], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, "PowerShell command failed");
}

function runVerifier(packageDir) {
  const result = spawnSync(process.execPath, [
    path.join(root, "scripts", "verify-vm-real-install-smoke-package.js"),
    packageDir,
  ], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, "verify-vm-real-install-smoke-package.js failed for extracted zip");
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function psSingleQuoted(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

assert(fs.existsSync(zipPath), `VM smoke package zip missing: ${zipPath}`);
assert(fs.existsSync(zipSha256Path), `VM smoke package zip sha256 missing: ${zipSha256Path}`);
assert(fs.existsSync(vmExtractHelperPath), `VM smoke extract helper missing: ${vmExtractHelperPath}`);

const expectedHashLine = fs.readFileSync(zipSha256Path, "utf8").trim();
const actualHash = sha256File(zipPath);
assert(expectedHashLine === `${actualHash}  ${path.basename(zipPath)}`, "VM smoke package zip sha256 mismatch");
const helper = fs.readFileSync(vmExtractHelperPath, "utf8");
assert(helper.includes("Get-FileHash"), "VM smoke extract helper should verify the zip hash");
assert(helper.includes("Expand-Archive"), "VM smoke extract helper should unzip the package");
assert(helper.includes("SHA256SUMS.txt"), "VM smoke extract helper should verify extracted package SHA256SUMS");
assert(helper.includes("PACKAGE-ZIP-SHA256.txt"), "VM smoke extract helper should write package zip hash proof into the extracted package");
assert(helper.includes("Package file SHA256 mismatch"), "VM smoke extract helper should reject package file hash mismatches");
assert(helper.includes("Unsafe SHA256SUMS path"), "VM smoke extract helper should reject unsafe SHA256SUMS paths");
assert(helper.includes("release\\AI-Toolbox.exe"), "VM smoke extract helper should point to the release executable");
assert(!helper.includes("Start-Process"), "VM smoke extract helper must not launch the app automatically");
assert(!helper.includes("AI-Toolbox.exe\""), "VM smoke extract helper must not execute the app automatically");
const packageEvidenceWriterPath = path.join(extractDir, "WRITE-VM-SMOKE-EVIDENCE.ps1");
const packageEvidenceSelfCheckPath = path.join(extractDir, "TEST-VM-SMOKE-EVIDENCE.ps1");

fs.rmSync(extractDir, { recursive: true, force: true });
fs.mkdirSync(extractDir, { recursive: true });

runPowerShell([
  "$ErrorActionPreference='Stop'",
  `$zip=${psSingleQuoted(zipPath)}`,
  `$dest=${psSingleQuoted(extractDir)}`,
  "Expand-Archive -LiteralPath $zip -DestinationPath $dest -Force",
].join("; "));

runVerifier(extractDir);
fs.writeFileSync(path.join(extractDir, "PACKAGE-ZIP-SHA256.txt"), `${actualHash}\n`, "utf8");
assert(fs.readFileSync(path.join(extractDir, "PACKAGE-ZIP-SHA256.txt"), "utf8").trim() === actualHash, "extracted package zip hash proof should match the current zip");
assert(fs.existsSync(packageEvidenceWriterPath), "extracted package should include the VM evidence writer");
assert(fs.existsSync(packageEvidenceSelfCheckPath), "extracted package should include the VM evidence self-check");
const evidenceWriter = fs.readFileSync(packageEvidenceWriterPath, "utf8");
const evidenceSelfCheck = fs.readFileSync(packageEvidenceSelfCheckPath, "utf8");
assert(evidenceWriter.includes("vm-real-install-smoke.json"), "VM evidence writer should write the final evidence JSON");
assert(!evidenceWriter.includes("Start-Process"), "VM evidence writer must not launch the app");
assert(evidenceSelfCheck.includes("vm-real-install-smoke.json"), "VM evidence self-check should read the final evidence JSON");
assert(!evidenceSelfCheck.includes("Start-Process"), "VM evidence self-check must not launch the app");

console.log(`PASS VM real install smoke package zip verified: ${path.relative(root, zipPath)}`);
console.log(`PASS VM real install smoke package zip sha256 verified: ${path.relative(root, zipSha256Path)}`);
console.log(`PASS VM smoke extract helper verified: ${path.relative(root, vmExtractHelperPath)}`);
