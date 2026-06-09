const fs = require("node:fs");
const path = require("node:path");

const {
  buildInstallCapabilities,
  buildRealCommandExecutionBoundaryContract,
  buildRealCommandExecutionBoundaryPlan,
  buildRealInstallBlockedSnapshot,
  buildRealInstallExecutionPlan,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
  authorizationPreview: true,
  userAuthorized: true,
  executorEnabled: true,
  desktopOneClick: true,
  origin: "desktop-env-one-click",
  runId: "command-boundary-run",
  freshEnvironmentCheckReady: true,
});
const contract = buildRealCommandExecutionBoundaryContract();
const boundary = buildRealCommandExecutionBoundaryPlan(plan);
const capabilities = buildInstallCapabilities(manifest);
const blockedSnapshot = buildRealInstallBlockedSnapshot(plan);

assert(contract.mode === "real-command-execution-boundary-contract", "contract should expose canonical mode");
assert(contract.enabled === false, "real command boundary should be disabled");
assert(contract.canRunRealCommands === false, "contract should block real commands");
assert(contract.canRunInstaller === false, "contract should block real installers");
assert(contract.canRunNpmInstall === false, "contract should block real npm install -g");
assert(contract.canRepairPath === false, "contract should block real PATH repair");
assert(contract.canUnlockLogin === false, "contract should not unlock login directly");
assert(contract.willMutateSystem === false, "contract must not mutate system");
assert(contract.blocker === "real-command-boundary-requires-runtime-gates", "contract should expose runtime gate blocker");
for (const gate of [
  "desktop-one-click-authorization-ticket",
  "manifest-ready",
  "fresh-environment-check",
  "single-run-lock-held",
  "sha256-passed-before-install",
  "real-command-allowlist",
  "admin-uac-policy-known",
  "transaction-log-capture-ready",
  "post-install-verify-handoff",
  "path-repair-handoff",
  "completion-check-login-gate",
]) {
  assert(contract.requiredGates.includes(gate), `contract should require ${gate}`);
}
assert(contract.commandAllowlist.disallowed.includes("PowerShell script execution"), "contract should reject PowerShell scripts");
assert(contract.commandAllowlist.disallowed.includes("unversioned npm packages"), "contract should reject unversioned npm packages");
assert(contract.adminUac.noBackgroundElevation === true, "contract should block background elevation");
assert(contract.adminUac.cancellationAction.includes("new authorization ticket"), "contract should require new ticket after cancellation");
assert(contract.logging.mustExistBeforeMutation === true, "contract should require logs before mutation");
assert(contract.handoffs.completionCheck.includes("login"), "contract should keep completion check as login gate");

assert(capabilities.commandExecutionBoundary?.mode === contract.mode, "capabilities should expose command boundary contract");
assert(capabilities.commandExecutionBoundary.canRunRealCommands === false, "capabilities should keep real commands blocked");

assert(boundary.mode === "real-command-execution-boundary-plan", "boundary plan should expose canonical mode");
assert(boundary.canExecute === false && boundary.willExecute === false, "boundary plan must be non-executing");
assert(boundary.executorImplemented === true, "boundary plan should see implemented executor");
assert(boundary.authorizationTicketExecutable === true, "boundary plan should consume the executable desktop one-click ticket state");
assert(boundary.summary.rowCount > 0, "boundary plan should include command handoff rows");
assert(boundary.summary.installerRowCount >= 1, "boundary plan should include installer rows");
assert(boundary.summary.npmRowCount >= 1, "boundary plan should include npm rows");
assert(boundary.summary.verifyRowCount >= 1, "boundary plan should include verify rows");
assert(boundary.summary.failedGateCount > 0, "boundary plan should list failed gates while blocked");
assert(boundary.runtimeGuarantees.willRunInstaller === false, "boundary plan must not run installers");
assert(boundary.runtimeGuarantees.willRunNpmInstall === false, "boundary plan must not run npm");
assert(boundary.runtimeGuarantees.willRepairPath === false, "boundary plan must not repair PATH");
assert(boundary.runtimeGuarantees.willMutateSystem === false, "boundary plan must not mutate system");
for (const work of [
  "implement real command runner behind this boundary",
  "wire admin/UAC policy and user-cancel handling",
  "wire PATH repair as a separate gated handoff",
  "wire post-install verify as the next-item gate",
  "keep completion check as the login unlock gate",
]) {
  assert(boundary.nextRequiredWork.includes(work), `boundary next work should include ${work}`);
}

