const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const copyScriptPath = path.join(root, "scripts", "copy-vm-real-install-smoke-transfer.js");
const cmdPath = path.join(root, "COPY-P0-VM-SMOKE-TRANSFER.cmd");
const fixtureRoot = path.join(path.dirname(root), "vm-smoke-transfer-copy-fixture");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runNodeScript(script, args = [], options = {}) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    ...options,
  });
  if (options.printOutput !== false) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }
  return result;
}

assert(fs.existsSync(copyScriptPath), "transfer copier script missing");
assert(fs.existsSync(cmdPath), "transfer copier cmd missing");

const copyScript = fs.readFileSync(copyScriptPath, "utf8");
const cmd = fs.readFileSync(cmdPath, "utf8");

assert(copyScript.includes("verify-vm-real-install-smoke-ready.js"), "copier should refresh and verify readiness before copying");
assert(copyScript.includes("verify-vm-real-install-smoke-transfer.js"), "copier should verify the copied transfer folder");
assert(copyScript.includes("destination must be outside the project folder"), "copier should reject in-project destinations");
assert(copyScript.includes("assertNoReturnedEvidenceWouldBeOverwritten"), "copier should check for returned VM evidence before overwriting a transfer folder");
assert(copyScript.includes("COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd"), "copier should tell operators to collect evidence before overwriting");
assert(copyScript.indexOf("assertNoReturnedEvidenceWouldBeOverwritten(destinationTransferDir)") < copyScript.indexOf('runNodeScript("verify-vm-real-install-smoke-ready.js")'), "copier should reject existing evidence before refreshing transfer artifacts");
assert(copyScript.includes("fs.cpSync(source, target, { recursive: true })"), "copier should copy the full transfer folder recursively");
assert(!copyScript.includes("AI-Toolbox.exe") || copyScript.includes("does not launch"), "copier must not launch the desktop app");
assert(!copyScript.includes("Start-Process"), "copier must not launch processes directly");
assert(cmd.includes("copy-vm-real-install-smoke-transfer.js"), "copier cmd should call the Node copier");
assert(cmd.includes("does not launch AI-Toolbox.exe"), "copier cmd should preserve non-launch safety");
assert(cmd.includes("does not run installation"), "copier cmd should preserve non-install safety");
assert(cmd.includes("set /p DEST="), "copier cmd should prompt for a destination when none is provided");
assert(cmd.includes("pause"), "copier cmd should keep the console open");

fs.rmSync(fixtureRoot, { recursive: true, force: true });

const copyResult = runNodeScript("copy-vm-real-install-smoke-transfer.js", [fixtureRoot]);
assert(copyResult.status === 0, "copier should copy to a fixture outside the project root");
assert(copyResult.stdout.includes("PASS VM smoke transfer copied and verified"), "copier should report copied transfer verification");
assert(fs.existsSync(path.join(fixtureRoot, "vm-real-install-smoke-transfer", "NEXT-ACTION.txt")), "copied transfer should include NEXT-ACTION.txt");
assert(fs.existsSync(path.join(fixtureRoot, "vm-real-install-smoke-transfer", "START-HERE-VM-SMOKE.cmd")), "copied transfer should include START-HERE cmd");
assert(fs.existsSync(path.join(fixtureRoot, "vm-real-install-smoke-transfer", "vm-real-install-smoke-package.zip")), "copied transfer should include package zip");

const inProjectResult = runNodeScript("copy-vm-real-install-smoke-transfer.js", [path.join(root, "bad-in-project-copy")], {
  printOutput: false,
});
assert(inProjectResult.status !== 0, "copier should reject in-project destinations");
assert((inProjectResult.stderr + inProjectResult.stdout).includes("destination must be outside the project folder"), "in-project rejection should explain the destination rule");

const evidenceGuardRoot = path.join(path.dirname(root), "vm-smoke-transfer-evidence-guard-fixture");
const evidenceGuardTransfer = path.join(evidenceGuardRoot, "vm-real-install-smoke-transfer");
fs.rmSync(evidenceGuardRoot, { recursive: true, force: true });
fs.mkdirSync(evidenceGuardTransfer, { recursive: true });
fs.writeFileSync(path.join(evidenceGuardTransfer, "vm-real-install-smoke.json"), JSON.stringify({ verified: true }), "utf8");
const evidenceGuardResult = runNodeScript("copy-vm-real-install-smoke-transfer.js", [evidenceGuardRoot], {
  printOutput: false,
});
assert(evidenceGuardResult.status !== 0, "copier should reject overwriting returned VM evidence");
assert((evidenceGuardResult.stderr + evidenceGuardResult.stdout).includes("destination transfer folder already contains returned VM evidence"), "evidence overwrite rejection should explain the evidence blocker");
assert((evidenceGuardResult.stderr + evidenceGuardResult.stdout).includes("COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd"), "evidence overwrite rejection should point to the guided collector");
fs.rmSync(evidenceGuardRoot, { recursive: true, force: true });

fs.rmSync(fixtureRoot, { recursive: true, force: true });

console.log("PASS VM real install smoke transfer copier verified");
