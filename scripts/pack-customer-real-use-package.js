const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const buildBinDir = path.join(root, "build", "bin");
const helperDir = path.join(runtimeDir, "customer-desktop-diagnostics-helper");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function timestamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function psSingleQuoted(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function cleanEnv(extra = {}) {
  const env = {};
  const seen = new Set();
  for (const [key, value] of Object.entries(process.env)) {
    const normalized = key.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    env[key] = value;
  }
  for (const [key, value] of Object.entries(extra)) {
    for (const existing of Object.keys(env)) {
      if (existing.toLowerCase() === key.toLowerCase()) delete env[existing];
    }
    env[key] = value;
  }
  return env;
}

function runNodeScript(script, args = []) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    env: cleanEnv(),
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, `${script} failed`);
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex").toUpperCase();
}

function copyRecursive(source, target) {
  const stat = fs.statSync(source);
  if (stat.isDirectory()) {
    fs.mkdirSync(target, { recursive: true });
    for (const entry of fs.readdirSync(source)) {
      copyRecursive(path.join(source, entry), path.join(target, entry));
    }
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

const stamp = timestamp();
const packageName = `AI-Code-Hub-customer-real-use-job-retry-fix-${stamp}`;
const packageDir = path.join(runtimeDir, packageName);
const zipPath = path.join(runtimeDir, `${packageName}.zip`);
const shaPath = `${zipPath}.sha256`;

assert(fs.existsSync(path.join(buildBinDir, "AI-Toolbox.exe")), "build/bin/AI-Toolbox.exe missing; run build first");
assert(fs.existsSync(path.join(buildBinDir, "env", "manifest.json")), "build/bin/env/manifest.json missing; run build first");
assert(fs.existsSync(path.join(buildBinDir, "sidecars", "env-sidecar.exe")), "build/bin/sidecars/env-sidecar.exe missing; run build first");

runNodeScript("write-customer-desktop-diagnostics.js", [helperDir]);

fs.rmSync(packageDir, { recursive: true, force: true });
fs.mkdirSync(packageDir, { recursive: true });
copyRecursive(path.join(buildBinDir, "AI-Toolbox.exe"), path.join(packageDir, "AI-Toolbox.exe"));
copyRecursive(path.join(buildBinDir, "env"), path.join(packageDir, "env"));
copyRecursive(path.join(buildBinDir, "sidecars"), path.join(packageDir, "sidecars"));
for (const helperFile of ["COLLECT-DESKTOP-DIAGNOSTICS.cmd", "COLLECT-DESKTOP-DIAGNOSTICS.ps1", "README-DIAGNOSTICS.txt"]) {
  copyRecursive(path.join(helperDir, helperFile), path.join(packageDir, helperFile));
}

fs.writeFileSync(path.join(packageDir, "README-FIRST.txt"), [
  "AI Code Hub customer real-use package",
  "",
  "1. Extract this zip to a normal folder.",
  "2. Double-click AI-Toolbox.exe.",
  "3. The first screen should be environment detection.",
  "4. Click one-click install/repair to run the real customer flow.",
  "5. If anything fails or gets stuck, double-click COLLECT-DESKTOP-DIAGNOSTICS.cmd and send back the generated desktop-diagnostics-* folder.",
  "",
  "This build includes job retry cleanup: failed real install runs should release locks and return to a retryable state.",
  "",
].join("\r\n"), "utf8");

fs.rmSync(zipPath, { force: true });
const command = [
  "$ErrorActionPreference='Stop'",
  `$source=${psSingleQuoted(packageDir)}`,
  `$zip=${psSingleQuoted(zipPath)}`,
  "Compress-Archive -Path (Join-Path $source '*') -DestinationPath $zip -Force",
  "Get-Item -LiteralPath $zip | Select-Object FullName,Length",
].join("; ");
const result = spawnSync("powershell.exe", ["-NoProfile", "-Command", command], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
  env: cleanEnv(),
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
assert(result.status === 0, "Compress-Archive failed");
assert(fs.existsSync(zipPath), "customer zip was not written");

const sha = sha256File(zipPath);
fs.writeFileSync(shaPath, `${sha}  ${path.basename(zipPath)}\n`, "utf8");
console.log(`PASS customer real-use package written: ${path.relative(root, zipPath)}`);
console.log(`PASS customer real-use package sha256: ${sha}`);
