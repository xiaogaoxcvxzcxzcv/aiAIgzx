const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const collectScriptPath = path.join(root, "scripts", "collect-vm-real-install-smoke-evidence.js");
const transferReadmePath = path.join(root, "runtime", "vm-real-install-smoke-transfer", "README-TRANSFER.md");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(fs.existsSync(collectScriptPath), "evidence collection script missing");

const script = fs.readFileSync(collectScriptPath, "utf8");

assert(script.includes("vm-real-install-smoke-transfer"), "collector should default to the transfer folder");
assert(script.includes("function evidenceCandidatesFromDirectory"), "collector should support a returned transfer folder path");
assert(script.includes("fs.statSync(resolved).isDirectory()"), "collector should detect directory arguments");
assert(script.includes("defaultTransferRootEvidencePath"), "collector should first look for evidence copied to the transfer root");
assert(script.includes("vm-real-install-smoke-package"), "collector should look inside the returned package folder");
assert(script.includes("evidence"), "collector should look inside the evidence folder");
assert(script.includes("vm-real-install-smoke.json"), "collector should collect the VM evidence JSON");
assert(script.includes("accept-vm-real-install-smoke-evidence.js"), "collector should reuse the strict accept script");
assert(script.includes("verify-vm-real-install-smoke-evidence.js"), "collector should verify evidence already at the default path");
assert(script.includes("operatorConfirmedAllEvidenceChecked"), "collector should require explicit operator confirmation");
assert(script.includes("package.zipSha256"), "collector should require package zip evidence binding");
assert(script.includes("replace(/^\\uFEFF/, \"\")"), "collector should tolerate UTF-8 BOM");
assert(script.includes("You can also pass the returned transfer folder"), "collector should document directory collection in its error message");
assert(!script.includes("AI-Toolbox.exe"), "collector must not launch the desktop app");
assert(!script.includes("Start-Process"), "collector must not start processes except Node verifier scripts");

if (fs.existsSync(transferReadmePath)) {
  const readme = fs.readFileSync(transferReadmePath, "utf8");
assert(readme.includes("collect-vm-real-install-smoke-evidence.js"), "transfer README should mention the collector command");
  assert(readme.includes("copy this whole transfer folder back"), "transfer README should mention returning the whole transfer folder");
  assert(readme.includes("FINISH-HERE-VM-SMOKE.ps1"), "transfer README should mention the VM finish helper");
}

console.log("PASS VM real install smoke evidence collection verified");
