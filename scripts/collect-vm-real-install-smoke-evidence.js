const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const transferDir = path.join(runtimeDir, "vm-real-install-smoke-transfer");
const defaultTransferRootEvidencePath = path.join(transferDir, "vm-real-install-smoke.json");
const defaultTransferPackageEvidencePath = path.join(
  transferDir,
  "vm-real-install-smoke-package",
  "evidence",
  "vm-real-install-smoke.json",
);
const defaultEvidencePath = path.join(runtimeDir, "p0-status", "vm-real-install-smoke.json");
const sourceArg = process.argv[2];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function evidenceCandidatesFromDirectory(dir) {
  return [
    path.join(dir, "vm-real-install-smoke.json"),
    path.join(dir, "vm-real-install-smoke-package", "evidence", "vm-real-install-smoke.json"),
  ];
}

function firstExisting(paths) {
  return paths.find((file) => fs.existsSync(file)) || paths[0];
}

function resolveSourcePath(arg) {
  if (!arg) {
    return firstExisting([defaultTransferRootEvidencePath, defaultTransferPackageEvidencePath]);
  }

  const resolved = path.resolve(arg);
  if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
    return firstExisting(evidenceCandidatesFromDirectory(resolved));
  }
  return resolved;
}

const sourcePath = resolveSourcePath(sourceArg);

function runNodeScript(script, args = []) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, `${script} failed`);
}

function readJsonFileAllowBom(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

assert(fs.existsSync(sourcePath), [
  `VM smoke evidence not found: ${sourcePath}`,
  "After the clean VM run, use FINISH-HERE-VM-SMOKE.ps1 so vm-real-install-smoke.json is copied to the transfer folder root, or pass the JSON path explicitly:",
  "node scripts\\collect-vm-real-install-smoke-evidence.js C:\\path\\to\\vm-real-install-smoke.json",
  "You can also pass the returned transfer folder:",
  "node scripts\\collect-vm-real-install-smoke-evidence.js C:\\path\\to\\vm-real-install-smoke-transfer",
].join("\n"));

const sourceEvidence = readJsonFileAllowBom(sourcePath);
assert(sourceEvidence.schemaVersion === "2026.06-p0-vm-real-install-smoke.v1", "source evidence schema mismatch");
assert(sourceEvidence.verified === true, "source evidence must be verified=true after the clean VM run");
assert(sourceEvidence.operatorConfirmedAllEvidenceChecked === true, "source evidence must confirm every checklist item was checked");
assert(sourceEvidence.package?.zipSha256, "source evidence must include package.zipSha256 from PACKAGE-ZIP-SHA256.txt");

if (path.resolve(sourcePath) === path.resolve(defaultEvidencePath)) {
  runNodeScript("verify-vm-real-install-smoke-evidence.js");
  runNodeScript("verify-p0-status-report.js");
} else {
  runNodeScript("accept-vm-real-install-smoke-evidence.js", [sourcePath]);
}

console.log(`PASS VM real install smoke evidence collected from: ${path.relative(root, sourcePath)}`);