const installerRows = boundary.rows.filter((row) => row.stage === "install");
const npmRows = boundary.rows.filter((row) => row.stage === "npm-install");
const verifyRows = boundary.rows.filter((row) => row.stage === "verify");
assert(installerRows.length >= 1, "boundary should expose installer rows");
assert(installerRows.every((row) => row.commandKind === "msi" || row.commandKind === "exe"), "installer rows should be MSI/EXE only");
assert(installerRows.every((row) => row.allowlist.allowed === true), "manifest installer rows should pass allowlist shape checks");
assert(installerRows.every((row) => row.allowlist.policy === "msi-msiexec-silent-only" || row.allowlist.policy === "pinned-exe-silent-only"), "installer rows should expose installer allowlist policy");
assert(installerRows.every((row) => row.needsAdminOrUac === true), "machine installers should be marked admin/UAC-sensitive");
assert(installerRows.every((row) => row.logCaptureReady === true), "installer rows should require transaction log capture");
assert(installerRows.every((row) => row.snapshotReady === true), "installer rows should require transaction snapshot");
assert(installerRows.every((row) => row.pathRepairHandoffReady === false), "installer rows should keep PATH repair handoff blocked");
assert(installerRows.every((row) => row.canExecute === false && row.willExecute === false), "installer rows should remain non-executing in boundary verification");
assert(installerRows.every((row) => row.failedGates.some((gate) => gate.includes("PATH repair handoff"))), "installer rows should remain blocked on separate PATH handoff");

assert(npmRows.length >= 1, "boundary should expose npm rows");
assert(npmRows.every((row) => row.commandKind === "npm"), "npm rows should be npm kind");
assert(npmRows.every((row) => row.allowlist.allowed === true), "manifest npm rows should pass allowlist shape checks");
assert(npmRows.every((row) => row.allowlist.policy === "npm-global-pinned-package-registry-integrity"), "npm rows should expose npm allowlist policy");
assert(npmRows.every((row) => row.packageSpec.includes("@")), "npm rows should carry pinned package spec");
assert(npmRows.every((row) => row.registryPinned === true), "npm rows should pin registry");
assert(npmRows.every((row) => row.integrityPinned === true), "npm rows should pin integrity");
assert(npmRows.every((row) => row.logCaptureReady === true), "npm rows should require stdout/stderr/events capture");
assert(npmRows.every((row) => row.snapshotReady === true), "npm rows should require transaction snapshot");
assert(npmRows.every((row) => row.pathRepairHandoffReady === false), "npm rows should keep PATH repair handoff blocked");

assert(verifyRows.length >= 1, "boundary should expose verify rows");
assert(verifyRows.every((row) => row.allowlist.policy === "post-install-verify-read-only"), "verify rows should be read-only command checks");
assert(verifyRows.every((row) => row.verifyHandoffReady === true), "verify rows should carry post-install verify handoff");
assert(verifyRows.every((row) => row.pathRepairHandoffReady === true), "verify rows should not repair PATH directly");
assert(verifyRows.every((row) => row.canExecute === false && row.willExecute === false), "verify rows should remain non-executing in boundary verification");
assert(verifyRows.every((row) => row.failedGates.some((gate) => gate.includes("executor audit failed checks"))), "verify rows should remain blocked until runtime audit gates pass");

assert(plan.commandExecutionBoundaryPlan?.mode === boundary.mode, "real install plan should carry command boundary plan");
assert(plan.commandExecutionBoundaryPlan.summary.rowCount === boundary.summary.rowCount, "plan command boundary summary should match standalone builder");
assert(blockedSnapshot.commandExecutionBoundaryPlan?.mode === boundary.mode, "blocked snapshot should preserve command boundary plan");
assert(blockedSnapshot.summary.commandBoundaryRowCount === boundary.summary.rowCount, "blocked snapshot should summarize command boundary rows");
assert(blockedSnapshot.summary.commandBoundaryFailedGateCount === boundary.summary.failedGateCount, "blocked snapshot should summarize command boundary failures");

console.log("PASS real command execution boundary verified");
