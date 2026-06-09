const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const defaultOutputDir = path.join(root, "runtime", "vm-real-install-smoke-package");
const outputDir = process.argv[2] ? path.resolve(process.argv[2]) : defaultOutputDir;
const releaseSourceDir = path.join(root, "build", "bin");
const releaseOutputDir = path.join(outputDir, "release");
const evidenceOutputDir = path.join(outputDir, "evidence");

const releaseFiles = [
  "AI-Toolbox.exe",
  "env/manifest.json",
  "sidecars/env-sidecar.exe",
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function ensureCleanOutputDir(dir) {
  const resolved = path.resolve(dir);
  assert(isInside(path.join(root, "runtime"), resolved), "VM smoke package output must stay inside runtime/");
  fs.rmSync(resolved, { recursive: true, force: true });
  fs.mkdirSync(resolved, { recursive: true });
}

function copyFile(relativeFile) {
  const source = path.join(releaseSourceDir, relativeFile);
  const target = path.join(releaseOutputDir, relativeFile);
  assert(fs.existsSync(source), `release file missing: build/bin/${relativeFile}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function writeText(relativeFile, contents) {
  const target = path.join(outputDir, relativeFile);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents, "utf8");
}

function runTemplateWriter() {
  const templatePath = path.join(evidenceOutputDir, "vm-real-install-smoke.template.json");
  const result = spawnSync(process.execPath, [
    path.join(root, "scripts", "write-vm-real-install-smoke-template.js"),
    templatePath,
  ], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, "write-vm-real-install-smoke-template.js failed");
  return templatePath;
}

ensureCleanOutputDir(outputDir);
fs.mkdirSync(releaseOutputDir, { recursive: true });
fs.mkdirSync(evidenceOutputDir, { recursive: true });

for (const file of releaseFiles) copyFile(file);
const templatePath = runTemplateWriter();

const manifestRows = releaseFiles.map((file) => {
  const outputFile = path.join(releaseOutputDir, file);
  return {
    file: `release/${file.replace(/\\/g, "/")}`,
    bytes: fs.statSync(outputFile).size,
    sha256: sha256File(outputFile),
  };
});

writeText("SHA256SUMS.txt", manifestRows
  .map((row) => `${row.sha256}  ${row.file}`)
  .join("\n") + "\n");

writeText("PACKAGE-MANIFEST.json", `${JSON.stringify({
  generatedAt: new Date().toISOString(),
  sourceRoot: root,
  packageDir: outputDir,
  releaseDir: releaseOutputDir,
  evidenceTemplate: path.relative(outputDir, templatePath).replace(/\\/g, "/"),
  evidenceWriter: "WRITE-VM-SMOKE-EVIDENCE.ps1",
  evidenceSelfCheck: "TEST-VM-SMOKE-EVIDENCE.ps1",
  files: manifestRows,
  warning: "Run release/AI-Toolbox.exe only inside a clean Windows VM or disposable machine for the real install smoke.",
}, null, 2)}\n`);

writeText("WRITE-VM-SMOKE-EVIDENCE.ps1", [
  "$ErrorActionPreference = 'Stop'",
  "param(",
  "  [Parameter(Mandatory = $true)] [string] $RunId,",
  "  [Parameter(Mandatory = $true)] [string] $Tester,",
  "  [string] $VmProvider = 'Hyper-V',",
  "  [string] $VmName = $env:COMPUTERNAME,",
  "  [string] $VmOs = 'Windows 11',",
  "  [Parameter(Mandatory = $true)] [string] $DiagnosticsExportPath,",
  "  [Parameter(Mandatory = $true)] [string] $InstallRunSnapshotPath,",
  "  [Parameter(Mandatory = $true)] [string] $CommandLogRoot,",
  "  [switch] $ConfirmGateEvidenceChecked,",
  "  [switch] $ConfirmFlowEvidenceChecked,",
  "  [switch] $ConfirmItemEvidenceChecked,",
  "  [switch] $ConfirmArtifactsCollected,",
  "  [switch] $ConfirmAllEvidenceChecked,",
  "  [string] $OutputPath",
  ")",
  "",
  "$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path",
  "$TemplatePath = Join-Path $ScriptDir 'evidence\\vm-real-install-smoke.template.json'",
  "$PackageZipHashPath = Join-Path $ScriptDir 'PACKAGE-ZIP-SHA256.txt'",
  "if ([string]::IsNullOrWhiteSpace($OutputPath)) {",
  "  $OutputPath = Join-Path $ScriptDir 'evidence\\vm-real-install-smoke.json'",
  "}",
  "",
  "function Require-Text($Value, $Name) {",
  "  if ([string]::IsNullOrWhiteSpace($Value)) { throw \"$Name is required\" }",
  "}",
  "",
  "Require-Text $RunId 'RunId'",
  "Require-Text $Tester 'Tester'",
  "Require-Text $DiagnosticsExportPath 'DiagnosticsExportPath'",
  "Require-Text $InstallRunSnapshotPath 'InstallRunSnapshotPath'",
  "Require-Text $CommandLogRoot 'CommandLogRoot'",
  "if ($RunId.Length -lt 8) { throw 'RunId must be at least 8 characters' }",
  "if (-not $ConfirmGateEvidenceChecked) { throw 'Add -ConfirmGateEvidenceChecked only after every runtime gate evidence item has been checked in EVIDENCE-CHECKLIST.md.' }",
  "if (-not $ConfirmFlowEvidenceChecked) { throw 'Add -ConfirmFlowEvidenceChecked only after every flow evidence item has been checked in EVIDENCE-CHECKLIST.md.' }",
  "if (-not $ConfirmItemEvidenceChecked) { throw 'Add -ConfirmItemEvidenceChecked only after all seven P0 item results are passed and verified.' }",
  "if (-not $ConfirmArtifactsCollected) { throw 'Add -ConfirmArtifactsCollected only after diagnostics, install snapshot, and command logs have been collected.' }",
  "if (-not $ConfirmAllEvidenceChecked) { throw 'Add -ConfirmAllEvidenceChecked only after every item in EVIDENCE-CHECKLIST.md has been checked in the clean VM.' }",
  "if (!(Test-Path -LiteralPath $TemplatePath)) { throw \"Missing evidence template: $TemplatePath\" }",
  "if (!(Test-Path -LiteralPath $PackageZipHashPath)) { throw \"Missing package zip hash proof: $PackageZipHashPath. Run VERIFY-AND-EXTRACT-VM-SMOKE.ps1 in the clean VM before generating evidence.\" }",
  "$PackageZipSha256 = (Get-Content -LiteralPath $PackageZipHashPath -Raw).Trim().ToLowerInvariant()",
  "if ($PackageZipSha256 -notmatch '^[0-9a-f]{64}$') { throw \"Invalid package zip sha256 proof: $PackageZipSha256\" }",
  "",
  "$Evidence = Get-Content -LiteralPath $TemplatePath -Raw | ConvertFrom-Json",
  "if ($null -eq $Evidence.package) { $Evidence | Add-Member -NotePropertyName package -NotePropertyValue ([pscustomobject]@{}) }",
  "$Evidence.package.zipSha256 = $PackageZipSha256",
  "$Evidence.verified = $true",
  "$Evidence.verifiedAt = [DateTime]::UtcNow.ToString('o')",
  "$Evidence.tester = $Tester",
  "$Evidence.vm.provider = $VmProvider",
  "$Evidence.vm.name = $VmName",
  "$Evidence.vm.os = $VmOs",
  "$Evidence.vm.cleanSnapshot = $true",
  "$Evidence.vm.disposable = $true",
  "$Evidence.run.runId = $RunId",
  "$Evidence.run.startedFromDesktopEnvPage = $true",
  "$Evidence.run.userClickedOneClick = $true",
  "$Evidence.run.realInstallRequested = $true",
  "$Evidence.run.desktopOneClick = $true",
  "$Evidence.run.userAuthorized = $true",
  "$Evidence.run.executorEnabled = $true",
  "$Evidence.gates.authorizationTicketIssued = $true",
  "$Evidence.gates.runLockHeld = $true",
  "$Evidence.gates.freshEnvironmentCheckBeforeInstall = $true",
  "$Evidence.gates.commandLogsPrepared = $true",
  "$Evidence.gates.checksumVerifiedBeforeInstall = $true",
  "$Evidence.gates.commandAllowlistPassed = $true",
  "$Evidence.gates.processSealPassed = $true",
  "$Evidence.flow.domesticSourceFirst = $true",
  "$Evidence.flow.fallbackPolicyObserved = $true",
  "$Evidence.flow.progressVisible = $true",
  "$Evidence.flow.logsVisible = $true",
  "$Evidence.flow.failureRecoveryAvailable = $true",
  "$Evidence.flow.completionRecheckPassed = $true",
  "$Evidence.flow.loginBlockedBeforeCompletion = $true",
  "$Evidence.flow.loginUnlockedAfterCompletion = $true",
  "$Evidence.artifacts.diagnosticsExportPath = $DiagnosticsExportPath",
  "$Evidence.artifacts.installRunSnapshotPath = $InstallRunSnapshotPath",
  "$Evidence.artifacts.commandLogRoot = $CommandLogRoot",
  "$Evidence.operatorConfirmedAllEvidenceChecked = $true",
  "$Evidence.notes = 'Generated in the clean VM after the real desktop one-click install smoke. Import this JSON back into the developer project with scripts\\accept-vm-real-install-smoke-evidence.js.'",
  "",
  "New-Item -ItemType Directory -Force -Path (Split-Path -Parent $OutputPath) | Out-Null",
  "$Json = $Evidence | ConvertTo-Json -Depth 20",
  "$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)",
  "[System.IO.File]::WriteAllText($OutputPath, $Json + [Environment]::NewLine, $Utf8NoBom)",
  "Write-Host \"PASS VM smoke evidence written: $OutputPath\"",
  "Write-Host 'Run this self-check in the VM before bringing evidence back:'",
  "Write-Host \"powershell -ExecutionPolicy Bypass -File .\\TEST-VM-SMOKE-EVIDENCE.ps1 -EvidencePath $OutputPath\"",
  "Write-Host 'Bring this JSON back to the developer project and run:'",
  "Write-Host \"node scripts\\collect-vm-real-install-smoke-evidence.js $OutputPath\"",
  "",
].join("\r\n"));

writeText("TEST-VM-SMOKE-EVIDENCE.ps1", [
  "$ErrorActionPreference = 'Stop'",
  "param(",
  "  [string] $EvidencePath",
  ")",
  "",
  "$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path",
  "if ([string]::IsNullOrWhiteSpace($EvidencePath)) {",
  "  $EvidencePath = Join-Path $ScriptDir 'evidence\\vm-real-install-smoke.json'",
  "}",
  "$PackageZipHashPath = Join-Path $ScriptDir 'PACKAGE-ZIP-SHA256.txt'",
  "",
  "function Require-Text($Value, $Name) {",
  "  if ([string]::IsNullOrWhiteSpace($Value)) { throw \"$Name is required\" }",
  "}",
  "function Require-True($Value, $Name) {",
  "  if ($Value -ne $true) { throw \"$Name must be true\" }",
  "}",
  "",
  "if (!(Test-Path -LiteralPath $EvidencePath)) { throw \"Missing VM smoke evidence JSON: $EvidencePath\" }",
  "if (!(Test-Path -LiteralPath $PackageZipHashPath)) { throw \"Missing package zip hash proof: $PackageZipHashPath\" }",
  "$PackageZipSha256 = (Get-Content -LiteralPath $PackageZipHashPath -Raw).Trim().ToLowerInvariant()",
  "if ($PackageZipSha256 -notmatch '^[0-9a-f]{64}$') { throw \"Invalid package zip sha256 proof: $PackageZipSha256\" }",
  "$Evidence = Get-Content -LiteralPath $EvidencePath -Raw | ConvertFrom-Json",
  "",
  "if ($Evidence.schemaVersion -ne '2026.06-p0-vm-real-install-smoke.v1') { throw \"Unexpected schemaVersion: $($Evidence.schemaVersion)\" }",
  "Require-True $Evidence.verified 'verified'",
  "Require-Text $Evidence.verifiedAt 'verifiedAt'",
  "Require-Text $Evidence.tester 'tester'",
  "Require-Text $Evidence.run.runId 'run.runId'",
  "if ($Evidence.run.runId.Length -lt 8) { throw 'run.runId must be at least 8 characters' }",
  "Require-True $Evidence.vm.cleanSnapshot 'vm.cleanSnapshot'",
  "Require-True $Evidence.vm.disposable 'vm.disposable'",
  "if ($Evidence.package.zipSha256 -ne $PackageZipSha256) { throw \"package.zipSha256 does not match PACKAGE-ZIP-SHA256.txt\" }",
  "",
  "Require-True $Evidence.run.startedFromDesktopEnvPage 'run.startedFromDesktopEnvPage'",
  "Require-True $Evidence.run.userClickedOneClick 'run.userClickedOneClick'",
  "Require-True $Evidence.run.realInstallRequested 'run.realInstallRequested'",
  "Require-True $Evidence.run.desktopOneClick 'run.desktopOneClick'",
  "Require-True $Evidence.run.userAuthorized 'run.userAuthorized'",
  "Require-True $Evidence.run.executorEnabled 'run.executorEnabled'",
  "",
  "$GateNames = @('authorizationTicketIssued','runLockHeld','freshEnvironmentCheckBeforeInstall','commandLogsPrepared','checksumVerifiedBeforeInstall','commandAllowlistPassed','processSealPassed')",
  "foreach ($Name in $GateNames) { Require-True $Evidence.gates.$Name \"gates.$Name\" }",
  "$FlowNames = @('domesticSourceFirst','fallbackPolicyObserved','progressVisible','logsVisible','failureRecoveryAvailable','completionRecheckPassed','loginBlockedBeforeCompletion','loginUnlockedAfterCompletion')",
  "foreach ($Name in $FlowNames) { Require-True $Evidence.flow.$Name \"flow.$Name\" }",
  "",
  "$RequiredItems = @('webview2','git','python','node','npm','claude','codex')",
  "foreach ($Id in $RequiredItems) {",
  "  $Item = @($Evidence.items | Where-Object { $_.id -eq $Id })[0]",
  "  if ($null -eq $Item) { throw \"Missing item result: $Id\" }",
  "  if ($Item.state -ne 'passed') { throw \"Item $Id state must be passed\" }",
  "  Require-True $Item.verified \"items.$Id.verified\"",
  "}",
  "",
  "Require-Text $Evidence.artifacts.diagnosticsExportPath 'artifacts.diagnosticsExportPath'",
  "Require-Text $Evidence.artifacts.installRunSnapshotPath 'artifacts.installRunSnapshotPath'",
  "Require-Text $Evidence.artifacts.commandLogRoot 'artifacts.commandLogRoot'",
  "Require-True $Evidence.operatorConfirmedAllEvidenceChecked 'operatorConfirmedAllEvidenceChecked'",
  "",
  "Write-Host \"PASS VM smoke evidence self-check passed: $EvidencePath\"",
  "Write-Host 'Bring this JSON back to the project and run:'",
  "Write-Host \"node scripts\\collect-vm-real-install-smoke-evidence.js $EvidencePath\"",
  "",
].join("\r\n"));

writeText("README-VM-SMOKE.md", [
  "# AI Code Hub VM Real Install Smoke Package",
  "",
  "Do not run this smoke on the developer host.",
  "",
  "## What This Package Contains",
  "",
  "This folder is created by extracting `vm-real-install-smoke-package.zip` inside a clean Windows 10/11 VM or disposable Windows machine.",
  "",
  "The package contains:",
  "",
  "- `release/AI-Toolbox.exe`",
  "- `release/env/manifest.json`",
  "- `release/sidecars/env-sidecar.exe`",
  "- `EVIDENCE-CHECKLIST.md`",
  "- `WRITE-VM-SMOKE-EVIDENCE.ps1`",
  "- `TEST-VM-SMOKE-EVIDENCE.ps1`",
  "- `evidence/vm-real-install-smoke.template.json`",
  "- `PACKAGE-ZIP-SHA256.txt` after the VM extract helper verifies the zip",
  "",
  "Use `EVIDENCE-CHECKLIST.md` while running the smoke. It maps every required evidence field to the VM action that proves it.",
  "",
  "## VM Steps",
  "",
  "1. Restore a clean VM snapshot.",
  "2. Verify and extract the zip with `VERIFY-AND-EXTRACT-VM-SMOKE.ps1` before opening this README.",
  "3. Launch `release/AI-Toolbox.exe` normally.",
  "4. Confirm the first screen is environment detection.",
  "5. Confirm login and main features are blocked before completion.",
  "6. Click the one-click install/repair button.",
  "7. Confirm this is a real desktop one-click run, not a dry-run.",
  "8. Watch progress, logs, source fallback, checksum/integrity, and final verification.",
  "9. Confirm all seven P0 items pass: webview2, git, python, node, npm, claude, codex.",
  "10. Confirm login unlocks only after completion re-check passes.",
  "11. Export diagnostics and keep the install run snapshot/log paths.",
  "12. After the real VM run, generate the filled evidence JSON with `WRITE-VM-SMOKE-EVIDENCE.ps1`. This copies the package template, binds the evidence to `PACKAGE-ZIP-SHA256.txt`, marks it verified, fills VM/run/artifact fields, and writes `evidence/vm-real-install-smoke.json`.",
  "13. Run `TEST-VM-SMOKE-EVIDENCE.ps1` in the VM before bringing the JSON back to the project.",
  "",
  "Example evidence command after the smoke finishes:",
  "",
  "```powershell",
  ".\\WRITE-VM-SMOKE-EVIDENCE.ps1 -RunId \"RUN-ID-FROM-INSTALL-SNAPSHOT\" -Tester \"tester name\" -VmName \"clean-win11-smoke\" -DiagnosticsExportPath \"C:\\path\\to\\diagnostics.zip\" -InstallRunSnapshotPath \"C:\\path\\to\\install-run.json\" -CommandLogRoot \"C:\\path\\to\\command-logs\" -ConfirmGateEvidenceChecked -ConfirmFlowEvidenceChecked -ConfirmItemEvidenceChecked -ConfirmArtifactsCollected -ConfirmAllEvidenceChecked",
  "```",
  "",
  "Example self-check command in the VM:",
  "",
  "```powershell",
  ".\\TEST-VM-SMOKE-EVIDENCE.ps1",
  "```",
  "",
  "## Back In The Project",
  "",
  "If the filled JSON is outside the project, collect/import and verify it:",
  "",
  "```powershell",
  "node scripts/collect-vm-real-install-smoke-evidence.js C:\\path\\to\\vm-real-install-smoke.json",
  "```",
  "",
  "If the filled JSON is already saved as `runtime/p0-status/vm-real-install-smoke.json`, run:",
  "",
  "```powershell",
  "node scripts/verify-vm-real-install-smoke-evidence.js",
  "node scripts/verify-p0-status-report.js",
  "```",
  "",
  "P0 is complete only when both commands pass and the P0 status is `p0-complete`.",
  "",
].join("\n"));

writeText("EVIDENCE-CHECKLIST.md", [
  "# VM Real Install Smoke Evidence Checklist",
  "",
  "Do not mark `verified` true until the clean VM run has genuinely completed and every item below has been checked.",
  "",
  "## Before Launch",
  "",
  "- VM is Windows 10/11.",
  "- VM started from a clean snapshot or disposable machine.",
  "- Network is available.",
  "- Package zip hash was verified before extraction.",
  "- `PACKAGE-ZIP-SHA256.txt` exists in the extracted package root and contains the verified zip SHA-256.",
  "- `release/AI-Toolbox.exe`, `release/env/manifest.json`, and `release/sidecars/env-sidecar.exe` exist after extraction.",
  "",
  "Evidence fields:",
  "",
  "- `verified`: set to `true` only after all checks below pass.",
  "- `verifiedAt`: ISO timestamp when the smoke was completed.",
  "- `tester`: person or machine label that ran the smoke.",
  "- `vm.provider`, `vm.name`, `vm.os`: record the VM provider/name/Windows version.",
  "- `vm.cleanSnapshot`: must be `true`.",
  "- `vm.disposable`: must be `true`.",
  "- `package.zipSha256`: must match the current `runtime/vm-real-install-smoke-package.zip.sha256` file after the JSON is brought back to the project.",
  "",
  "## Launch And Gate Checks",
  "",
  "- Launch `release/AI-Toolbox.exe` normally.",
  "- Confirm first screen is environment detection.",
  "- Confirm login/main features are blocked before environment completion.",
  "- Click the environment page one-click install/repair button.",
  "- Confirm this is a real desktop one-click run, not a dry-run.",
  "",
  "Evidence fields:",
  "",
  "- `run.runId`: copy from the install run snapshot/log. Must be at least 8 characters.",
  "- `run.startedFromDesktopEnvPage`: true.",
  "- `run.userClickedOneClick`: true.",
  "- `run.realInstallRequested`: true.",
  "- `run.desktopOneClick`: true.",
  "- `run.userAuthorized`: true.",
  "- `run.executorEnabled`: true.",
  "",
  "## Runtime Gate Evidence",
  "",
  "- Authorization ticket was issued for the run.",
  "- Run lock was held before mutation stages.",
  "- Fresh environment check happened before install.",
  "- Command logs were prepared before command execution.",
  "- Checksum/integrity passed before installer/npm stages.",
  "- Command allowlist passed.",
  "- Process seal passed.",
  "",
  "Evidence fields:",
  "",
  "- `gates.authorizationTicketIssued`: true.",
  "- `gates.runLockHeld`: true.",
  "- `gates.freshEnvironmentCheckBeforeInstall`: true.",
  "- `gates.commandLogsPrepared`: true.",
  "- `gates.checksumVerifiedBeforeInstall`: true.",
  "- `gates.commandAllowlistPassed`: true.",
  "- `gates.processSealPassed`: true.",
  "",
  "## Flow Evidence",
  "",
  "- Domestic source is tried before global source.",
  "- Global fallback happens only after domestic failure, if fallback is needed.",
  "- Progress is visible.",
  "- Logs are visible.",
  "- Failure recovery is available.",
  "- Completion re-check passes.",
  "- Login stays blocked before completion.",
  "- Login unlocks after completion.",
  "",
  "Evidence fields:",
  "",
  "- `flow.domesticSourceFirst`: true.",
  "- `flow.fallbackPolicyObserved`: true.",
  "- `flow.progressVisible`: true.",
  "- `flow.logsVisible`: true.",
  "- `flow.failureRecoveryAvailable`: true.",
  "- `flow.completionRecheckPassed`: true.",
  "- `flow.loginBlockedBeforeCompletion`: true.",
  "- `flow.loginUnlockedAfterCompletion`: true.",
  "",
  "## Item Results",
  "",
  "Each item must end with `state: \"passed\"` and `verified: true`:",
  "",
  "- `webview2`",
  "- `git`",
  "- `python`",
  "- `node`",
  "- `npm`",
  "- `claude`",
  "- `codex`",
  "",
  "## Artifact Paths",
  "",
  "Keep paths or exported files that prove the run:",
  "",
  "- `artifacts.diagnosticsExportPath`: diagnostics export path.",
  "- `artifacts.installRunSnapshotPath`: install run snapshot path.",
  "- `artifacts.commandLogRoot`: command log root.",
  "- `operatorConfirmedAllEvidenceChecked`: must be `true`; set only by running `WRITE-VM-SMOKE-EVIDENCE.ps1 -ConfirmAllEvidenceChecked` after every checklist item has been checked.",
  "- The evidence writer also requires `-ConfirmGateEvidenceChecked`, `-ConfirmFlowEvidenceChecked`, `-ConfirmItemEvidenceChecked`, and `-ConfirmArtifactsCollected` so each evidence group is explicitly acknowledged.",
  "- Run `TEST-VM-SMOKE-EVIDENCE.ps1` before bringing the JSON back to the project; it checks schema, package hash proof, gate/flow booleans, all seven item results, artifact fields, and operator confirmation.",
  "",
  "## Back In The Project",
  "",
  "After generating `evidence/vm-real-install-smoke.json`, bring the filled JSON back to the project and run:",
  "",
  "```powershell",
  "node scripts/collect-vm-real-install-smoke-evidence.js C:\\path\\to\\vm-real-install-smoke.json",
  "```",
  "",
].join("\n"));

console.log(`PASS VM real install smoke package prepared: ${path.relative(root, outputDir)}`);
for (const row of manifestRows) {
  console.log(`INFO ${row.file} ${row.bytes} bytes ${row.sha256}`);
}
