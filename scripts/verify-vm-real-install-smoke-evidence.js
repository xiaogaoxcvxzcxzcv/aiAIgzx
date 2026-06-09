const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const evidencePath = process.env.AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH ||
  path.join(root, "runtime", "p0-status", "vm-real-install-smoke.json");
const reportPath = path.join(root, "runtime", "p0-status", "p0-status.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const result = spawnSync(process.execPath, [path.join(root, "scripts", "write-p0-status-report.js")], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
  env: {
    ...process.env,
    AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH: evidencePath,
  },
});

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
assert(result.status === 0, "write-p0-status-report.js should complete successfully");

const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
const smoke = report.vmRealInstallSmoke || {};

assert(smoke.path === path.resolve(evidencePath), "P0 report should read the requested VM smoke evidence path");
assert(smoke.exists === true, `VM smoke evidence file is missing: ${evidencePath}`);
assert(smoke.valid === true, `VM smoke evidence is invalid: ${(smoke.missing || []).join(", ")}`);
assert(report.status === "p0-complete", "valid VM smoke evidence should complete P0");
assert(!report.blockers.includes("vm-real-install-smoke-required"), "valid VM smoke evidence should clear VM smoke blocker");
assert(report.requirements?.find((item) => item.id === "real-install-vm-smoke")?.status === "complete", "VM smoke requirement should be complete");

console.log("PASS VM real install smoke evidence verified");
