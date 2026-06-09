const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const transferDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(runtimeDir, "vm-real-install-smoke-transfer");

const requiredFiles = [
  "vm-real-install-smoke-package.zip",
  "vm-real-install-smoke-package.zip.sha256",
  "VERIFY-AND-EXTRACT-VM-SMOKE.ps1",
  "START-HERE-VM-SMOKE.ps1",
  "START-HERE-VM-SMOKE.cmd",
  "FINISH-HERE-VM-SMOKE.ps1",
  "FINISH-HERE-VM-SMOKE.cmd",
  "FINISH-HERE-VM-SMOKE-GUIDED.ps1",
  "FINISH-HERE-VM-SMOKE-GUIDED.cmd",
  "FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1",
  "FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd",
  "vm-real-install-smoke-handoff.md",
  "vm-real-install-smoke-handoff.json",
  "README-TRANSFER.md",
  "NEXT-ACTION.txt",
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function transferPath(file) {
  return path.join(transferDir, file);
}

function runtimePath(file) {
  return path.join(runtimeDir, file);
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

assert(fs.existsSync(transferDir), `VM smoke transfer folder missing: ${transferDir}`);

for (const file of requiredFiles) {
  assert(fs.existsSync(transferPath(file)), `transfer file missing: ${file}`);
}

for (const file of requiredFiles.filter((file) => ![
  "README-TRANSFER.md",
  "NEXT-ACTION.txt",
  "START-HERE-VM-SMOKE.ps1",
  "START-HERE-VM-SMOKE.cmd",
  "FINISH-HERE-VM-SMOKE.ps1",
  "FINISH-HERE-VM-SMOKE.cmd",
  "FINISH-HERE-VM-SMOKE-GUIDED.ps1",
  "FINISH-HERE-VM-SMOKE-GUIDED.cmd",
  "FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1",
  "FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd",
].includes(file))) {
  assert(fs.existsSync(runtimePath(file)), `runtime source file missing: ${file}`);
  const source = fs.readFileSync(runtimePath(file));
  const staged = fs.readFileSync(transferPath(file));
  assert(source.equals(staged), `transfer file is stale: ${file}`);
}

const expectedHashLine = fs.readFileSync(transferPath("vm-real-install-smoke-package.zip.sha256"), "utf8").trim();
const actualHash = sha256File(transferPath("vm-real-install-smoke-package.zip"));
assert(expectedHashLine === `${actualHash}  vm-real-install-smoke-package.zip`, "transfer zip hash mismatch");

const readme = fs.readFileSync(transferPath("README-TRANSFER.md"), "utf8");
const nextAction = fs.readFileSync(transferPath("NEXT-ACTION.txt"), "utf8");
const startHere = fs.readFileSync(transferPath("START-HERE-VM-SMOKE.ps1"), "utf8");
const startCmd = fs.readFileSync(transferPath("START-HERE-VM-SMOKE.cmd"), "utf8");
const finishHere = fs.readFileSync(transferPath("FINISH-HERE-VM-SMOKE.ps1"), "utf8");
const finishCmd = fs.readFileSync(transferPath("FINISH-HERE-VM-SMOKE.cmd"), "utf8");
const finishGuided = fs.readFileSync(transferPath("FINISH-HERE-VM-SMOKE-GUIDED.ps1"), "utf8");
const finishGuidedCmd = fs.readFileSync(transferPath("FINISH-HERE-VM-SMOKE-GUIDED.cmd"), "utf8");
const findArtifacts = fs.readFileSync(transferPath("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1"), "utf8");
const findArtifactsCmd = fs.readFileSync(transferPath("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd"), "utf8");
assert(readme.includes("Copy this whole folder into a clean Windows VM"), "transfer README should explain folder copy");
assert(readme.includes("Do not run the real smoke on the developer host."), "transfer README should preserve host safety warning");
assert(readme.includes("START-HERE-VM-SMOKE.ps1"), "transfer README should document the fast-start VM helper");
assert(readme.includes("START-HERE-VM-SMOKE.cmd"), "transfer README should document the double-click VM helper");
assert(readme.includes("FINISH-HERE-VM-SMOKE.ps1"), "transfer README should document the finish VM helper");
assert(readme.includes("FINISH-HERE-VM-SMOKE.cmd"), "transfer README should document the double-click finish VM helper");
assert(readme.includes("FINISH-HERE-VM-SMOKE-GUIDED.cmd"), "transfer README should document the guided finish VM helper");
assert(readme.includes("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd"), "transfer README should document the evidence artifact finder");
assert(readme.includes("auto-runs the read-only artifact finder"), "transfer README should explain guided finish auto-runs the finder");
assert(readme.includes("VERIFY-AND-EXTRACT-VM-SMOKE.ps1"), "transfer README should name the VM extraction helper");
assert(readme.includes("PACKAGE-ZIP-SHA256.txt"), "transfer README should mention package zip hash proof");
assert(readme.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "transfer README should mention evidence writer");
assert(readme.includes("TEST-VM-SMOKE-EVIDENCE.ps1"), "transfer README should mention VM evidence self-check");
assert(readme.includes("collect-vm-real-install-smoke-evidence.js"), "transfer README should include evidence collection command");
assert(readme.includes(expectedHashLine), "transfer README should include the current zip hash");
assert(nextAction.includes("AI Code Hub P0 VM Smoke Next Action"), "NEXT-ACTION should have a clear title");
assert(nextAction.includes("START-HERE-VM-SMOKE.cmd"), "NEXT-ACTION should tell the operator how to start");
assert(nextAction.includes("AI-Toolbox.exe"), "NEXT-ACTION should tell the operator to launch the app");
assert(nextAction.includes("FINISH-HERE-VM-SMOKE-GUIDED.cmd"), "NEXT-ACTION should prefer guided finish");
assert(nextAction.includes("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd"), "NEXT-ACTION should name the evidence artifact finder");
assert(nextAction.includes("auto-runs the read-only artifact finder"), "NEXT-ACTION should explain guided finish auto-runs the finder");
assert(nextAction.includes("collect-vm-real-install-smoke-evidence-guided.js"), "NEXT-ACTION should prefer guided collection after return");
assert(nextAction.includes(expectedHashLine), "NEXT-ACTION should include the current zip hash");
assert(startHere.includes("Do not run the real smoke on the developer host."), "START-HERE helper should preserve developer-host safety warning");
assert(startHere.includes("VERIFY-AND-EXTRACT-VM-SMOKE.ps1"), "START-HERE helper should run the extract helper");
assert(startHere.includes("EVIDENCE-CHECKLIST.md"), "START-HERE helper should point to the evidence checklist");
assert(startHere.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "START-HERE helper should point to the evidence writer");
assert(startHere.includes("TEST-VM-SMOKE-EVIDENCE.ps1"), "START-HERE helper should point to the evidence self-check");
assert(startHere.includes("-LaunchApp") && startHere.includes("-ConfirmCleanVm"), "START-HERE helper should require explicit clean-VM confirmation before launching");
assert(startHere.includes("Start-Process -FilePath $AppPath"), "START-HERE helper should only launch through the explicit app path");
assert(startCmd.includes("START-HERE-VM-SMOKE.ps1"), "START-HERE cmd should wrap the PowerShell helper");
assert(startCmd.includes("ExecutionPolicy Bypass"), "START-HERE cmd should bypass local script policy only for the helper");
assert(startCmd.includes("Do not run the real smoke on the developer host."), "START-HERE cmd should preserve developer-host safety warning");
assert(startCmd.includes("pause"), "START-HERE cmd should keep the console open for the operator");
assert(!startCmd.includes("AI-Toolbox.exe"), "START-HERE cmd must not launch the app directly");
assert(finishHere.includes("Do not run the real smoke on the developer host."), "FINISH-HERE helper should preserve developer-host safety warning");
assert(finishHere.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "FINISH-HERE helper should run the evidence writer");
assert(finishHere.includes("TEST-VM-SMOKE-EVIDENCE.ps1"), "FINISH-HERE helper should run the evidence self-check");
assert(finishHere.includes("Copy-Item -LiteralPath $PackageEvidencePath -Destination $ReturnedEvidencePath"), "FINISH-HERE helper should copy evidence to transfer root");
assert(finishHere.includes("ConfirmGateEvidenceChecked"), "FINISH-HERE helper should require gate confirmation passthrough");
assert(finishHere.includes("ConfirmFlowEvidenceChecked"), "FINISH-HERE helper should require flow confirmation passthrough");
assert(finishHere.includes("ConfirmItemEvidenceChecked"), "FINISH-HERE helper should require item confirmation passthrough");
assert(finishHere.includes("ConfirmArtifactsCollected"), "FINISH-HERE helper should require artifact confirmation passthrough");
assert(finishHere.includes("ConfirmAllEvidenceChecked"), "FINISH-HERE helper should require final operator confirmation passthrough");
assert(!finishHere.includes("Start-Process"), "FINISH-HERE helper must not launch the app");
assert(finishCmd.includes("FINISH-HERE-VM-SMOKE.ps1"), "FINISH-HERE cmd should wrap the PowerShell helper");
assert(finishCmd.includes("ExecutionPolicy Bypass"), "FINISH-HERE cmd should bypass local script policy only for the helper");
assert(finishCmd.includes("if \"%~1\"==\"\""), "FINISH-HERE cmd should show usage instead of running without evidence args");
assert(finishCmd.includes("Usage:"), "FINISH-HERE cmd should print usage when arguments are missing");
assert(finishCmd.includes("ConfirmAllEvidenceChecked"), "FINISH-HERE cmd usage should include confirmation switches");
assert(finishCmd.includes("pause"), "FINISH-HERE cmd should keep the console open for the operator");
assert(finishCmd.includes("does not launch AI-Toolbox.exe"), "FINISH-HERE cmd should state that it does not launch the app");
assert(!finishCmd.includes("Start-Process"), "FINISH-HERE cmd must not launch processes directly");
assert(finishGuided.includes("Read-Required 'RunId from the install snapshot'"), "guided FINISH helper should prompt for runId");
assert(finishGuided.includes("FOUND-VM-SMOKE-EVIDENCE-ARTIFACTS.json"), "guided FINISH helper should read artifact finder defaults");
assert(finishGuided.includes("$ArtifactFinder = Join-Path $ScriptDir 'FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1'"), "guided FINISH helper should know the artifact finder path");
assert(finishGuided.includes("Ensure-ArtifactFindings"), "guided FINISH helper should auto-run the artifact finder when needed");
assert(finishGuided.includes("& $ArtifactFinder"), "guided FINISH helper should invoke the read-only artifact finder");
assert(finishGuided.includes("Read-ArtifactFindings"), "guided FINISH helper should parse artifact finder output");
assert(finishGuided.includes("First-FindingPath"), "guided FINISH helper should select default artifact paths");
assert(finishGuided.includes("Read-RunIdFromInstallSnapshot"), "guided FINISH helper should read runId from the install snapshot");
assert(finishGuided.includes("First-NonEmptyString"), "guided FINISH helper should select the first available runId field");
assert(finishGuided.includes("$RunIdDefault"), "guided FINISH helper should offer a runId default");
assert(finishGuided.includes("$Snapshot.job.runId"), "guided FINISH helper should support nested job runId fields");
assert(finishGuided.includes("Read-Required 'RunId from the install snapshot' $RunIdDefault"), "guided FINISH helper should default the runId prompt");
assert(finishGuided.includes("Read-Required 'Diagnostics export zip path'"), "guided FINISH helper should prompt for diagnostics path");
assert(finishGuided.includes("Read-Required 'Install run snapshot JSON path'"), "guided FINISH helper should prompt for install run snapshot path");
assert(finishGuided.includes("Read-Required 'Command log folder path'"), "guided FINISH helper should prompt for command log root");
assert(finishGuided.includes("$DiagnosticsDefault"), "guided FINISH helper should offer diagnostics defaults");
assert(finishGuided.includes("$InstallRunDefault"), "guided FINISH helper should offer install snapshot defaults");
assert(finishGuided.includes("$CommandLogDefault"), "guided FINISH helper should offer command log defaults");
assert(finishGuided.includes("Running read-only artifact finder now"), "guided FINISH helper should explain automatic artifact discovery");
assert(finishGuided.includes("continuing with manual prompts"), "guided FINISH helper should fall back to manual prompts when defaults are missing");
assert(finishGuided.includes("Type YES to confirm"), "guided FINISH helper should require explicit YES confirmations");
assert(finishGuided.includes("ConfirmGateEvidenceChecked = $true"), "guided FINISH helper should pass gate confirmation");
assert(finishGuided.includes("ConfirmFlowEvidenceChecked = $true"), "guided FINISH helper should pass flow confirmation");
assert(finishGuided.includes("ConfirmItemEvidenceChecked = $true"), "guided FINISH helper should pass item confirmation");
assert(finishGuided.includes("ConfirmArtifactsCollected = $true"), "guided FINISH helper should pass artifact confirmation");
assert(finishGuided.includes("ConfirmAllEvidenceChecked = $true"), "guided FINISH helper should pass final confirmation");
assert(finishGuided.includes("& $FinishHelper @Args"), "guided FINISH helper should delegate to the strict finish helper");
assert(finishGuided.includes("does not launch AI-Toolbox.exe"), "guided FINISH helper should state that it does not launch the app");
assert(!finishGuided.includes("Start-Process"), "guided FINISH helper must not launch processes directly");
assert(finishGuidedCmd.includes("FINISH-HERE-VM-SMOKE-GUIDED.ps1"), "guided FINISH cmd should wrap the guided PowerShell helper");
assert(finishGuidedCmd.includes("ExecutionPolicy Bypass"), "guided FINISH cmd should bypass local script policy only for the helper");
assert(finishGuidedCmd.includes("does not launch AI-Toolbox.exe"), "guided FINISH cmd should state that it does not launch the app");
assert(finishGuidedCmd.includes("pause"), "guided FINISH cmd should keep the console open for the operator");
assert(!finishGuidedCmd.includes("Start-Process"), "guided FINISH cmd must not launch processes directly");
assert(findArtifacts.includes("%APPDATA%") || findArtifacts.includes("$env:APPDATA"), "artifact finder should scan the Windows app data runtime root");
assert(findArtifacts.includes("AI工具箱"), "artifact finder should scan the AI toolbox runtime folder");
assert(findArtifacts.includes("diagnostics"), "artifact finder should scan diagnostics candidates");
assert(findArtifacts.includes("install-runs"), "artifact finder should scan install run snapshots");
assert(findArtifacts.includes("command-logs"), "artifact finder should scan command log root candidates");
assert(findArtifacts.includes("FOUND-VM-SMOKE-EVIDENCE-ARTIFACTS.json"), "artifact finder should write a findings JSON");
assert(findArtifacts.includes("only reads likely runtime folders"), "artifact finder should state it is read-only");
assert(!findArtifacts.includes("Start-Process"), "artifact finder must not launch the app");
assert(findArtifacts.includes("does not launch AI-Toolbox.exe"), "artifact finder should state that it does not launch the app");
assert(!findArtifacts.includes("Invoke-WebRequest"), "artifact finder must not download anything");
assert(findArtifactsCmd.includes("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1"), "artifact finder cmd should wrap the PowerShell helper");
assert(findArtifactsCmd.includes("ExecutionPolicy Bypass"), "artifact finder cmd should bypass local script policy only for the helper");
assert(findArtifactsCmd.includes("does not launch AI-Toolbox.exe"), "artifact finder cmd should state that it does not launch the app");
assert(findArtifactsCmd.includes("pause"), "artifact finder cmd should keep the console open for the operator");
assert(!findArtifactsCmd.includes("Start-Process"), "artifact finder cmd must not launch processes directly");

runNodeScript("verify-vm-real-install-smoke-handoff-report.js");

console.log(`PASS VM real install smoke transfer verified: ${path.relative(root, transferDir)}`);
