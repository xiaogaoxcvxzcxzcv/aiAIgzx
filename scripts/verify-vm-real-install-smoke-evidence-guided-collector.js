const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const scriptPath = path.join(root, "scripts", "collect-vm-real-install-smoke-evidence-guided.js");
const cmdPath = path.join(root, "COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd");
const openReturnInboxCmdPath = path.join(root, "OPEN-VM-SMOKE-RETURN-INBOX.cmd");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(fs.existsSync(scriptPath), "guided evidence collector missing");
assert(fs.existsSync(cmdPath), "guided evidence collector cmd wrapper missing");
assert(fs.existsSync(openReturnInboxCmdPath), "VM smoke return inbox opener missing");

const script = fs.readFileSync(scriptPath, "utf8");
const cmd = fs.readFileSync(cmdPath, "utf8");
const openReturnInboxCmd = fs.readFileSync(openReturnInboxCmdPath, "utf8");

assert(script.includes("readline/promises"), "guided collector should prompt with readline");
assert(script.includes("defaultTransferDir"), "guided collector should expose the default transfer folder");
assert(script.includes("runtime") && script.includes("vm-real-install-smoke-transfer"), "guided collector should default to the runtime transfer folder");
assert(script.includes("Returned transfer folder, evidence JSON path, or candidate number"), "guided collector should ask for folder, JSON, or candidate number");
assert(script.includes("function cleanInputPath"), "guided collector should normalize quoted pasted Windows paths");
assert(script.includes("collect-vm-real-install-smoke-evidence.js"), "guided collector should delegate to the strict collector");
assert(script.includes("candidateEvidencePaths"), "guided collector should preview folder evidence candidates");
assert(script.includes("vm-real-install-smoke-package") && script.includes("evidence"), "guided collector should preview package evidence path");
assert(script.includes("commonSearchRoots"), "guided collector should define common returned-evidence search roots");
assert(script.includes("returnInboxDir"), "guided collector should define a fixed project-side return inbox");
assert(script.includes("vm-real-install-smoke-return-inbox"), "guided collector should scan the fixed return inbox");
assert(script.includes("fs.mkdirSync(returnInboxDir"), "guided collector should create the return inbox before prompting");
assert(script.includes("Return inbox:"), "guided collector should print the return inbox path");
assert(script.includes("Copy the returned VM transfer folder or vm-real-install-smoke.json into the return inbox"), "guided collector should tell operators how to use the return inbox");
assert(script.includes("discoveredEvidenceSources"), "guided collector should discover returned evidence before prompting");
assert(script.includes("Desktop") && script.includes("Downloads"), "guided collector should scan common desktop/download return locations");
assert(script.includes("pushOneLevelReturnCandidates"), "guided collector should scan one level below common return locations");
assert(script.includes("Discovered returned evidence candidates"), "guided collector should print discovered evidence candidates");
assert(script.includes("defaultSource = discovered[0]?.source || defaultTransferDir"), "guided collector should default to the first discovered source");
assert(script.includes("Enter for default source"), "guided collector should tell operators Enter accepts the discovered/default source");
assert(script.includes("function resolveSourceAnswer"), "guided collector should resolve Enter, number, or path answers");
assert(script.includes("module.exports"), "guided collector should export helper functions for fixture verification");
assert(script.includes("require.main === module"), "guided collector should not run prompts when required by fixture tests");
assert(script.includes("candidate number out of range"), "guided collector should reject out-of-range candidate numbers");
assert(script.includes("candidate number"), "guided collector prompt should allow selecting discovered candidates by number");
assert(script.includes("discovered[index - 1]"), "guided collector should map number answers to discovered candidates");
assert(script.includes("No evidence candidate found yet"), "guided collector should explain missing preview evidence");
assert(!script.includes("AI-Toolbox.exe"), "guided collector must not launch the desktop app");
assert(!script.includes("Start-Process"), "guided collector must not start processes except Node verifier scripts");
assert(cmd.includes("collect-vm-real-install-smoke-evidence-guided.js"), "guided collector cmd should call the Node guided collector");
assert(cmd.includes("pause"), "guided collector cmd should keep the console open");
assert(!cmd.includes("AI-Toolbox.exe"), "guided collector cmd must not launch the desktop app");
assert(!cmd.includes("Start-Process"), "guided collector cmd must not start processes directly");
assert(openReturnInboxCmd.includes("vm-real-install-smoke-return-inbox"), "return inbox opener should create/open the fixed inbox");
assert(openReturnInboxCmd.includes("COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd"), "return inbox opener should point to guided collection next");
assert(openReturnInboxCmd.includes("mkdir"), "return inbox opener should create the inbox if missing");
assert(openReturnInboxCmd.includes("start"), "return inbox opener should open the inbox in Explorer");
assert(openReturnInboxCmd.includes("pause"), "return inbox opener should keep the console open");
assert(!openReturnInboxCmd.includes("AI-Toolbox.exe"), "return inbox opener must not launch the desktop app");

const fixtureVerifierPath = path.join(root, "scripts", "verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js");
assert(fs.existsSync(fixtureVerifierPath), "guided collector fixture verifier missing");
const fixtureVerifier = fs.readFileSync(fixtureVerifierPath, "utf8");
assert(fixtureVerifier.includes("resolveSourceAnswer"), "guided collector fixture verifier should test candidate-number selection");
assert(fixtureVerifier.includes("one-level scan should include nested returned transfer folders"), "guided collector fixture verifier should test one-level transfer discovery");
assert(fixtureVerifier.includes("one-level scan should include nested direct evidence JSON files"), "guided collector fixture verifier should test one-level JSON discovery");
assert(fixtureVerifier.includes("candidate number out of range"), "guided collector fixture verifier should test out-of-range candidate rejection");

console.log("PASS VM real install smoke guided evidence collector verified");
