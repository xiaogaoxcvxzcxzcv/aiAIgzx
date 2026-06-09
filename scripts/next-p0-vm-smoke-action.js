const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const transferDir = path.join(root, "runtime", "vm-real-install-smoke-transfer");
const returnInboxDir = path.join(root, "runtime", "vm-real-install-smoke-return-inbox");
const p0StatusPath = path.join(root, "runtime", "p0-status", "p0-status.json");
const zipSha256Path = path.join(transferDir, "vm-real-install-smoke-package.zip.sha256");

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

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

runNodeScript("verify-vm-real-install-smoke-ready.js");

assert(fs.existsSync(p0StatusPath), "P0 status report missing after readiness check");
assert(fs.existsSync(zipSha256Path), "VM smoke transfer zip sha256 missing after readiness check");

const p0 = readJson(p0StatusPath);
const zipSha256 = fs.readFileSync(zipSha256Path, "utf8").trim();

assert(p0.status === "blocked-by-vm-real-install-smoke", "next action script should only be used before real VM evidence is accepted");
assert(p0.summary?.completeCount === 9 && p0.summary?.requirementCount === 10, "expected P0 to remain 9/10 before VM evidence");

const lines = [
  "",
  "NEXT P0 ACTION: run the real desktop one-click install smoke in a clean Windows VM.",
  "",
  `Project: ${root}`,
  `Transfer folder to copy into the VM: ${transferDir}`,
  `Return inbox after the VM run: ${returnInboxDir}`,
  `Current package SHA-256: ${zipSha256}`,
  "",
  "Inside the clean VM:",
  "1. Copy the whole transfer folder into the VM.",
  "2. Double-click START-HERE-VM-SMOKE.cmd, or run:",
  "   powershell -ExecutionPolicy Bypass -File .\\START-HERE-VM-SMOKE.ps1",
  "3. Launch vm-real-install-smoke-package\\release\\AI-Toolbox.exe from the extracted package.",
  "4. Confirm the app opens environment detection first, login is locked before completion, then click one-click install/repair.",
  "5. After the run, double-click FINISH-HERE-VM-SMOKE-GUIDED.cmd for prompted evidence collection.",
  "   It auto-runs the read-only artifact finder if needed and then offers defaults for paths and RunId.",
  "   Optional manual inspection: double-click FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd before guided finish.",
  "   Advanced/manual fallback: execute FINISH-HERE-VM-SMOKE.ps1 or FINISH-HERE-VM-SMOKE.cmd with the required evidence paths and confirmation switches.",
  "",
  "Back in this project after the VM run:",
  "If the returned folder or JSON is not in a common location, double-click OPEN-VM-SMOKE-RETURN-INBOX.cmd and put it there.",
  "Double-click COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd",
  "It scans common returned-evidence locations, including runtime\\vm-real-install-smoke-return-inbox; Enter accepts the first discovered source, or type a candidate number.",
  "or run:",
  "node scripts\\collect-vm-real-install-smoke-evidence-guided.js",
  "Manual fallback:",
  "node scripts\\collect-vm-real-install-smoke-evidence.js",
  "",
  "P0 will remain 9/10 until runtime\\p0-status\\vm-real-install-smoke.json is collected and verified.",
];

console.log(lines.join("\n"));
