const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const transferZipSha256Path = path.join(
  root,
  "runtime",
  "vm-real-install-smoke-transfer",
  "vm-real-install-smoke-package.zip.sha256",
);
const p0StatusPath = path.join(root, "runtime", "p0-status", "p0-status.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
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

// Order matters: collection fixtures intentionally create and remove fixture
// evidence/package artifacts, so the final transfer folder must be regenerated
// after fixture coverage runs.
runNodeScript("verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js");
runNodeScript("verify-vm-real-install-smoke-evidence-collection-fixtures.js");
runNodeScript("verify-vm-real-install-smoke-evidence-fixtures.js");
runNodeScript("stage-vm-real-install-smoke-transfer.js");
runNodeScript("verify-vm-real-install-smoke-transfer.js");
runNodeScript("verify-release-layout.js");
runNodeScript("verify-p0-status-report.js");

assert(fs.existsSync(transferZipSha256Path), "final VM smoke transfer zip sha256 missing");
assert(fs.existsSync(p0StatusPath), "final P0 status report missing");

const report = JSON.parse(fs.readFileSync(p0StatusPath, "utf8"));
const zipSha256 = fs.readFileSync(transferZipSha256Path, "utf8").trim();

assert(report.status === "blocked-by-vm-real-install-smoke", "VM smoke ready check should leave P0 blocked until real VM evidence returns");
assert(report.summary?.completeCount === 9 && report.summary?.requirementCount === 10, "VM smoke ready check should leave P0 at 9/10");
assert((report.blockers || []).length === 1 && report.blockers[0] === "vm-real-install-smoke-required", "VM smoke ready check should leave only the VM smoke blocker");

console.log("PASS VM real install smoke ready bundle verified");
console.log(`INFO transfer zip sha256: ${zipSha256}`);
