const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const {
  calculateFileHash,
  buildDownloadCachePlan,
  buildHttpDownloadRequestPlan,
  buildInstallCapabilities,
  buildInstallPreflight,
  buildManifestReadinessMatrix,
  buildFixtureNpmInstallPlan,
  buildFixturePathRepairPlan,
  buildFixtureTransactionLogPlan,
  buildNpmExecutionContract,
  buildPathRepairContract,
  buildTransactionLogContract,
  buildRealCommandExecutionBoundaryContract,
  buildRealCommandExecutionBoundaryPlan,
  buildGuardedRealCommandLogPreparationPlan,
  buildGuardedRealCommandRunnerPreflightPlan,
  buildGuardedRealCommandSpawnGatePlan,
  buildGuardedCommandFixtureRunnerPlan,
  buildGuardedRealCommandRunnerPlan,
  guardedCommandResultDecision,
  buildRealInstallExecutionGate,
  buildRealInstallExecutionPlan,
  buildRealInstallAuthorizationTicket,
  buildRealInstallFallbackPlan,
  buildRealInstallStagePlan,
  buildRealInstallWorkOrder,
  buildRealInstallGate,
  buildFixtureCommandVerifyPlan,
  downloadInstallerToCache,
  buildRealInstallRunnerPlan,
  buildRealInstallRunnerAudit,
  buildRealInstallExecutorStageAudit,
  buildRealInstallExecutorTranscript,
  buildRealInstallExecutorHandlerMap,
  buildRealInstallExecutorDispatchPlan,
  buildRealInstallExecutorHandlerRegistry,
  buildRealInstallExecutorRuntimePlan,
  runRealInstallExecutorHandler,
  runRealInstallExecutorDispatchRuntime,
  buildRealInstallTransactionPlan,
  buildRealInstallBlockedSnapshot,
  buildRealInstallRunLockPlan,
  buildRealInstallStageDecisionPlan,
  decideRealInstallStageResult,
  realInstallExecutionOptionsFromPayload,
  buildInstallerSpawnExecutionPlan,
  buildInstallerExecutionContract,
  buildInstallerExitCodePolicy,
  classifyInstallerExitCode,
  installerCommandForOperation,
  isPathInside,
  prepareAndVerifyCachedInstaller,
  prepareCachedInstallerFromFixture,
  realInstallExecutorState,
  runFixtureCommandVerify,
  runFixtureInstallPipeline,
  runFixtureNpmInstallPipeline,
  runFixturePathRepairPipeline,
  runFixtureTransactionLogPipeline,
  runFixtureSourceAttemptSequence,
  runInstallerSpawnFixture,
  safeFileNameForDownload,
  validateManifestForRealInstall,
  verifyFileChecksum,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readManifest() {
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

function flattenMissing(validation) {
  return validation.items.flatMap((item) => (
    item.missingBeforeRealInstall || []
  ).map((field) => `${item.id}: ${field}`));
}

function createLocalFixtureServer(routes = {}) {
  const server = http.createServer((request, response) => {
    const route = routes[request.url] || routes["*"];
    if (!route) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("not found");
      return;
    }
    if (route.redirect) {
      response.writeHead(route.statusCode || 302, { location: route.redirect });
      response.end();
      return;
    }
    response.writeHead(route.statusCode || 200, {
      "content-type": route.contentType || "application/octet-stream",
    });
    response.end(route.body || "");
  });

  return new Promise((resolveServer) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolveServer({
        baseUrl: `http://127.0.0.1:${address.port}`,
        close: () => new Promise((resolveClose) => server.close(resolveClose)),
      });
    });
  });
}

const manifest = readManifest();
const validation = validateManifestForRealInstall(manifest);
const readinessMatrix = buildManifestReadinessMatrix(manifest);
const gate = buildRealInstallGate(manifest);
const executionGate = buildRealInstallExecutionGate(manifest);
const installCapabilities = buildInstallCapabilities(manifest);
const installerExecutionContract = buildInstallerExecutionContract();
const npmExecutionContract = buildNpmExecutionContract();
const pathRepairContract = buildPathRepairContract();
const transactionLogContract = buildTransactionLogContract();
const commandExecutionBoundaryContract = buildRealCommandExecutionBoundaryContract();
const preflight = buildInstallPreflight(manifest, [], ["codex"]);
const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"]);
const authorizedPreviewPlan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
  authorizationPreview: true,
  userAuthorized: true,
  executorEnabled: true,
});
const missing = flattenMissing(validation);

assert(manifest.realInstallEnabled === true, "realInstallEnabled should be enabled for gated desktop one-click installs");
assert(validation.realInstallEnabled === true, "validation should report gated real install enabled");
assert(validation.readyForRealInstall === true, "manifest metadata must be ready for gated real install");
assert(gate.allowed === true, "manifest real install gate should pass after switch and metadata readiness");
assert(gate.blockers.length === 0, "manifest real install gate should have no blockers after metadata readiness");
assert(executionGate.allowed === false, "real install execution gate must fail closed");
assert(executionGate.executorImplemented === true, "real install executor should explicitly report implemented");
assert(
  executionGate.blockers.some((blocker) => blocker.type === "user-authorization-missing"),
  "real install execution gate should fail closed without user authorization",
);
assert(executionGate.blockers.some((blocker) => blocker.type === "user-authorization-missing"), "real install execution gate should require explicit user authorization");
assert(executionGate.blockers.some((blocker) => blocker.type === "real-executor-disabled"), "real install execution gate should require executor enablement");
assert(installCapabilities.mode === "install-capabilities", "install capabilities should expose a canonical mode");
assert(installCapabilities.defaultMode === "dry-run", "install capabilities should keep normal UI on dry-run by default");
assert(installCapabilities.dryRun.enabled === true, "dry-run capability should remain enabled");
assert(installCapabilities.dryRun.willDownload === false, "dry-run capability must not download");
assert(installCapabilities.downloadOnly.implemented === true, "download-only cache capability should expose implemented download primitive");
assert(installCapabilities.downloadOnly.enabled === false, "download-only cache capability must stay disabled for normal UI by default");
assert(installCapabilities.downloadOnly.requiresExplicitDownloadEnabled === true, "download-only cache capability should require explicit enablement");
assert(installCapabilities.downloadOnly.externalNetworkEnabled === false, "download-only cache capability should block external network by default");
assert(installCapabilities.downloadOnly.willRunInstaller === false && installCapabilities.downloadOnly.willMutateSystem === false, "download-only capability must not mutate the system");
assert(installCapabilities.installerExecution?.mode === "installer-execution-contract", "install capabilities should include installer execution contract");
assert(installCapabilities.installerExecution.realExecutor.canRunInstaller === false, "installer execution contract should block real installers");
assert(installCapabilities.installerExecution.realExecutor.canRunNpmInstall === false, "installer execution contract should block npm global installs");
assert(installCapabilities.installerExecution.realExecutor.canRepairPath === false, "installer execution contract should block PATH repair");
assert(installCapabilities.installerExecution.fixtureExecutor.fixtureOnly === true, "installer execution contract should allow fixture-only execution only");
assert(installCapabilities.installerExecution.fixtureExecutor.enabledByDefault === false, "fixture installer execution should be disabled by default");
assert(installCapabilities.installerExecution.invariants.includes("checksum must pass before any install stage"), "installer execution contract should preserve checksum-before-install invariant");
assert(installCapabilities.npmExecution?.mode === "npm-execution-contract", "install capabilities should include npm execution contract");
assert(installCapabilities.npmExecution.realNpm.canRunNpmInstall === false, "npm execution contract should block real npm global installs");
assert(installCapabilities.npmExecution.realNpm.canUseRegistryNetwork === false, "npm execution contract should block real registry network access");
assert(installCapabilities.npmExecution.realNpm.willMutateSystem === false, "npm execution contract must not mutate the system");
assert(installCapabilities.npmExecution.fixtureNpm.fixtureOnly === true, "npm execution contract should allow fixture-only npm execution only");
assert(installCapabilities.npmExecution.fixtureNpm.enabledByDefault === false, "fixture npm execution should be disabled by default");
assert(installCapabilities.npmExecution.fixtureNpm.requiresExplicitEnablement === true, "fixture npm execution should require explicit enablement");
assert(installCapabilities.npmExecution.invariants.includes("package version must be pinned before npm install"), "npm execution contract should require pinned package versions");
assert(installCapabilities.npmExecution.invariants.includes("package integrity must be pinned before npm install"), "npm execution contract should require package integrity before npm install");
assert(installCapabilities.pathRepair?.mode === "path-repair-contract", "install capabilities should include PATH repair contract");
assert(installCapabilities.pathRepair.realPathRepair.canWriteUserPath === false, "PATH repair contract should block real user PATH writes");
assert(installCapabilities.pathRepair.realPathRepair.canWriteMachinePath === false, "PATH repair contract should block real machine PATH writes");
assert(installCapabilities.pathRepair.realPathRepair.willMutateSystem === false, "PATH repair contract must not mutate the system");
assert(installCapabilities.pathRepair.fixturePathRepair.fixtureOnly === true, "PATH repair contract should allow fixture-only PATH repair only");
assert(installCapabilities.pathRepair.fixturePathRepair.enabledByDefault === false, "fixture PATH repair should be disabled by default");
assert(installCapabilities.pathRepair.fixturePathRepair.requiresExplicitEnablement === true, "fixture PATH repair should require explicit enablement");
assert(installCapabilities.pathRepair.invariants.includes("PATH snapshot must be captured before repair"), "PATH repair contract should require snapshot before repair");
assert(installCapabilities.pathRepair.invariants.includes("post-repair command resolution must pass before the next item can start"), "PATH repair contract should require command resolution verification");
assert(installCapabilities.transactionLogging?.mode === "transaction-log-contract", "install capabilities should include transaction logging contract");
assert(installCapabilities.transactionLogging.realTransactionLogging.canWriteInstallLogs === true, "transaction logging contract should allow guarded real install log writes");
assert(installCapabilities.transactionLogging.realTransactionLogging.canWriteSnapshots === true, "transaction logging contract should allow guarded real install snapshots");
assert(installCapabilities.transactionLogging.realTransactionLogging.canWriteRollbackPlan === false, "transaction logging contract should block real rollback plan writes");
assert(installCapabilities.transactionLogging.realTransactionLogging.willMutateSystem === false, "transaction logging contract must not mutate the system");
assert(installCapabilities.transactionLogging.fixtureTransactionLogging.fixtureOnly === true, "transaction logging contract should allow fixture-only transaction logging only");
assert(installCapabilities.transactionLogging.fixtureTransactionLogging.enabledByDefault === false, "fixture transaction logging should be disabled by default");
assert(installCapabilities.transactionLogging.fixtureTransactionLogging.requiresExplicitEnablement === true, "fixture transaction logging should require explicit enablement");
assert(installCapabilities.transactionLogging.invariants.includes("before snapshot must be written before any mutating stage"), "transaction logging contract should require before snapshot");
assert(installCapabilities.transactionLogging.invariants.includes("resume hint must be written when a retryable stage fails"), "transaction logging contract should require resume hints");
assert(installCapabilities.commandExecutionBoundary?.mode === "real-command-execution-boundary-contract", "install capabilities should expose real command execution boundary");
assert(installCapabilities.commandExecutionBoundary.canRunRealCommands === false, "command execution boundary should block real commands");
assert(installCapabilities.commandExecutionBoundary.requiredGates.includes("admin-uac-policy-known"), "command execution boundary should require admin/UAC policy");
assert(installCapabilities.commandExecutionBoundary.requiredGates.includes("path-repair-handoff"), "command execution boundary should keep PATH repair as a handoff");
assert(installCapabilities.commandExecutionBoundary.requiredGates.includes("completion-check-login-gate"), "command execution boundary should keep completion check as login gate");
assert(installCapabilities.commandLogPreparation?.mode === "guarded-real-command-log-preparation-plan", "install capabilities should expose command log preparation planning");
assert(installCapabilities.commandLogPreparation.canPrepare === false, "install capabilities should keep command log preparation disabled by default");
assert(installCapabilities.commandLogPreparation.runtimeGuarantees.willMutateSystem === false, "command log preparation capability should guarantee no mutation");
assert(installCapabilities.commandSpawnGate?.mode === "guarded-real-command-spawn-gate-plan", "install capabilities should expose command spawn gate planning");
assert(installCapabilities.commandSpawnGate.willSpawn === false, "install capabilities should keep command spawn disabled");
assert(installCapabilities.commandSpawnGate.runtimeGuarantees.willMutateSystem === false, "command spawn gate capability should guarantee no mutation");
assert(installCapabilities.executorStageAudit?.mode === "real-install-executor-stage-audit", "install capabilities should expose executor stage audit capability");
assert(installCapabilities.executorStageAudit.canExecute === false && installCapabilities.executorStageAudit.willExecute === false, "executor stage audit capability must remain non-executing");
assert(installCapabilities.executorStageAudit.stageChecks.includes("fresh-env-check"), "executor stage audit capability should require a fresh env check");
assert(installCapabilities.executorStageAudit.runtimeGuarantees.willMutateSystem === false, "executor stage audit capability should guarantee no mutation");
assert(installCapabilities.realInstallRunLock?.mode === "real-install-run-lock-plan", "install capabilities should expose real install run lock planning");
assert(installCapabilities.realInstallRunLock.canAcquire === false && installCapabilities.realInstallRunLock.willAcquire === false, "real install run lock capability must not acquire while blocked");
assert(installCapabilities.realInstallRunLock.runtimeGuarantees.willMutateSystem === false, "real install run lock capability should guarantee no mutation");
assert(installCapabilities.executorTranscript?.mode === "real-install-executor-transcript", "install capabilities should expose executor transcript planning");
assert(installCapabilities.executorTranscript.willExecute === false, "executor transcript capability must stay non-executing");
assert(installCapabilities.executorTranscript.stageOrder[0] === "lock", "executor transcript capability should start with lock stage");
assert(installCapabilities.executorTranscript.stageOrder.includes("completion-check"), "executor transcript capability should include completion check");
assert(installCapabilities.executorDispatch?.mode === "real-install-executor-dispatch-plan", "install capabilities should expose executor dispatch planning");
assert(installCapabilities.executorDispatch.canDispatch === false && installCapabilities.executorDispatch.willExecute === false, "executor dispatch capability must stay non-executing");
assert(installCapabilities.executorDispatch.handlerStages.includes("install"), "executor dispatch capability should include installer handler stage");
assert(installCapabilities.executorDispatch.handlerStages.includes("npm-install"), "executor dispatch capability should include npm handler stage");
assert(installCapabilities.executorDispatch.requiredHandlers.includes("runSilentInstallerHandler"), "executor dispatch capability should name the future installer handler");
assert(installCapabilities.executorDispatch.requiredHandlers.includes("runNpmGlobalInstallHandler"), "executor dispatch capability should name the future npm handler");
assert(installCapabilities.executorDispatch.runtimeGuarantees.willMutateSystem === false, "executor dispatch capability should guarantee no mutation");
assert(installCapabilities.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "install capabilities should expose executor handler registry");
assert(installCapabilities.executorHandlerRegistry.missingRegisteredStages.length === 0, "executor handler registry capability should register every stage");
assert(installCapabilities.executorHandlerRegistry.handlerNames.includes("downloadInstallerToCacheHandler"), "executor handler registry capability should include download handler");
assert(installCapabilities.executorRuntime?.mode === "real-install-executor-runtime-plan", "install capabilities should expose executor runtime skeleton");
assert(installCapabilities.executorRuntime.canDispatch === false && installCapabilities.executorRuntime.willExecute === false, "executor runtime capability must stay non-dispatching");
assert(installCapabilities.executorRuntime.runtimeGuarantees.willMutateSystem === false, "executor runtime capability should guarantee no mutation");
assert(installCapabilities.fixtureRunLock?.mode === "fixture-run-lock-contract", "install capabilities should expose fixture run lock contract");
assert(installCapabilities.fixtureRunLock.enabledByDefault === false, "fixture run lock should be disabled by default");
assert(installCapabilities.fixtureRunLock.requiresExplicitEnablement === true, "fixture run lock should require explicit enablement");
assert(installCapabilities.fixtureRunLock.allowedStages.includes("reject-duplicate"), "fixture run lock should prove duplicate rejection");
assert(installCapabilities.realInstall.enabled === false, "real install capability must remain disabled");
assert(installCapabilities.realInstall.implemented === true, "real install capability should expose implemented gated executor");
assert(installCapabilities.realInstall.realInstallEnabled === true, "real install capability should mirror manifest switch");
assert(installCapabilities.realInstall.blockers.some((blocker) => blocker.type === "user-authorization-missing"), "real install capability should explain authorization blocker");
assert(installCapabilities.realInstall.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "real install capability should explain desktop one-click blocker");
assert(installerExecutionContract.realExecutor.blocker === "real-executor-requires-desktop-one-click-runner", "standalone installer execution contract should require desktop one-click runner");
assert(installerExecutionContract.fixtureExecutor.allowedStages.join(",") === "download,checksum,fixture-install,fixture-verify", "fixture installer execution contract should expose allowed stage order");
assert(installerExecutionContract.invariants.includes("installer exit code must be classified before verify, fallback, or resume decisions"), "installer execution contract should require exit code classification before recovery decisions");
assert(npmExecutionContract.realNpm.blocker === "real-npm-requires-desktop-one-click-runner", "standalone npm execution contract should require desktop one-click runner");
assert(npmExecutionContract.realNpm.canRunNpmInstall === false, "standalone npm execution contract should block npm install -g");
assert(npmExecutionContract.fixtureNpm.allowedStages.join(",") === "package-metadata,fixture-npm-install,fixture-command-verify", "fixture npm execution contract should expose allowed stage order");
assert(pathRepairContract.realPathRepair.blocker === "real-path-repair-requires-separate-gated-handoff", "standalone PATH repair contract should require separate gated handoff");
assert(pathRepairContract.realPathRepair.canWriteUserPath === false, "standalone PATH repair contract should block real user PATH writes");
assert(pathRepairContract.fixturePathRepair.allowedStages.join(",") === "snapshot,repair,verify-command-resolution", "fixture PATH repair contract should expose allowed stage order");
assert(transactionLogContract.realTransactionLogging.blocker === "", "standalone transaction logging contract should clear executor blocker");
assert(transactionLogContract.realTransactionLogging.canWriteInstallLogs === true, "standalone transaction logging contract should allow guarded real install log writes");
assert(transactionLogContract.fixtureTransactionLogging.allowedStages.join(",") === "before-snapshot,stage-log,after-snapshot,resume-hint", "fixture transaction logging contract should expose allowed stage order");
assert(commandExecutionBoundaryContract.mode === "real-command-execution-boundary-contract", "standalone command execution boundary should expose canonical mode");
assert(commandExecutionBoundaryContract.canRunRealCommands === false, "standalone command execution boundary should block real commands");
assert(commandExecutionBoundaryContract.requiredGates.includes("transaction-log-capture-ready"), "standalone command boundary should require log capture");
assert(commandExecutionBoundaryContract.requiredGates.includes("post-install-verify-handoff"), "standalone command boundary should require verify handoff");
assert(commandExecutionBoundaryContract.commandAllowlist.disallowed.includes("arbitrary shell strings"), "standalone command boundary should reject arbitrary shell strings");
const forcedExecutionGate = buildRealInstallExecutionGate(manifest, { userAuthorized: true, executorEnabled: true });
assert(forcedExecutionGate.allowed === false, "real install execution gate must still block even if switches are forced before executor exists");
assert(
  forcedExecutionGate.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"),
  "forced real install switches should still be blocked without desktop one-click origin",
);
const executorState = realInstallExecutorState({ userAuthorized: true, executorEnabled: true });
assert(executorState.implemented === true, "executor state should say the real executor is implemented");
assert(executorState.willDownload === false, "executor state must not claim it will download");
assert(executorState.willRunInstaller === false, "executor state must not claim it will run installers");
assert(executorState.willMutateSystem === false, "executor state must not claim it will mutate the system");
const ignoredAuthorizationOptions = realInstallExecutionOptionsFromPayload({
  userAuthorized: true,
  executorEnabled: true,
});
assert(ignoredAuthorizationOptions.userAuthorized === false, "real install authorization payload should be ignored without preview mode");
assert(ignoredAuthorizationOptions.executorEnabled === false, "executor enablement payload should be ignored without preview mode");
const previewAuthorizationOptions = realInstallExecutionOptionsFromPayload({
  authorizationPreview: true,
  userAuthorized: true,
  executorEnabled: true,
});
assert(previewAuthorizationOptions.authorizationMode === "preview-only", "real install authorization preview should be explicit");
assert(previewAuthorizationOptions.userAuthorized === true, "authorization preview should reflect user authorization state");
assert(previewAuthorizationOptions.executorEnabled === true, "authorization preview should reflect executor enablement state");
assert(validation.dependencyValidation?.ok === true, "manifest dependency graph should remain valid");
assert(validation.defaultSource === "domestic", "domestic source should stay first");
assert(validation.fallbackSource === "global", "global source should stay as fallback");
assert(validation.blockingCount === 0, "manifest data readiness should have no blocking items after WebView2 metadata is pinned");
assert(validation.readinessMatrix?.mode === "real-install-readiness-matrix", "validation should expose a real install readiness matrix");
assert(validation.readinessMatrix?.itemCount === manifest.items.length, "readiness matrix should cover every manifest item");
assert(validation.readinessMatrix?.blockingCount === validation.blockingCount, "readiness matrix should match validation blocking count");
assert(validation.readinessMatrix?.missingCheckCount === 0, "readiness matrix should have no missing manifest safety checks");
assert(missing.length === 0, "canonical manifest validation should have no missing real-install fields after metadata is pinned");
assert(JSON.stringify(readinessMatrix.sourceOrder) === JSON.stringify(["domestic", "global"]), "standalone readiness matrix should preserve source order");
assert(readinessMatrix.rows.length === manifest.items.length, "standalone readiness matrix should cover every manifest item");
assert(readinessMatrix.rows.every((row) => row.sourceAttempts?.[0]?.source === "domestic"), "readiness matrix should keep domestic source first");
assert(readinessMatrix.rows.some((row) => row.sourceAttempts?.some((attempt) => attempt.source === "global")), "readiness matrix should include global fallback where configured");
assert(readinessMatrix.rows.every((row) => row.readyForRealInstall === true), "every manifest item should be metadata-ready after WebView2 metadata is pinned");
assert(readinessMatrix.rows.every((row) => row.missingChecks.length === 0), "no manifest item should have missing field checks after metadata is pinned");
for (const npmItemId of ["claude", "codex"]) {
  const row = readinessMatrix.rows.find((entry) => entry.id === npmItemId);
  assert(row && row.readyForRealInstall === true, `${npmItemId} npm metadata should now be ready for real install gates`);
  assert(!row.missingChecks.some((check) => check.key === "packageVersion"), `${npmItemId} should not miss npm package version after pinning`);
  assert(!row.missingChecks.some((check) => check.key === "packageIntegrity"), `${npmItemId} should not miss npm package integrity after pinning`);
  assert(!row.missingChecks.some((check) => check.key === "targetVersion"), `${npmItemId} should not miss target version after pinning`);
}
const nodeRow = readinessMatrix.rows.find((entry) => entry.id === "node");
assert(nodeRow && nodeRow.readyForRealInstall === true, "node MSI metadata should now be ready for real install gates");
for (const key of ["targetVersion", "directUrl", "fileName", "checksum", "silentInstallerArgs", "provenance.referenceUrl", "provenance.verifiedAt", "provenance.verificationMethod"]) {
  assert(!nodeRow.missingChecks.some((check) => check.key === key), `node should not miss ${key} after MSI metadata is pinned`);
}
const npmRow = readinessMatrix.rows.find((entry) => entry.id === "npm");
assert(npmRow && npmRow.readyForRealInstall === true, "npm should now be ready because it is bundled with the pinned Node.js MSI");
for (const key of ["provenance.referenceUrl", "provenance.verifiedAt", "provenance.verificationMethod"]) {
  assert(!npmRow.missingChecks.some((check) => check.key === key), `npm should not miss ${key} after inheriting Node.js source evidence`);
}
const gitRow = readinessMatrix.rows.find((entry) => entry.id === "git");
assert(gitRow && gitRow.readyForRealInstall === true, "Git installer metadata should now be ready for real install gates");
for (const key of ["targetVersion", "directUrl", "fileName", "checksum", "silentInstallerArgs", "provenance.referenceUrl", "provenance.verifiedAt", "provenance.verificationMethod"]) {
  assert(!gitRow.missingChecks.some((check) => check.key === key), `git should not miss ${key} after installer metadata is pinned`);
}
const pythonRow = readinessMatrix.rows.find((entry) => entry.id === "python");
assert(pythonRow && pythonRow.readyForRealInstall === true, "Python installer metadata should now be ready for real install gates");
for (const key of ["targetVersion", "directUrl", "fileName", "checksum", "provenance.referenceUrl", "provenance.verifiedAt", "provenance.verificationMethod"]) {
  assert(!pythonRow.missingChecks.some((check) => check.key === key), `python should not miss ${key} after installer metadata is pinned`);
}
const webview2Row = readinessMatrix.rows.find((entry) => entry.id === "webview2");
assert(webview2Row && webview2Row.readyForRealInstall === true, "WebView2 installer metadata should now be ready for real install gates");
for (const key of ["targetVersion", "directUrl", "fileName", "checksum", "silentInstallerArgs", "provenance.referenceUrl", "provenance.verifiedAt", "provenance.verificationMethod"]) {
  assert(!webview2Row.missingChecks.some((check) => check.key === key), `webview2 should not miss ${key} after installer metadata is pinned`);
}
assert(readinessMatrix.rows.every((row) => row.checks.some((check) => check.key === "postInstallVerify" && check.ready === true)), "readiness matrix should require post-install verification for every item");
assert(preflight.realInstallEnabled === true, "install preflight should mirror the enabled gated real install switch");
assert(plan.willExecute === false, "real install execution plan must not execute in the development sidecar");
assert(plan.allowed === false, "real install execution plan should be blocked");
assert(plan.executor?.implemented === true, "real install execution plan should expose implemented gated executor state");
assert(plan.executor?.willMutateSystem === false, "real install execution plan should say it will not mutate the system");
assert(plan.workOrder?.mode === "real-install-work-order", "real install execution plan should include a flattened work order");
assert(plan.workOrder?.willExecute === false, "real install work order must not execute");
assert(plan.workOrder?.canExecute === false, "real install work order should fail closed");
assert(plan.fallbackPlan?.mode === "real-install-fallback-plan", "real install execution plan should include a fallback plan");
assert(plan.fallbackPlan?.willExecute === false, "real install fallback plan must not execute");
assert(plan.fallbackPlan?.sourceOrder?.[0] === "domestic", "real install fallback plan should keep domestic first");
assert(plan.fallbackPlan?.sourceOrder?.[1] === "global", "real install fallback plan should keep global second");
assert(plan.runnerPlan?.mode === "real-install-runner-plan", "real install execution plan should include a runner state machine plan");
assert(plan.runnerPlan?.willExecute === false && plan.runnerPlan?.canExecute === false, "real install runner plan must remain non-executing");
assert(plan.runnerPlan?.sourceOrder?.[0] === "domestic", "real install runner plan should keep domestic first");
assert(plan.transactionPlan?.mode === "real-install-transaction-plan", "real install execution plan should include a transaction safety plan");
assert(plan.transactionPlan?.willExecute === false && plan.transactionPlan?.canExecute === false, "real install transaction plan must remain non-executing");
assert(plan.transactionPlan?.itemCount === plan.runnerPlan.itemCount, "transaction plan should cover every runner item");
assert(plan.transactionPlan?.items?.every((item) => item.snapshot?.required === true && item.snapshot?.willWrite === false), "transaction plan should require non-writing snapshots for every item");
assert(plan.transactionPlan?.items?.every((item) => item.logs?.required === true && item.logs?.willWrite === false), "transaction plan should require non-writing logs for every item");
assert(plan.transactionPlan?.items?.every((item) => item.rollback?.required === true && item.rollback?.willExecute === false), "transaction plan should require non-executing rollback for every item");
assert(plan.transactionPlan?.items?.every((item) => item.verify?.mustPassBeforeNextItem === true && item.verify?.willExecute === false), "transaction plan should gate each next item on post-install verification");
assert(plan.transactionPlan?.safetyInvariants?.some((item) => item.includes("no installer starts before checksum passes")), "transaction plan should preserve checksum-before-install invariant");
assert(plan.runnerAudit?.mode === "real-install-runner-audit", "real install execution plan should include a runner audit");
assert(plan.runnerAudit?.willExecute === false && plan.runnerAudit?.canExecute === false, "real install runner audit must remain non-executing");
assert(plan.runnerAudit?.summary?.stageCount === plan.runnerPlan.stageCount, "runner audit should summarize every runner stage");
assert(plan.runnerAudit?.summary?.blockedStageCount === plan.runnerPlan.stageCount, "runner audit should report every runner stage blocked");
const planMissingFieldCount = plan.steps.reduce((total, step) => total + (step.missingBeforeRealInstall || []).length, 0);
assert(plan.runnerAudit?.summary?.missingFieldCount === planMissingFieldCount, "runner audit should include plan missing fields");
assert(plan.runnerAudit?.sourcePolicy?.domesticFirst === true, "runner audit should preserve domestic-first policy");
assert(plan.runnerAudit?.sourcePolicy?.fallbackAfterFailureOnly === true, "runner audit should preserve fallback-after-failure policy");
assert(plan.runnerAudit?.gates?.blockers?.some((blocker) => blocker.type === "user-authorization-missing"), "runner audit should include user authorization gate blocker");
assert(plan.runnerAudit?.gates?.blockers?.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "runner audit should include desktop one-click gate blocker");
assert(plan.runnerAudit?.nextRequiredWork?.some((item) => item.includes("desktop one-click")), "runner audit should explain the next required desktop one-click authorization work");
assert(plan.executorStageAudit?.mode === "real-install-executor-stage-audit", "real install execution plan should include an executor stage audit");
assert(plan.executorStageAudit?.willExecute === false && plan.executorStageAudit?.canExecute === false, "executor stage audit must remain non-executing");
assert(plan.executorStageAudit?.summary?.stageCount === plan.runnerPlan.stageCount, "executor stage audit should cover every runner stage");
assert(plan.executorStageAudit?.summary?.blockedStageCount === plan.runnerPlan.stageCount, "executor stage audit should report every stage blocked");
assert(plan.executorStageAudit?.summary?.failedCheckCount > 0, "executor stage audit should report failed pre-execution checks while real executor is blocked");
assert(plan.executorStageAudit?.summary?.mutationStageCount > 0, "executor stage audit should identify mutating stages");
assert(plan.executorStageAudit?.runtimeGuarantees?.willDownload === false, "executor stage audit should guarantee no download");
assert(plan.executorStageAudit?.runtimeGuarantees?.willRunInstaller === false, "executor stage audit should guarantee no installer execution");
assert(plan.executorStageAudit?.runtimeGuarantees?.willRunNpmInstall === false, "executor stage audit should guarantee no npm install");
assert(plan.executorStageAudit?.runtimeGuarantees?.willMutateSystem === false, "executor stage audit should guarantee no system mutation");
assert(plan.executorStageAudit?.invariants?.includes("fresh environment check must happen before any mutating stage"), "executor stage audit should require fresh env check before mutation");
assert(plan.executorStageAudit?.stageRows?.every((row) => row.status === "blocked-before-execution" && row.willExecute === false), "executor stage audit rows must be blocked and non-executing");
assert(plan.executorStageAudit?.stageRows?.some((row) => row.stage === "install" && row.preExecutionChecks.some((check) => check.key === "checksum-passed-before-install")), "executor stage audit should require checksum before installer stages");
assert(plan.executorStageAudit?.stageRows?.some((row) => row.stage === "npm-install" && row.preExecutionChecks.some((check) => check.key === "package-integrity-pinned")), "executor stage audit should require npm integrity before npm install stages");
assert(plan.executorStageAudit?.stageRows?.some((row) => row.stage === "verify" && row.preExecutionChecks.some((check) => check.key === "must-pass-before-next-item" && check.satisfied === true)), "executor stage audit should require verify before next item");
assert(plan.lockPlan?.mode === "real-install-run-lock-plan", "real install execution plan should include a run lock plan");
assert(plan.lockPlan?.canAcquire === false && plan.lockPlan?.willAcquire === false, "real install run lock plan should not acquire while blocked");
assert(plan.lockPlan?.lockScope === "single-env-install-run", "real install run lock plan should protect a single env install run");
assert(plan.lockPlan?.runtimeGuarantees?.willMutateSystem === false, "real install run lock plan should guarantee no system mutation");
assert(plan.executorTranscript?.mode === "real-install-executor-transcript", "real install execution plan should include executor transcript");
assert(plan.executorTranscript?.willExecute === true && plan.executorTranscript?.canExecute === true, "executor transcript should describe the gated execution path");
assert(plan.executorTranscript?.transcript?.[0]?.stage === "lock", "executor transcript should start with lock");
assert(plan.executorTranscript?.transcript?.[1]?.stage === "fresh-check", "executor transcript should run fresh check before install stages");
assert(plan.executorTranscript?.transcript?.at(-1)?.stage === "release-lock", "executor transcript should release lock last");
assert(plan.executorTranscript?.transcript?.some((stage) => stage.stage === "download"), "executor transcript should include download stages");
assert(plan.executorTranscript?.transcript?.some((stage) => stage.stage === "checksum"), "executor transcript should include checksum stages");
assert(plan.executorTranscript?.transcript?.some((stage) => stage.stage === "npm-install"), "executor transcript should include npm install stages");
assert(plan.executorTranscript?.transcript?.some((stage) => stage.stage === "completion-check"), "executor transcript should include completion check");
assert(plan.executorTranscript?.runtimeGuarantees?.willMutateSystem === true, "executor transcript should describe the authorized mutating path");
assert(plan.executorHandlerMap?.mode === "real-install-executor-handler-map", "real install execution plan should include executor handler map");
assert(plan.executorHandlerMap?.canDispatch === true && plan.executorHandlerMap?.willExecute === true, "executor handler map should describe implemented gated handlers");
assert(plan.executorHandlerMap?.missingHandlerStages?.length === 0, "executor handler map should cover every transcript stage type");
assert(plan.executorHandlerMap?.handlers?.lock?.handlerName === "acquireRealInstallRunLockHandler", "lock stage should map to real run lock handler");
assert(plan.executorHandlerMap?.handlers?.["fresh-check"]?.handlerName === "runFreshEnvironmentCheckHandler", "fresh-check stage should map to env check handler");
assert(plan.executorHandlerMap?.handlers?.download?.handlerName === "downloadInstallerToCacheHandler", "download stage should map to cache download handler");
assert(plan.executorHandlerMap?.handlers?.checksum?.handlerName === "verifyCachedInstallerChecksumHandler", "checksum stage should map to sha256 handler");
assert(plan.executorHandlerMap?.handlers?.install?.handlerName === "runSilentInstallerHandler", "install stage should map to silent installer handler");
assert(plan.executorHandlerMap?.handlers?.["npm-install"]?.handlerName === "runNpmGlobalInstallHandler", "npm-install stage should map to npm global install handler");
assert(plan.executorHandlerMap?.handlers?.verify?.handlerName === "runPostInstallVerifyHandler", "verify stage should map to post-install verify handler");
assert(plan.executorHandlerMap?.handlers?.["completion-check"]?.handlerName === "runCompletionEnvironmentCheckHandler", "completion-check stage should map to login gate env check handler");
assert(plan.executorHandlerMap?.handlers?.["release-lock"]?.handlerName === "releaseRealInstallRunLockHandler", "release-lock stage should map to lock release handler");
assert(Object.values(plan.executorHandlerMap?.handlers || {}).every((handler) => handler.implemented === true && handler.willExecute === true), "executor handlers should describe implemented gated execution handlers");
assert(plan.executorDispatchPlan?.mode === "real-install-executor-dispatch-plan", "real install execution plan should include executor dispatch plan");
assert(plan.executorDispatchPlan?.canDispatch === true && plan.executorDispatchPlan?.willExecute === true, "executor dispatch plan should describe the gated execution path");
assert(plan.executorDispatchPlan?.summary?.dispatchStageCount === plan.executorTranscript.stageCount, "executor dispatch plan should cover every transcript stage");
assert(plan.executorDispatchPlan?.summary?.missingHandlerStageCount === 0, "executor dispatch plan should have no missing handler stages");
assert(plan.executorDispatchPlan?.dispatchRows?.[0]?.handlerName === "acquireRealInstallRunLockHandler", "executor dispatch should start with lock handler");
assert(plan.executorDispatchPlan?.dispatchRows?.[1]?.handlerName === "runFreshEnvironmentCheckHandler", "executor dispatch should run fresh env check before install stages");
assert(plan.executorDispatchPlan?.dispatchRows?.at(-1)?.handlerName === "releaseRealInstallRunLockHandler", "executor dispatch should end with lock release handler");
assert(plan.executorDispatchPlan?.dispatchRows?.some((row) => row.stage === "install" && row.handlerName === "runSilentInstallerHandler"), "executor dispatch should bind install stages to installer handler");
assert(plan.executorDispatchPlan?.dispatchRows?.some((row) => row.stage === "npm-install" && row.handlerName === "runNpmGlobalInstallHandler"), "executor dispatch should bind npm-install stages to npm handler");
assert(plan.executorDispatchPlan?.dispatchRows?.every((row) => row.handlerImplemented === true && row.willExecute === true), "executor dispatch rows should bind implemented gated handlers");
assert(plan.executorDispatchPlan?.runtimeGuarantees?.willMutateSystem === true, "executor dispatch plan should describe the authorized mutating path");
assert(plan.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "real install execution plan should include executor handler registry");
assert(plan.executorHandlerRegistry?.registeredHandlerCount === plan.executorHandlerRegistry?.handlerStages?.length, "executor handler registry should register every stage");
assert(plan.executorHandlerRegistry?.missingRegisteredStages?.length === 0, "executor handler registry should not miss registered stages");
assert(plan.executorHandlerRegistry?.handlerNames?.includes("verifyCachedInstallerChecksumHandler"), "executor handler registry should include checksum handler");
const rebuiltExecutorHandlerRegistry = buildRealInstallExecutorHandlerRegistry(plan);
assert(rebuiltExecutorHandlerRegistry.registeredHandlerCount === plan.executorHandlerRegistry.registeredHandlerCount, "standalone handler registry builder should match plan registry");
assert(plan.executorRuntimePlan?.mode === "real-install-executor-runtime-plan", "real install execution plan should include executor runtime skeleton");
assert(plan.executorRuntimePlan?.canDispatch === false && plan.executorRuntimePlan?.willExecute === false, "executor runtime skeleton must remain non-dispatching");
assert(plan.executorRuntimePlan?.summary?.dispatchStageCount === plan.executorDispatchPlan.summary.dispatchStageCount, "executor runtime skeleton should cover every dispatch row");
assert(plan.executorRuntimePlan?.summary?.blockedStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "executor runtime skeleton should block every stage while gates are closed");
assert(plan.executorRuntimePlan?.summary?.registeredHandlerStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "executor runtime skeleton should know every stage has a registered handler");
assert(plan.executorRuntimePlan?.stages?.[0]?.stage === "lock", "executor runtime skeleton should start with lock");
assert(plan.executorRuntimePlan?.stages?.at(-1)?.stage === "release-lock", "executor runtime skeleton should end with release lock");
assert(plan.executorRuntimePlan?.runtimeGuarantees?.willMutateSystem === false, "executor runtime skeleton should guarantee no mutation");
assert(plan.commandExecutionBoundaryPlan?.mode === "real-command-execution-boundary-plan", "real install plan should include command execution boundary plan");
assert(plan.commandExecutionBoundaryPlan?.canExecute === false, "command execution boundary plan should be non-executing");
assert(plan.commandExecutionBoundaryPlan?.summary?.installerRowCount >= 1, "command boundary plan should include installer rows");
assert(plan.commandExecutionBoundaryPlan?.summary?.npmRowCount >= 1, "command boundary plan should include npm rows");
assert(plan.commandExecutionBoundaryPlan?.summary?.verifyRowCount >= 1, "command boundary plan should include verify rows");
assert(plan.commandExecutionBoundaryPlan?.summary?.failedGateCount > 0, "command boundary plan should list failed gates");
assert(plan.commandExecutionBoundaryPlan?.rows?.some((row) => row.stage === "install" && row.needsAdminOrUac === true), "command boundary plan should flag admin/UAC installer rows");
assert(plan.commandExecutionBoundaryPlan?.rows?.some((row) => row.stage === "npm-install" && row.integrityPinned === true), "command boundary plan should require npm integrity");
assert(plan.commandExecutionBoundaryPlan?.rows?.some((row) => row.stage === "verify" && row.allowlist?.policy === "post-install-verify-read-only"), "command boundary plan should mark verify rows read-only");
assert(plan.commandRunnerPreflightPlan?.mode === "guarded-real-command-runner-preflight-plan", "real install plan should include guarded command runner preflight plan");
assert(plan.commandRunnerPreflightPlan?.canExecute === false, "guarded command runner preflight should be non-executing");
assert(plan.commandRunnerPreflightPlan?.summary?.rowCount === plan.commandExecutionBoundaryPlan.summary.rowCount, "guarded command runner preflight should cover every command boundary row");
assert(plan.commandRunnerPreflightPlan?.summary?.blockerCount > 0, "guarded command runner preflight should list blockers");
assert(plan.commandRunnerPreflightPlan?.rows?.some((row) => row.blockers.includes("command-log-preparation-disabled")), "guarded command runner preflight should keep log preparation disabled");
assert(plan.commandRunnerPreflightPlan?.runtimeGuarantees?.willMutateSystem === false, "guarded command runner preflight should guarantee no mutation");
assert(plan.commandLogPreparationPlan?.mode === "guarded-real-command-log-preparation-plan", "real install plan should include command log preparation plan");
assert(plan.commandLogPreparationPlan?.canPrepare === false, "real install plan should keep command log preparation disabled by default");
assert(plan.commandLogPreparationPlan?.summary?.rowCount === plan.commandRunnerPreflightPlan.summary.rowCount, "command log preparation should cover every guarded preflight row");
assert(plan.commandLogPreparationPlan?.summary?.blockerCount > 0, "command log preparation should list blockers while disabled");
assert(plan.commandLogPreparationPlan?.runtimeGuarantees?.willMutateSystem === false, "command log preparation should guarantee no mutation");
assert(plan.commandSpawnGatePlan?.mode === "guarded-real-command-spawn-gate-plan", "real install plan should include command spawn gate plan");
assert(plan.commandSpawnGatePlan?.willSpawn === false, "real install command spawn gate should not spawn");
assert(plan.commandSpawnGatePlan?.summary?.rowCount === plan.commandLogPreparationPlan.summary.rowCount, "command spawn gate should cover every command preparation row");
assert(plan.commandSpawnGatePlan?.summary?.blockerCount > 0, "command spawn gate should list blockers while disabled");
assert(plan.commandSpawnGatePlan?.rows?.some((row) => row.blockers.includes("run-lock-not-held")), "command spawn gate should require run lock");
assert(plan.commandSpawnGatePlan?.rows?.some((row) => row.blockers.includes("command-log-placeholders-not-prepared")), "command spawn gate should require prepared command logs");
assert(plan.commandSpawnGatePlan?.runtimeGuarantees?.willMutateSystem === false, "command spawn gate should guarantee no mutation");
assert(plan.runnerPlan?.items?.every((item) => item.attempts[0]?.source === "domestic"), "runner plan should start every item with domestic source");
assert(
  plan.runnerPlan?.items?.some((item) => item.attempts.some((attempt) => attempt.source === "global" && attempt.runAfter === "previous-source-attempt-failed")),
  "runner plan should run global only after previous source attempt failure",
);
assert(
  plan.runnerPlan?.items?.every((item) => item.attempts.every((attempt) => attempt.stages.every((stage) => stage.willExecute === false))),
  "runner plan stages must remain non-executing",
);
assert(
  plan.runnerPlan?.items?.some((item) => item.attempts.some((attempt) => attempt.stages.some((stage) => stage.name === "install" || stage.name === "npm-install"))),
  "runner plan should include installer or npm-install stages",
);
const codexStep = plan.steps.find((step) => step.id === "codex");
assert(codexStep, "real install plan should include codex step");
const nodeStep = plan.steps.find((step) => step.id === "node");
assert(nodeStep, "real install plan should include node dependency step");
const nodeDomesticAttempt = nodeStep.attempts.find((attempt) => attempt.source === "domestic");
const nodeDomesticInstallStage = nodeDomesticAttempt?.stagePlan?.find((stage) => stage.name === "install");
assert(nodeDomesticInstallStage?.exitCodePolicy?.kind === "msi", "node domestic install stage should carry MSI exit code policy");
assert(nodeDomesticInstallStage.exitCodePolicy.rebootSuccessCodes.includes(3010), "node MSI exit code policy should preserve reboot success code");
assert(nodeDomesticInstallStage.exitCodePolicy.fallbackFailureCodes.includes(1619), "node MSI exit code policy should preserve fallback failure code");
const codexDomesticAttempt = codexStep.attempts.find((attempt) => attempt.source === "domestic");
const codexGlobalAttempt = codexStep.attempts.find((attempt) => attempt.source === "global");
assert(codexDomesticAttempt?.commandPlan?.kind === "npm", "codex domestic attempt should use npm command plan");
assert(codexDomesticAttempt.commandPlan.args.includes("install") && codexDomesticAttempt.commandPlan.args.includes("-g"), "codex domestic npm command should install globally");
assert(codexDomesticAttempt.commandPlan.args.includes("@openai/codex@0.137.0"), "codex domestic npm command should pin package version");
assert(codexDomesticAttempt.commandPlan.args.includes("--registry=https://registry.npmmirror.com"), "codex domestic npm command should pin domestic registry");
assert(codexDomesticAttempt.commandPlan.integrity === "sha512-1jUsCnzDBwv7Z4VFZajIlsz41fC18qg6d5qK4PEZhiUk0zJHS90/uGBA70aQPUJLTUZShvyKVAANjw6J/D9eYQ==", "codex domestic npm command should carry integrity metadata");
assert(codexDomesticAttempt.stagePlan.some((stage) => stage.name === "npm-install" && stage.willExecute === false), "codex domestic npm stage should remain non-executing");
assert(codexDomesticAttempt.stagePlan.find((stage) => stage.name === "npm-install")?.exitCodePolicy?.kind === "npm", "codex domestic npm stage should carry npm exit code policy");
assert(codexGlobalAttempt?.commandPlan?.kind === "npm", "codex global attempt should use npm command plan");
assert(codexGlobalAttempt.commandPlan.args.includes("--registry=https://registry.npmjs.org"), "codex global npm command should pin global registry");
assert(codexGlobalAttempt.commandPlan.args.includes("@openai/codex@0.137.0"), "codex global npm command should pin package version");
assert(codexGlobalAttempt.stagePlan.some((stage) => stage.name === "npm-install" && stage.willExecute === false), "codex global npm stage should remain non-executing");
assert(
  plan.fallbackPlan?.items?.every((item) => item.primarySource === "domestic"),
  "real install fallback plan should use domestic as primary source for every item",
);
assert(
  plan.fallbackPlan?.items?.some((item) => item.fallbackSources.includes("global")),
  "real install fallback plan should include global fallback source",
);
assert(plan.workOrder?.itemCount >= plan.steps.length, "real install work order should include source-attempt work items");
assert(plan.workOrder?.items?.every((item) => item.canExecute === false && item.willExecute === false), "real install work order should keep every item non-executing before authorization");
assert(
  plan.workOrder?.items?.every((item) => item.canExecute === false && item.willExecute === false),
  "every real install work item should remain non-executing",
);
assert(
  plan.workOrder?.items?.every((item) => item.canExecute === false && item.willExecute === false),
  "every real install work item should remain blocked before desktop one-click authorization",
);
assert(plan.gate.blockers.length >= 1, "real install execution plan should include gate blockers");
assert(
  plan.gate.blockers.some((blocker) => blocker.type === "user-authorization-missing"),
  "real install execution plan should include user authorization blocker",
);
const defaultTicket = buildRealInstallAuthorizationTicket(manifest, ["codex"]);
assert(defaultTicket.mode === "real-install-authorization-ticket", "authorization ticket should expose canonical mode");
assert(defaultTicket.issued === false && defaultTicket.willExecute === false, "default authorization ticket should not be issued or executable");
assert(defaultTicket.blockers.some((blocker) => blocker.type === "authorization-ticket-preview-missing"), "default authorization ticket should require explicit preview");
assert(plan.authorizationTicket?.issued === false, "normal real install plan should include a non-issued authorization ticket");
assert(plan.gate.authorizationTicket?.issued === false, "normal real install gate should include a non-issued authorization ticket");
assert(plan.gate.blockers.some((blocker) => blocker.type === "authorization-ticket-missing"), "normal real install plan should be blocked by missing authorization ticket");
assert(authorizedPreviewPlan.executor.authorizationMode === "preview-only", "authorized preview plan should expose preview-only authorization mode");
assert(authorizedPreviewPlan.executor.userAuthorized === true, "authorized preview plan should reflect user authorization");
assert(authorizedPreviewPlan.executor.enabled === true, "authorized preview plan should reflect executor enablement");
assert(authorizedPreviewPlan.authorizationTicket?.issued === true, "authorized preview plan should issue a preview authorization ticket");
assert(authorizedPreviewPlan.authorizationTicket?.previewOnly === true, "authorized preview ticket should be preview-only");
assert(authorizedPreviewPlan.authorizationTicket?.ticketId?.startsWith("preview-"), "authorized preview ticket should expose a deterministic preview id");
assert(JSON.stringify(authorizedPreviewPlan.authorizationTicket?.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]), "authorized preview ticket should bind expanded target ids");
assert(authorizedPreviewPlan.authorizationTicket?.willExecute === false, "authorized preview ticket must remain non-executing");
assert(authorizedPreviewPlan.authorizationTicket?.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "authorized preview ticket should still require desktop one-click origin");
assert(authorizedPreviewPlan.allowed === false, "authorized preview plan must still be blocked while manifest/executor gates are incomplete");
assert(authorizedPreviewPlan.willExecute === false, "authorized preview plan must not execute");
assert(
  authorizedPreviewPlan.gate.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"),
  "authorized preview plan should still be blocked without desktop one-click origin",
);
assert(
  JSON.stringify(plan.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
  "real install execution plan should expand dependencies in manifest order",
);
assert(
  plan.steps.every((step) => step.attempts[0]?.source === "domestic"),
  "real install execution plan should keep domestic source first",
);
assert(
  plan.steps.some((step) => step.attempts.some((attempt) => attempt.source === "global")),
  "real install execution plan should include global fallback attempts",
);
assert(
  plan.steps.some((step) => step.attempts.some((attempt) => attempt.operation?.stages?.length)),
  "real install execution plan should describe operation stages without executing them",
);
assert(
  plan.steps.some((step) => step.attempts.some((attempt) => attempt.commandPlan)),
  "real install execution plan should include command plans without executing them",
);
assert(
  plan.steps.every((step) => step.attempts.every((attempt) => Array.isArray(attempt.stagePlan) && attempt.stagePlan.length >= 1)),
  "real install execution plan should include stage plans for every source attempt",
);
assert(
  plan.steps.every((step) => step.attempts.every((attempt) => attempt.stagePlan.every((stage) => stage.willExecute === false))),
  "real install stage plans must remain non-executing before desktop one-click authorization",
);
assert(plan.cacheRoot, "real install execution plan should include a cache root");
assert(
  plan.steps.some((step) => step.attempts.some((attempt) => attempt.operation?.cachePlan)),
  "real install execution plan should include download cache plans",
);
const rebuiltWorkOrder = buildRealInstallWorkOrder(plan);
assert(rebuiltWorkOrder.itemCount === plan.workOrder.itemCount, "standalone work order builder should match the plan work order");
const rebuiltFallbackPlan = buildRealInstallFallbackPlan(plan);
assert(rebuiltFallbackPlan.itemCount === plan.fallbackPlan.itemCount, "standalone fallback plan builder should match the plan fallback plan");
const rebuiltRunnerPlan = buildRealInstallRunnerPlan(plan);
assert(rebuiltRunnerPlan.attemptCount === plan.runnerPlan.attemptCount, "standalone runner plan builder should match the plan runner attempts");
assert(rebuiltRunnerPlan.stageCount === plan.runnerPlan.stageCount, "standalone runner plan builder should match the plan runner stages");
const rebuiltTransactionPlan = buildRealInstallTransactionPlan(plan);
assert(rebuiltTransactionPlan.itemCount === plan.transactionPlan.itemCount, "standalone transaction plan builder should match the plan transaction items");
assert(rebuiltTransactionPlan.stageCount === plan.transactionPlan.stageCount, "standalone transaction plan builder should match the plan transaction stages");
const rebuiltRunnerAudit = buildRealInstallRunnerAudit(plan);
assert(rebuiltRunnerAudit.summary.stageCount === plan.runnerAudit.summary.stageCount, "standalone runner audit builder should match the plan audit stages");
assert(rebuiltRunnerAudit.summary.blockedStageCount === plan.runnerAudit.summary.blockedStageCount, "standalone runner audit builder should match blocked stage count");
const rebuiltExecutorStageAudit = buildRealInstallExecutorStageAudit(plan);
assert(rebuiltExecutorStageAudit.summary.stageCount === plan.executorStageAudit.summary.stageCount, "standalone executor stage audit builder should match the plan audit stages");
assert(rebuiltExecutorStageAudit.summary.failedCheckCount === plan.executorStageAudit.summary.failedCheckCount, "standalone executor stage audit builder should match failed pre-execution checks");
const rebuiltRunLockPlan = buildRealInstallRunLockPlan(plan);
assert(rebuiltRunLockPlan.mode === "real-install-run-lock-plan", "standalone run lock builder should expose canonical mode");
assert(rebuiltRunLockPlan.canAcquire === false && rebuiltRunLockPlan.willAcquire === false, "standalone run lock builder should fail closed");
const rebuiltExecutorTranscript = buildRealInstallExecutorTranscript(plan);
assert(rebuiltExecutorTranscript.stageCount === plan.executorTranscript.stageCount, "standalone executor transcript builder should match plan transcript stage count");
assert(rebuiltExecutorTranscript.transcript[0].stage === "lock", "standalone executor transcript should start with lock");
const rebuiltExecutorHandlerMap = buildRealInstallExecutorHandlerMap(plan);
assert(rebuiltExecutorHandlerMap.handlerCount === plan.executorHandlerMap.handlerCount, "standalone executor handler map should match plan handler count");
assert(rebuiltExecutorHandlerMap.missingHandlerStages.length === 0, "standalone executor handler map should cover every transcript stage");
const rebuiltExecutorDispatchPlan = buildRealInstallExecutorDispatchPlan(plan);
assert(rebuiltExecutorDispatchPlan.summary.dispatchStageCount === plan.executorDispatchPlan.summary.dispatchStageCount, "standalone executor dispatch builder should match plan dispatch stage count");
assert(rebuiltExecutorDispatchPlan.dispatchRows.every((row) => row.canDispatch === true && row.willExecute === true), "standalone executor dispatch rows should describe implemented gated handlers");
const rebuiltExecutorRuntimePlan = buildRealInstallExecutorRuntimePlan(plan);
assert(rebuiltExecutorRuntimePlan.summary.dispatchStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "standalone executor runtime builder should match plan runtime stage count");
assert(rebuiltExecutorRuntimePlan.stages.every((stage) => stage.canDispatch === false && stage.willExecute === false), "standalone executor runtime stages must remain blocked");
const rebuiltCommandRunnerPreflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
  commandLogRoot: path.join(root, "runtime", "readiness-command-logs"),
});
assert(rebuiltCommandRunnerPreflightPlan.summary.rowCount === plan.commandRunnerPreflightPlan.summary.rowCount, "standalone guarded command runner preflight should match plan row count");
assert(rebuiltCommandRunnerPreflightPlan.rows.every((row) => row.willSpawn === false), "standalone guarded command runner preflight must not spawn");
const rebuiltCommandLogPreparationPlan = buildGuardedRealCommandLogPreparationPlan(rebuiltCommandRunnerPreflightPlan, {
  commandLogPreparationEnabled: true,
});
assert(rebuiltCommandLogPreparationPlan.summary.rowCount === plan.commandLogPreparationPlan.summary.rowCount, "standalone command log preparation should match plan row count");
assert(rebuiltCommandLogPreparationPlan.summary.readyRowCount === rebuiltCommandLogPreparationPlan.summary.rowCount, "enabled standalone command log preparation should make every row ready");
assert(rebuiltCommandLogPreparationPlan.runtimeGuarantees.willMutateSystem === false, "standalone command log preparation must not mutate");
const rebuiltCommandSpawnGatePlan = buildGuardedRealCommandSpawnGatePlan({
  ...plan,
  commandLogPreparationPlan: rebuiltCommandLogPreparationPlan,
});
assert(rebuiltCommandSpawnGatePlan.summary.rowCount === plan.commandSpawnGatePlan.summary.rowCount, "standalone command spawn gate should match plan row count");
assert(rebuiltCommandSpawnGatePlan.rows.every((row) => row.willSpawn === false), "standalone command spawn gate must not spawn");
assert(rebuiltCommandSpawnGatePlan.runtimeGuarantees.willMutateSystem === false, "standalone command spawn gate must not mutate");
const guardedSuccessDecision = guardedCommandResultDecision({ exitCode: 0 }, rebuiltCommandSpawnGatePlan.rows.find((row) => row.stage === "install") || {});
assert(guardedSuccessDecision.ok === true, "guarded command result decision should classify exit code 0 as success");
assert(guardedSuccessDecision.decision.action === "continue-to-verify", "guarded command result decision should continue to verify after success");
const guardedFallbackDecision = guardedCommandResultDecision({ exitCode: 1619 }, rebuiltCommandSpawnGatePlan.rows.find((row) => row.stage === "install" && row.sourcePriority === "primary") || {}, { hasFallbackSource: true });
assert(guardedFallbackDecision.retryable === true, "guarded command result decision should mark fallback-triggering failure retryable");
assert(guardedFallbackDecision.decision.action === "try-fallback-source", "guarded command result decision should choose fallback after primary source failure");
const guardedFixtureRunnerPlan = buildGuardedCommandFixtureRunnerPlan(rebuiltCommandSpawnGatePlan.rows.find((row) => row.stage === "install") || {});
assert(guardedFixtureRunnerPlan.mode === "guarded-command-fixture-runner-plan", "guarded fixture runner plan should expose canonical mode");
assert(guardedFixtureRunnerPlan.canRun === false && guardedFixtureRunnerPlan.willRun === false, "guarded fixture runner should be disabled by default");
assert(guardedFixtureRunnerPlan.runtimeGuarantees.willMutateSystem === false, "guarded fixture runner plan should guarantee no mutation");
const guardedRealRunnerPlan = buildGuardedRealCommandRunnerPlan(rebuiltCommandSpawnGatePlan.rows.find((row) => row.stage === "install") || {});
assert(guardedRealRunnerPlan.mode === "guarded-real-command-runner-plan", "guarded real runner plan should expose canonical mode");
assert(guardedRealRunnerPlan.canRun === false && guardedRealRunnerPlan.willSpawn === false, "guarded real runner should be fail-closed by default");
assert(guardedRealRunnerPlan.executorImplemented === true, "guarded real runner should report implemented executor");
assert(guardedRealRunnerPlan.blockers.includes("real-command-runner-disabled"), "guarded real runner should keep runner enablement blocker before desktop one-click runtime");
assert(guardedRealRunnerPlan.blockers.includes("real-command-runner-spawn-gate-not-cleared"), "guarded real runner should keep uncleared desktop one-click spawn gates");
assert(guardedRealRunnerPlan.executionAudit?.mode === "guarded-real-command-execution-audit", "guarded real runner should expose execution audit");
assert(guardedRealRunnerPlan.executionAudit.canRunNow === false, "guarded real runner execution audit should block running");
assert(guardedRealRunnerPlan.executionAudit.executorImplemented === true, "guarded real runner audit should report implemented executor");
assert(guardedRealRunnerPlan.executionAudit.checks.some((check) => check.key === "desktop-one-click"), "execution audit should include desktop one-click gate");
assert(guardedRealRunnerPlan.executionAudit.checks.some((check) => check.key === "run-lock-held"), "execution audit should include run lock gate");
assert(guardedRealRunnerPlan.executionAudit.checks.some((check) => check.key === "fresh-environment-check"), "execution audit should include fresh check gate");
assert(guardedRealRunnerPlan.executionAudit.checks.some((check) => check.key === "checksum-passed"), "execution audit should include checksum gate");
assert(guardedRealRunnerPlan.executionAudit.checks.some((check) => check.key === "admin-uac-approved"), "execution audit should include admin/UAC gate");
assert(guardedRealRunnerPlan.spawnPlan?.mode === "guarded-real-command-spawn-plan", "guarded real runner should expose a future spawn plan");
assert(guardedRealRunnerPlan.spawnPlan?.shell === false, "guarded real runner spawn plan should force shell false");
assert(guardedRealRunnerPlan.spawnPlan?.windowsHide === true, "guarded real runner spawn plan should hide process windows");
assert(guardedRealRunnerPlan.spawnPlan?.stdioPlan?.stdout === "pipe-to-prepared-log", "guarded real runner should pipe stdout to prepared logs");
assert(guardedRealRunnerPlan.spawnPlan?.stdioPlan?.stderr === "pipe-to-prepared-log", "guarded real runner should pipe stderr to prepared logs");
assert(guardedRealRunnerPlan.spawnPlan?.envPlan?.inheritMode === "allowlist", "guarded real runner env plan should inherit only allowlisted keys");
assert(guardedRealRunnerPlan.spawnPlan?.finalizationPlan?.finalizeAfterClose === true, "guarded real runner should plan finalization after process close");
assert(guardedRealRunnerPlan.spawnPlan?.handoffPlan?.verifyMustPassBeforeNextItem === true, "guarded real runner should require verify before next item");
assert(guardedRealRunnerPlan.spawnPlan?.mutationScope?.expectedToMutateWhenImplemented === true, "guarded real runner mutation scope should identify future install mutation stages");
assert(guardedRealRunnerPlan.willSpawn === false, "guarded real runner plan must remain non-spawning while local runner is disabled");
assert(guardedRealRunnerPlan.runtimeGuarantees.willMutateSystem === false, "guarded real runner plan should guarantee no mutation");
const blockedSnapshot = buildRealInstallBlockedSnapshot(plan);
assert(blockedSnapshot.mode === "real-install-blocked-snapshot", "blocked snapshot should expose a canonical mode");
assert(blockedSnapshot.realInstallBlocked === true, "blocked snapshot should mark real install as blocked");
assert(blockedSnapshot.reason === "user-authorization-missing", "blocked snapshot should expose authorization blocker as the primary reason");
assert(blockedSnapshot.canExecute === false && blockedSnapshot.willExecute === false, "blocked snapshot must be non-executing");
assert(blockedSnapshot.summary.stageCount === plan.runnerPlan.stageCount, "blocked snapshot should summarize runner stages");
assert(blockedSnapshot.summary.blockedStageCount === plan.runnerPlan.stageCount, "blocked snapshot should report all real install stages blocked");
assert(blockedSnapshot.gates.executorImplemented === true, "blocked snapshot should expose implemented executor gate");
assert(blockedSnapshot.gates.blockers.some((blocker) => blocker.type === "user-authorization-missing"), "blocked snapshot should keep authorization blocker");
assert(blockedSnapshot.sourcePolicy.domesticFirst === true, "blocked snapshot should preserve domestic-first policy");
assert(blockedSnapshot.sourcePolicy.fallbackAfterFailureOnly === true, "blocked snapshot should preserve fallback-after-failure policy");
assert(blockedSnapshot.guarantees.willDownload === false, "blocked snapshot should guarantee no download");
assert(blockedSnapshot.guarantees.willRunInstaller === false, "blocked snapshot should guarantee no installer execution");
assert(blockedSnapshot.guarantees.willRunNpmInstall === false, "blocked snapshot should guarantee no npm global install");
assert(blockedSnapshot.guarantees.willRepairPath === false, "blocked snapshot should guarantee no PATH repair");
assert(blockedSnapshot.guarantees.willMutateSystem === false, "blocked snapshot should guarantee no system mutation");
assert(blockedSnapshot.resume.resumable === false && blockedSnapshot.resume.state === "blocked-before-start", "blocked snapshot should not be resumable before real install starts");
assert(blockedSnapshot.transaction.planned === true && blockedSnapshot.transaction.willWrite === false, "blocked snapshot should expose non-writing transaction plan");
assert(blockedSnapshot.executorStageAudit?.mode === "real-install-executor-stage-audit", "blocked snapshot should preserve executor stage audit");
assert(blockedSnapshot.executorStageAudit?.willExecute === false, "blocked snapshot executor stage audit must remain non-executing");
assert(blockedSnapshot.summary.executorAuditFailedCheckCount === plan.executorStageAudit.summary.failedCheckCount, "blocked snapshot should summarize executor audit failed checks");
assert(blockedSnapshot.executorStageAudit?.runtimeGuarantees?.willMutateSystem === false, "blocked snapshot executor audit should guarantee no mutation");
assert(blockedSnapshot.executorTranscript?.mode === "real-install-executor-transcript", "blocked snapshot should preserve executor transcript");
assert(blockedSnapshot.summary.executorTranscriptStageCount === plan.executorTranscript.stageCount, "blocked snapshot should summarize executor transcript stages");
assert(blockedSnapshot.executorHandlerMap?.mode === "real-install-executor-handler-map", "blocked snapshot should preserve executor handler map");
assert(blockedSnapshot.executorHandlerMap?.missingHandlerStages?.length === 0, "blocked snapshot handler map should cover every transcript stage");
assert(blockedSnapshot.executorDispatchPlan?.mode === "real-install-executor-dispatch-plan", "blocked snapshot should preserve executor dispatch plan");
assert(blockedSnapshot.executorDispatchPlan?.canDispatch === true && blockedSnapshot.executorDispatchPlan?.willExecute === true, "blocked snapshot executor dispatch plan should describe the gated execution path");
assert(blockedSnapshot.summary.executorDispatchStageCount === plan.executorDispatchPlan.summary.dispatchStageCount, "blocked snapshot should summarize executor dispatch stages");
assert(blockedSnapshot.summary.executorDispatchMissingHandlerStageCount === 0, "blocked snapshot should report no missing executor dispatch handlers");
assert(blockedSnapshot.executorRuntimePlan?.mode === "real-install-executor-runtime-plan", "blocked snapshot should preserve executor runtime skeleton");
assert(blockedSnapshot.executorRuntimePlan?.willExecute === false, "blocked snapshot executor runtime skeleton must remain non-executing");
assert(blockedSnapshot.summary.executorRuntimeStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "blocked snapshot should summarize executor runtime stages");
assert(blockedSnapshot.summary.executorRuntimeBlockedStageCount === plan.executorRuntimePlan.summary.blockedStageCount, "blocked snapshot should summarize blocked runtime stages");
assert(blockedSnapshot.commandExecutionBoundaryPlan?.mode === "real-command-execution-boundary-plan", "blocked snapshot should preserve command execution boundary plan");
assert(blockedSnapshot.summary.commandBoundaryRowCount === plan.commandExecutionBoundaryPlan.summary.rowCount, "blocked snapshot should summarize command boundary rows");
assert(blockedSnapshot.summary.commandBoundaryFailedGateCount === plan.commandExecutionBoundaryPlan.summary.failedGateCount, "blocked snapshot should summarize command boundary failed gates");
assert(blockedSnapshot.commandRunnerPreflightPlan?.mode === "guarded-real-command-runner-preflight-plan", "blocked snapshot should preserve guarded command runner preflight plan");
assert(blockedSnapshot.summary.commandRunnerPreflightRowCount === plan.commandRunnerPreflightPlan.summary.rowCount, "blocked snapshot should summarize guarded command runner preflight rows");
assert(blockedSnapshot.summary.commandRunnerPreflightBlockerCount === plan.commandRunnerPreflightPlan.summary.blockerCount, "blocked snapshot should summarize guarded command runner preflight blockers");
assert(blockedSnapshot.commandLogPreparationPlan?.mode === "guarded-real-command-log-preparation-plan", "blocked snapshot should preserve command log preparation plan");
assert(blockedSnapshot.summary.commandLogPreparationRowCount === plan.commandLogPreparationPlan.summary.rowCount, "blocked snapshot should summarize command log preparation rows");
assert(blockedSnapshot.summary.commandLogPreparationBlockerCount === plan.commandLogPreparationPlan.summary.blockerCount, "blocked snapshot should summarize command log preparation blockers");
assert(blockedSnapshot.commandSpawnGatePlan?.mode === "guarded-real-command-spawn-gate-plan", "blocked snapshot should preserve command spawn gate plan");
assert(blockedSnapshot.summary.commandSpawnGateRowCount === plan.commandSpawnGatePlan.summary.rowCount, "blocked snapshot should summarize command spawn gate rows");
assert(blockedSnapshot.summary.commandSpawnGateBlockerCount === plan.commandSpawnGatePlan.summary.blockerCount, "blocked snapshot should summarize command spawn gate blockers");
assert(blockedSnapshot.items.every((item) => item.status === "blocked-before-start"), "blocked snapshot items should be blocked before start");
assert(blockedSnapshot.items.every((item) => item.attempts.every((attempt) => attempt.willExecute === false)), "blocked snapshot attempts must not execute");
assert(blockedSnapshot.items.every((item) => item.attempts.every((attempt) => attempt.stages.every((stage) => stage.willExecute === false))), "blocked snapshot stages must not execute");
const blockedNodeStage = blockedSnapshot.items
  .find((item) => item.itemId === "node")
  ?.attempts?.[0]
  ?.stages?.find((stage) => stage.name === "install");
assert(blockedNodeStage?.exitCodePolicy?.kind === "msi", "blocked snapshot should preserve MSI exit code policy for node install stage");
const blockedCodexStage = blockedSnapshot.items
  .find((item) => item.itemId === "codex")
  ?.attempts?.[0]
  ?.stages?.find((stage) => stage.name === "npm-install");
assert(blockedCodexStage?.exitCodePolicy?.kind === "npm", "blocked snapshot should preserve npm exit code policy for codex install stage");
assert(
  rebuiltFallbackPlan.items.every((item) => item.attempts[0]?.sourcePriority === "primary" && item.attempts[0]?.source === "domestic"),
  "fallback plan attempts should start with domestic primary",
);
assert(
  rebuiltFallbackPlan.items.some((item) => item.attempts.some((attempt) => attempt.sourcePriority === "fallback" && attempt.source === "global" && attempt.runAfter === "previous-attempt-failed")),
  "fallback plan attempts should run global only after primary failure",
);
assert(
  rebuiltWorkOrder.items.some((item) => item.sourcePriority === "primary" && item.source === "domestic"),
  "real install work order should keep domestic source as primary",
);
assert(
  rebuiltWorkOrder.items.some((item) => item.sourcePriority === "fallback" && item.source === "global"),
  "real install work order should include global fallback items",
);
assert(
  rebuiltWorkOrder.items.every((item) => item.command && Array.isArray(item.stages) && item.verify),
  "real install work order items should carry command, stage, and verify plans",
);
assert(
  rebuiltWorkOrder.items.every((item) => item.cache?.downloadRequest?.willDownload === false),
  "real install work order download requests should remain non-downloading",
);
assert(
  rebuiltWorkOrder.items.every((item) => item.cache?.downloadRequest?.implemented === true),
  "real install work order download requests should expose the implemented download primitive",
);
assert(
  rebuiltWorkOrder.items.every((item) => item.cache?.downloadRequest?.blockers?.includes("download: disabled")),
  "real install work order download requests should remain disabled by default",
);
assert(
  !validation.blockingItems.some((item) => item.id === "claude") &&
    !validation.blockingItems.some((item) => item.id === "codex") &&
    !validation.blockingItems.some((item) => item.id === "node") &&
    !validation.blockingItems.some((item) => item.id === "npm") &&
    !validation.blockingItems.some((item) => item.id === "git") &&
    !validation.blockingItems.some((item) => item.id === "python") &&
    !validation.blockingItems.some((item) => item.id === "webview2"),
  "all P0 items should leave the manifest-data blocking list after install metadata is pinned",
);

const invalidSafetyManifest = {
  ...manifest,
  items: manifest.items.map((item) => (
    item.id === "python"
      ? {
          ...item,
          targetVersion: "3.11.9",
          install: {
            ...item.install,
            domestic: {
              ...item.install.domestic,
              directUrl: "file:///C:/unsafe/python.exe",
              fileName: "../python.exe",
              checksum: { ...item.install.domestic.checksum, value: "not-a-sha256" },
              provenance: {
                referenceUrl: "file:///C:/unsafe/source",
                verifiedAt: "not-a-date",
                verificationMethod: "",
              },
            },
            global: {
              ...item.install.global,
              directUrl: "https://example.com/python.exe",
              fileName: "python.exe",
              checksum: { ...item.install.global.checksum, value: "0".repeat(64) },
              provenance: {
                referenceUrl: "https://example.com/python-release",
                verifiedAt: "2026-06-08",
                verificationMethod: "manual-release-page-check",
              },
            },
          },
        }
      : item
  )),
};
const invalidSafetyValidation = validateManifestForRealInstall(invalidSafetyManifest);
const invalidPython = invalidSafetyValidation.items.find((item) => item.id === "python");
assert(invalidPython.missingBeforeRealInstall.includes("domestic: directUrl"), "readiness should reject non-http direct URLs");
assert(invalidPython.missingBeforeRealInstall.includes("domestic: fileName"), "readiness should reject unsafe installer file names");
assert(invalidPython.missingBeforeRealInstall.includes("domestic: checksum"), "readiness should reject invalid sha256 values");
assert(invalidPython.missingBeforeRealInstall.includes("domestic: provenance.referenceUrl"), "readiness should reject non-http provenance URLs");
assert(invalidPython.missingBeforeRealInstall.includes("domestic: provenance.verifiedAt"), "readiness should reject malformed provenance verification dates");
assert(invalidPython.missingBeforeRealInstall.includes("domestic: provenance.verificationMethod"), "readiness should require provenance verification methods");
const invalidNpmManifest = {
  ...manifest,
  items: manifest.items.map((item) => (
    item.id === "codex"
      ? {
          ...item,
          targetVersion: "1.0.0",
          install: {
            ...item.install,
            domestic: {
              ...item.install.domestic,
              packageVersion: "1.0.0",
              integrity: "not-integrity",
              provenance: {
                referenceUrl: "https://registry.npmmirror.com/@openai/codex",
                verifiedAt: "2026-06-08",
                verificationMethod: "npm-packument-integrity-check",
              },
            },
            global: {
              ...item.install.global,
              packageVersion: "1.0.0",
              integrity: "sha512-fixture==",
              provenance: {
                referenceUrl: "https://registry.npmjs.org/@openai/codex",
                verifiedAt: "2026-06-08",
                verificationMethod: "npm-packument-integrity-check",
              },
            },
          },
        }
      : item
  )),
};
const invalidNpmValidation = validateManifestForRealInstall(invalidNpmManifest);
const invalidCodex = invalidNpmValidation.items.find((item) => item.id === "codex");
assert(invalidCodex.missingBeforeRealInstall.includes("domestic: packageIntegrity"), "readiness should reject malformed npm integrity values");
assert(!invalidCodex.missingBeforeRealInstall.includes("global: packageIntegrity"), "readiness should accept sha512 npm integrity format");

async function verifyOfflineExecutorPrimitives() {
  const runtimeResult = await runRealInstallExecutorDispatchRuntime(plan);
  assert(runtimeResult.mode === "real-install-executor-runtime-result", "runtime runner should expose canonical result mode");
  assert(runtimeResult.ok === false && runtimeResult.reason === "runtime-dispatch-blocked", "runtime runner should fail closed while gates are blocked");
  assert(runtimeResult.willExecute === false, "runtime runner must not execute");
  assert(runtimeResult.runtimeGuarantees.willMutateSystem === false, "runtime runner should guarantee no mutation");

  const lockHandlerProbe = await runRealInstallExecutorHandler(plan.executorRuntimePlan.stages[0], { plan, runtimePlan: plan.executorRuntimePlan, options: {} });
  assert(lockHandlerProbe.mode === "real-install-executor-handler-result", "individual real executor handler should return canonical handler result");
  assert(lockHandlerProbe.reason === "real-run-lock-acquire-blocked", "run lock handler should fail closed before writing lock files");
  assert(lockHandlerProbe.runtimeGuarantees.willMutateSystem === false, "individual handler probe should guarantee no mutation");

  const handlerProbeResult = await runRealInstallExecutorDispatchRuntime(plan, { controlledProbe: true });
  assert(handlerProbeResult.reason === "controlled-handler-probe-completed", "controlled handler probe should complete through registered handlers");
  assert(handlerProbeResult.executedStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "controlled handler probe should visit every runtime stage");
  assert(handlerProbeResult.stages[0].result?.reason === "real-run-lock-acquire-blocked", "controlled handler probe should start with run lock handler");
  assert(handlerProbeResult.stages[1].result?.reason === "fresh-env-check-probe-only", "controlled handler probe should run fresh check second");
  assert(handlerProbeResult.stages.some((stage) => stage.stage === "download" && stage.result?.mode === "real-install-executor-handler-result"), "controlled handler probe should reach download handler");
  assert(handlerProbeResult.stages.some((stage) => stage.stage === "checksum" && stage.result?.reason === "checksum-handler-probe-only"), "controlled handler probe should reach checksum handler");
  assert(handlerProbeResult.stages.some((stage) => stage.stage === "install" && stage.result?.reason === "real-installer-execution-blocked"), "controlled handler probe should keep installer handler blocked");
  assert(handlerProbeResult.stages.some((stage) => stage.stage === "npm-install" && stage.result?.reason === "real-npm-global-install-blocked"), "controlled handler probe should keep npm handler blocked");
  assert(handlerProbeResult.stages.at(-1).stage === "release-lock", "controlled handler probe should end with release lock");
  assert(handlerProbeResult.stages.every((stage) => stage.result?.willExecute === false), "controlled handler probe stages must remain non-executing");
  assert(handlerProbeResult.runtimeGuarantees.willMutateSystem === false, "controlled handler probe should guarantee no mutation");

  const handlerHandoffRuntimeDir = path.join(root, "runtime", "verify-real-install-readiness-handler-handoff");
  const handlerCommandLogRoot = path.join(handlerHandoffRuntimeDir, "command-logs");
  fs.rmSync(handlerHandoffRuntimeDir, { recursive: true, force: true });
  fs.mkdirSync(handlerHandoffRuntimeDir, { recursive: true });
  const guardedPlan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    root,
    runId: "readiness-handler-handoff",
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    skipFlipChecklist: true,
  });
  const guardedHandlerContext = {
    plan: guardedPlan,
    options: {
      guardedRealCommandHandlerEnabled: true,
      realCommandRunnerEnabled: false,
      commandLogPreparationEnabled: true,
      commandLogRoot: handlerCommandLogRoot,
      executorEnabled: true,
      userAuthorized: true,
      authorizationTicketExecutable: false,
      manifestGateAllowed: true,
      runLockHeld: true,
      freshEnvironmentCheckReady: true,
      desktopOneClick: true,
      adminPolicyKnown: true,
      adminUacApproved: true,
      checksumPassed: true,
      previousMutationSucceeded: true,
      postInstallVerifyReady: true,
      pathRepairHandoffReady: true,
      completionCheckReady: true,
    },
    runtimeState: {
      runLockHeld: true,
      runLock: {
        runId: "readiness-handler-handoff",
        lockFile: path.join(handlerHandoffRuntimeDir, "locks", "run.lock"),
      },
      freshEnvironmentCheckReady: true,
      freshEnvironmentCheckAfterRunLock: true,
      freshEnvironmentCheck: {
        mode: "controlled-fresh-environment-check-evidence",
        runId: "readiness-handler-handoff",
        checkedAt: new Date().toISOString(),
        afterRunLock: true,
      },
      checksumPassed: true,
      checksumEvidence: {
        mode: "runtime-checksum-evidence",
        passed: true,
        runId: "readiness-handler-handoff",
        afterRunLock: true,
        afterFreshCheck: true,
        filePath: path.join(handlerHandoffRuntimeDir, "Git-2.54.0-64-bit.exe"),
        checksum: { type: "sha256", value: "0".repeat(64) },
        actual: "0".repeat(64),
      },
      previousMutationEvidence: {
        mode: "runtime-previous-mutation-evidence",
        readyForVerify: true,
        itemId: "codex",
        stage: "npm-install",
        source: "domestic",
        sourcePriority: "primary",
        reason: "controlled-previous-mutation-succeeded",
        afterRunLock: true,
        afterFreshCheck: true,
        blockers: [],
      },
    },
  };
  const guardedInstallCommand = {
    kind: "exe",
    command: path.join(handlerHandoffRuntimeDir, "Git-2.54.0-64-bit.exe"),
    args: ["/VERYSILENT", "/NORESTART"],
    timeoutMs: 900000,
  };
  const guardedNpmCommand = {
    kind: "npm",
    command: "npm",
    args: ["install", "-g", "@openai/codex@0.50.0", "--registry=https://registry.npmmirror.com"],
    package: "@openai/codex",
    packageVersion: "0.50.0",
    packageSpec: "@openai/codex@0.50.0",
    registry: "https://registry.npmmirror.com",
    integrity: "sha512-readiness-fixture==",
    timeoutMs: 600000,
  };
  const guardedStages = [
    {
      sequence: 11,
      stage: "install",
      itemId: "node",
      name: "Node.js",
      source: "domestic",
      sourcePriority: "primary",
      fallbackTriggerOnFailure: true,
      requiresAdmin: false,
      handlerName: "runSilentInstallerHandler",
      handlerContract: "msi-exe-silent-installer",
      command: guardedInstallCommand,
      exitCodePolicy: buildInstallerExitCodePolicy(guardedInstallCommand, { type: "exe" }),
    },
    {
      sequence: 12,
      stage: "npm-install",
      itemId: "codex",
      name: "Codex",
      source: "domestic",
      sourcePriority: "primary",
      fallbackTriggerOnFailure: true,
      requiresAdmin: false,
      handlerName: "runNpmGlobalInstallHandler",
      handlerContract: "npm-global-install",
      command: guardedNpmCommand,
      verify: { commands: ["codex --version"], timeoutMs: 30000 },
      exitCodePolicy: buildInstallerExitCodePolicy(guardedNpmCommand, { type: "npm" }),
    },
    {
      sequence: 13,
      stage: "verify",
      itemId: "codex",
      name: "Codex",
      source: "domestic",
      sourcePriority: "primary",
      fallbackTriggerOnFailure: true,
      requiresAdmin: false,
      handlerName: "runPostInstallVerifyHandler",
      handlerContract: "post-install-verify-gate",
      verify: {
        commands: [{ command: "codex", args: ["--version"], expectedOutputPattern: "\\d+\\.\\d+\\.\\d+" }],
        timeoutMs: 30000,
      },
    },
  ];
  for (const guardedStage of guardedStages) {
    const guardedResult = await runRealInstallExecutorHandler(guardedStage, guardedHandlerContext);
    assert(guardedResult.result?.mode === "guarded-real-command-handler-handoff", "guarded handler handoff should route real path through guarded runner");
    assert(guardedResult.result?.runner?.mode === "guarded-real-command-runner", "guarded handler handoff should call the guarded real runner");
    assert(guardedResult.result?.runner?.reason === "real-command-runner-disabled", "guarded handler handoff should keep the non-destructive local runner switch closed");
    assert(guardedResult.result?.runner?.plan?.logsReady === true, "guarded handler handoff should prepare logs before runner");
    assert(guardedResult.result?.runner?.plan?.executorImplemented === true, "guarded handler handoff should report implemented executor");
    assert(guardedResult.result?.runner?.plan?.spawnGateClearedForRunner === true, "guarded handler handoff should clear final desktop gates before runner");
    if (guardedStage.stage === "verify") {
      assert(guardedResult.result.spawnGate.gates.previousMutationEvidenceReady === true, "guarded verify handoff should consume runtime previous mutation evidence");
    }
    assert(guardedResult.result?.runner?.willSpawn === false, "guarded handler handoff must not spawn in local readiness verification");
    assert(guardedResult.result?.runner?.willMutateSystem === false, "guarded handler handoff must not mutate system");
    assert(!fs.existsSync(guardedResult.result.spawnGate.logs.files.afterSnapshot), "guarded handler handoff must not write after snapshot before command completion");
    assert(!fs.existsSync(guardedResult.result.spawnGate.logs.files.resumeHint), "guarded handler handoff must not write resume hint while blocked before spawn");
  }

  const fixtureDir = path.join(root, "runtime", "verify-real-install-readiness");
  const fixturePath = path.join(fixtureDir, "hash-fixture.txt");
  const fixtureContent = "AI toolbox hash fixture\n";
  const expectedHash = "2c10c44aa0d62623b076496ca08d189aded4a3ff712251eea8e684029481d40d";
  fs.rmSync(fixtureDir, { recursive: true, force: true });
  fs.mkdirSync(fixtureDir, { recursive: true });
  fs.writeFileSync(fixturePath, fixtureContent, "utf8");

  try {
    const actualHash = await calculateFileHash(fixturePath, "sha256");
    assert(actualHash === expectedHash, "sha256 file hashing should be deterministic");
    const okChecksum = await verifyFileChecksum(fixturePath, { type: "sha256", value: expectedHash });
    assert(okChecksum.ok === true && okChecksum.reason === "checksum-ok", "checksum verification should pass with the expected hash");
    const badChecksum = await verifyFileChecksum(fixturePath, { type: "sha256", value: "0".repeat(64) });
    assert(badChecksum.ok === false && badChecksum.reason === "checksum-mismatch", "checksum verification should fail on mismatch");
    const missingChecksum = await verifyFileChecksum(fixturePath, { type: "sha256", value: "" });
    assert(missingChecksum.ok === false && missingChecksum.reason === "missing-checksum", "checksum verification should fail closed when hash is missing");

    const msiCommand = installerCommandForOperation({
      type: "download",
      timeoutMs: 900000,
      installer: { type: "msi", args: ["/qn", "ALLUSERS=1"] },
    }, "Node-x64.msi");
    assert(msiCommand.command === "msiexec.exe", "MSI installer command should use msiexec.exe");
    assert(JSON.stringify(msiCommand.args) === JSON.stringify(["/i", "Node-x64.msi", "/qn", "ALLUSERS=1"]), "MSI installer args should include /i, file path, and silent args");
    assert(msiCommand.exitCodePolicy?.kind === "msi", "MSI installer command should carry MSI exit code policy");
    assert(msiCommand.exitCodePolicy.successCodes.includes(0), "MSI exit code policy should treat 0 as success");
    assert(msiCommand.exitCodePolicy.rebootSuccessCodes.includes(3010), "MSI exit code policy should treat 3010 as success with reboot");
    assert(msiCommand.exitCodePolicy.fallbackFailureCodes.includes(1619), "MSI exit code policy should fallback when package cannot open");

    const exeCommand = installerCommandForOperation({
      type: "download",
      timeoutMs: 900000,
      installer: { type: "exe", args: ["/quiet"] },
    }, "python.exe");
    assert(exeCommand.command === "python.exe", "EXE installer command should execute the downloaded file");
    assert(JSON.stringify(exeCommand.args) === JSON.stringify(["/quiet"]), "EXE installer command should preserve silent args");
    assert(exeCommand.exitCodePolicy?.kind === "exe", "EXE installer command should carry EXE exit code policy");
    assert(exeCommand.exitCodePolicy.successCodes.includes(0), "EXE exit code policy should treat 0 as success");

    const npmCommand = installerCommandForOperation({
      type: "npm",
      command: "npm",
      package: "@openai/codex",
      packageVersion: "1.2.3",
      registry: "https://registry.npmjs.org",
      integrity: "sha512-fixture",
      timeoutMs: 600000,
    });
    assert(npmCommand.command === "npm", "npm install command should use npm");
    assert(npmCommand.args[0] === "install" && npmCommand.args[1] === "-g", "npm install command should use global install args");
    assert(npmCommand.args.includes("@openai/codex@1.2.3"), "npm install command should pin package version");
    assert(npmCommand.args.includes("--registry=https://registry.npmjs.org"), "npm install command should pin registry source");
    assert(npmCommand.packageSpec === "@openai/codex@1.2.3", "npm command plan should expose package spec");
    assert(npmCommand.integrity === "sha512-fixture", "npm command plan should carry package integrity metadata");
    assert(npmCommand.exitCodePolicy?.kind === "npm", "npm command plan should carry npm exit code policy");
    assert(npmCommand.exitCodePolicy.successCodes.includes(0), "npm exit code policy should treat 0 as success");
    const npmStagePlan = buildRealInstallStagePlan({
      type: "npm",
      command: "npm",
      args: npmCommand.args,
      package: "@openai/codex",
      packageVersion: "1.2.3",
      registry: "https://registry.npmjs.org",
      integrity: "sha512-fixture",
      verify: { commands: ["codex --version"] },
    }, npmCommand);
    assert(npmStagePlan.some((stage) => stage.name === "npm-install"), "npm stage plan should include npm-install stage");
    assert(npmStagePlan.every((stage) => stage.willExecute === false), "npm stage plan should never execute in readiness verification");
    assert(npmStagePlan.find((stage) => stage.name === "npm-install")?.exitCodePolicy?.kind === "npm", "npm stage plan should carry npm exit code policy");
    const msiPolicy = buildInstallerExitCodePolicy("msi");
    assert(classifyInstallerExitCode(0, msiPolicy).ok === true, "exit code 0 should be install success");
    const rebootClassification = classifyInstallerExitCode(3010, msiPolicy);
    assert(rebootClassification.ok === true && rebootClassification.requiresReboot === true && rebootClassification.shouldVerify === true, "exit code 3010 should be success requiring reboot and verify");
    const busyClassification = classifyInstallerExitCode(1618, msiPolicy);
    assert(busyClassification.ok === false && busyClassification.retryable === true && busyClassification.shouldTryFallbackSource === false, "exit code 1618 should be retryable without fallback");
    const packageOpenClassification = classifyInstallerExitCode(1619, msiPolicy);
    assert(packageOpenClassification.ok === false && packageOpenClassification.retryable === true && packageOpenClassification.shouldTryFallbackSource === true, "exit code 1619 should trigger fallback source");
    const unknownMsiClassification = classifyInstallerExitCode(9999, msiPolicy);
    assert(unknownMsiClassification.ok === false && unknownMsiClassification.retryable === true && unknownMsiClassification.shouldTryFallbackSource === true, "unknown MSI exit code should fail closed and allow fallback");
    const decisionStage = { name: "install", exitCodePolicy: msiPolicy };
    const primaryAttempt = { source: "domestic", sourcePriority: "primary", hasFallbackSource: true };
    const successDecision = decideRealInstallStageResult({ exitCode: 0 }, decisionStage, primaryAttempt);
    assert(successDecision.action === "continue-to-verify" && successDecision.shouldVerify === true, "exit code 0 decision should continue to post-install verify");
    const rebootDecision = decideRealInstallStageResult({ exitCode: 3010 }, decisionStage, primaryAttempt);
    assert(rebootDecision.action === "continue-to-verify-and-record-reboot" && rebootDecision.shouldRecordReboot === true, "exit code 3010 decision should record reboot and verify");
    const fallbackDecision = decideRealInstallStageResult({ exitCode: 1619 }, decisionStage, primaryAttempt);
    assert(fallbackDecision.action === "try-fallback-source" && fallbackDecision.shouldTryFallbackSource === true, "exit code 1619 decision should switch to fallback source");
    const busyDecision = decideRealInstallStageResult({ exitCode: 1618 }, decisionStage, primaryAttempt);
    assert(busyDecision.action === "retry-current-source-later" && busyDecision.shouldWriteResumeHint === true, "exit code 1618 decision should retry current source later");
    const cancelledDecision = decideRealInstallStageResult({ exitCode: 1602 }, decisionStage, primaryAttempt);
    assert(cancelledDecision.action === "stop-user-cancelled" && cancelledDecision.shouldStopForUserAuthorization === true, "exit code 1602 decision should stop and require authorization");
    const noFallbackDecision = decideRealInstallStageResult({ exitCode: 1619 }, decisionStage, { ...primaryAttempt, hasFallbackSource: false });
    assert(noFallbackDecision.action === "retry-current-source-later", "fallback-classified failure without fallback source should become retry/resume");
    const msiDecisionPlan = buildRealInstallStageDecisionPlan(msiPolicy, { sourcePriority: "primary", hasFallbackSource: true });
    assert(msiDecisionPlan.mode === "real-install-stage-decision-plan", "stage decision plan should expose canonical mode");
    assert(msiDecisionPlan.decisions.some((decision) => decision.action === "continue-to-verify-and-record-reboot"), "stage decision plan should include reboot verify action");
    assert(msiDecisionPlan.decisions.some((decision) => decision.action === "try-fallback-source"), "stage decision plan should include fallback source action");
    assert(msiDecisionPlan.invariants.includes("user cancellation must stop and require new authorization"), "stage decision plan should expose user cancellation invariant");

    assert(safeFileNameForDownload("../bad:name?.msi") === "..-bad-name-.msi", "download file names should be sanitized");
    assert(isPathInside(fixtureDir, path.join(fixtureDir, "installer.msi")) === true, "cache path should allow files inside cache root");
    assert(isPathInside(fixtureDir, path.join(fixtureDir, "..", "escape.msi")) === false, "cache path should reject path traversal");
    const goodDownloadPlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: "https://example.com/downloads/Node%20LTS.msi",
        checksum: { type: "sha256", value: expectedHash },
      },
    }, fixtureDir);
    assert(goodDownloadPlan.ready === true, "download cache plan should be ready when URL, path, and checksum are valid");
    assert(goodDownloadPlan.fileName === "Node LTS.msi", "download cache plan should derive a safe file name from URL");
    assert(goodDownloadPlan.safePath === true, "download cache plan should keep file path inside cache root");
    const httpDownloadPlan = buildHttpDownloadRequestPlan(goodDownloadPlan, { timeoutMs: 12345, maxRedirects: 2, maxAttempts: 1 });
    assert(httpDownloadPlan.implemented === true, "HTTP download primitive should be implemented");
    assert(httpDownloadPlan.willDownload === false, "HTTP download plan should not download");
    assert(httpDownloadPlan.timeoutMs === 12345, "HTTP download plan should keep requested timeout");
    assert(httpDownloadPlan.maxRedirects === 2, "HTTP download plan should keep requested redirect limit");
    assert(httpDownloadPlan.blockers.includes("download: disabled"), "HTTP download plan should stay disabled by default");
    assert(httpDownloadPlan.blockers.includes("download: external network disabled"), "HTTP download plan should block external URLs by default");
    const blockedDownload = await downloadInstallerToCache(goodDownloadPlan, { downloadEnabled: true });
    assert(blockedDownload.ok === false, "HTTP downloader should fail closed for external URLs unless explicitly allowed");
    assert(blockedDownload.willDownload === false, "HTTP downloader must not make external network requests by default");
    assert(blockedDownload.reason === "external network disabled", "HTTP downloader should report external network disabled by default");
    const localServer = await createLocalFixtureServer({
      "/installer-fixture.txt": {
        body: fixtureContent,
        contentType: "text/plain; charset=utf-8",
      },
      "/redirect-installer-fixture.txt": {
        redirect: "/installer-fixture.txt",
      },
      "/redirect-external.txt": {
        redirect: "https://example.com/not-allowed.txt",
      },
    });
    try {
      const localDownloadPlan = buildDownloadCachePlan({
        type: "download",
        download: {
          url: `${localServer.baseUrl}/installer-fixture.txt`,
          fileName: "local-installer-fixture.txt",
          checksum: { type: "sha256", value: expectedHash },
        },
      }, fixtureDir);
      const enabledLocalPlan = buildHttpDownloadRequestPlan(localDownloadPlan, {
        downloadEnabled: true,
        timeoutMs: 12000,
        maxRedirects: 1,
      });
      assert(enabledLocalPlan.canDownload === true && enabledLocalPlan.willDownload === true, "loopback download should be allowed only when explicitly enabled");
      const localDownloaded = await downloadInstallerToCache(localDownloadPlan, {
        downloadEnabled: true,
        timeoutMs: 12000,
        maxRedirects: 1,
      });
      assert(localDownloaded.ok === true, "loopback HTTP download should cache and verify fixture");
      assert(localDownloaded.reason === "downloaded-and-verified", "loopback HTTP download should report verified result");
      assert(localDownloaded.willExecute === false, "loopback HTTP download must not execute installers");
      assert(fs.existsSync(localDownloadPlan.filePath), "loopback HTTP download should write cache file");
      const redirectedDownloadPlan = buildDownloadCachePlan({
        type: "download",
        download: {
          url: `${localServer.baseUrl}/redirect-installer-fixture.txt`,
          fileName: "redirect-installer-fixture.txt",
          checksum: { type: "sha256", value: expectedHash },
        },
      }, fixtureDir);
      const redirectedDownloaded = await downloadInstallerToCache(redirectedDownloadPlan, {
        downloadEnabled: true,
        timeoutMs: 12000,
        maxRedirects: 1,
      });
      assert(redirectedDownloaded.ok === true, "loopback HTTP download should follow allowed redirects");
      assert(redirectedDownloaded.prepared.redirects.length === 1, "redirected loopback download should record redirects");
      const externalRedirectPlan = buildDownloadCachePlan({
        type: "download",
        download: {
          url: `${localServer.baseUrl}/redirect-external.txt`,
          fileName: "redirect-external.txt",
          checksum: { type: "sha256", value: expectedHash },
        },
      }, fixtureDir);
      const externalRedirectDownload = await downloadInstallerToCache(externalRedirectPlan, {
        downloadEnabled: true,
        timeoutMs: 12000,
        maxRedirects: 1,
      });
      assert(externalRedirectDownload.ok === false, "loopback HTTP download should block redirects to external URLs by default");
      assert(externalRedirectDownload.prepared.reason === "redirect-external-network-disabled", "external redirect should report the external-network gate");
      const checksumFailedDownload = await downloadInstallerToCache({
        ...localDownloadPlan,
        filePath: path.join(fixtureDir, "local-installer-fixture-bad.txt"),
        checksum: { type: "sha256", value: "0".repeat(64) },
      }, {
        downloadEnabled: true,
        timeoutMs: 12000,
        maxRedirects: 1,
      });
      assert(checksumFailedDownload.ok === false, "loopback HTTP download should fail closed on checksum mismatch");
      assert(checksumFailedDownload.checksum.reason === "checksum-mismatch", "loopback HTTP download should report checksum mismatch");
      assert(checksumFailedDownload.willExecute === false, "checksum mismatch must not execute installers");
      const pipelineFixtureDir = path.join(fixtureDir, "pipeline-fixture");
      fs.mkdirSync(pipelineFixtureDir, { recursive: true });
      fs.writeFileSync(
        path.join(pipelineFixtureDir, "fake-installer.js"),
        [
          "const fs = require('node:fs');",
          "fs.writeFileSync('pipeline-installed.txt', 'installed\\n', 'utf8');",
          "console.log('pipeline fixture installer running');",
        ].join("\n"),
        "utf8",
      );
      const pipelineCachePlan = buildDownloadCachePlan({
        type: "download",
        download: {
          url: `${localServer.baseUrl}/installer-fixture.txt`,
          fileName: "pipeline-installer-fixture.txt",
          checksum: { type: "sha256", value: expectedHash },
        },
      }, path.join(pipelineFixtureDir, "cache"));
      const pipelinePlan = {
        fixtureRoot: pipelineFixtureDir,
        cachePlan: pipelineCachePlan,
        commandPlan: {
          kind: "node-fixture",
          command: process.execPath,
          args: ["fake-installer.js"],
          timeoutMs: 12000,
        },
        verifyPlan: { markerPath: "pipeline-installed.txt" },
      };
      const blockedPipeline = await runFixtureInstallPipeline(pipelinePlan, {
        fixtureRoot: pipelineFixtureDir,
        fixtureExecutionEnabled: true,
        allowFixtureRuntimeHost: true,
      });
      assert(blockedPipeline.ok === false, "fixture install pipeline should not download by default");
      assert(blockedPipeline.reason === "lock:run-lock: fixture lock disabled", "fixture install pipeline should report disabled run lock by default");
      const fixturePipeline = await runFixtureInstallPipeline(pipelinePlan, {
        fixtureRoot: pipelineFixtureDir,
        downloadEnabled: true,
        fixtureRunLockEnabled: true,
        fixtureExecutionEnabled: true,
        allowFixtureRuntimeHost: true,
        maxRedirects: 1,
      });
      assert(fixturePipeline.ok === true, "fixture install pipeline should complete with local download, checksum, fixture spawn, and marker verify");
      assert(fixturePipeline.reason === "fixture-install-verified", "fixture install pipeline should report verified result");
      assert(JSON.stringify(fixturePipeline.stages.map((stage) => stage.name)) === JSON.stringify(["lock", "download", "checksum", "install", "verify"]), "fixture install pipeline should run lock, download, checksum, install, verify in order");
      assert(fixturePipeline.stages.find((stage) => stage.name === "lock")?.ok === true, "fixture install pipeline should acquire run lock before download");
      assert(fixturePipeline.stages.find((stage) => stage.name === "install")?.willExecute === true, "fixture install pipeline should execute only the fixture install stage");
      assert(fs.existsSync(path.join(pipelineFixtureDir, "pipeline-installed.txt")), "fixture install pipeline should create marker inside fixture root");
      const fallbackFixtureDir = path.join(fixtureDir, "fallback-fixture");
      fs.mkdirSync(fallbackFixtureDir, { recursive: true });
      fs.writeFileSync(
        path.join(fallbackFixtureDir, "fake-installer.js"),
        [
          "const fs = require('node:fs');",
          "fs.writeFileSync('fallback-installed.txt', 'installed\\n', 'utf8');",
          "console.log('fallback fixture installer running');",
        ].join("\n"),
        "utf8",
      );
      const domesticFallbackCachePlan = buildDownloadCachePlan({
        type: "download",
        download: {
          url: `${localServer.baseUrl}/installer-fixture.txt`,
          fileName: "domestic-fallback-fixture.txt",
          checksum: { type: "sha256", value: "0".repeat(64) },
        },
      }, path.join(fallbackFixtureDir, "cache"));
      const globalFallbackCachePlan = buildDownloadCachePlan({
        type: "download",
        download: {
          url: `${localServer.baseUrl}/installer-fixture.txt`,
          fileName: "global-fallback-fixture.txt",
          checksum: { type: "sha256", value: expectedHash },
        },
      }, path.join(fallbackFixtureDir, "cache"));
      const fallbackSequence = await runFixtureSourceAttemptSequence({
        fixtureRoot: fallbackFixtureDir,
        sourceOrder: ["domestic", "global"],
        attempts: [
          {
            source: "domestic",
            sourcePriority: "primary",
            pipelinePlan: {
              cachePlan: domesticFallbackCachePlan,
              commandPlan: {
                kind: "node-fixture",
                command: process.execPath,
                args: ["fake-installer.js"],
                timeoutMs: 12000,
              },
              verifyPlan: { markerPath: "fallback-installed.txt" },
            },
          },
          {
            source: "global",
            sourcePriority: "fallback",
            pipelinePlan: {
              cachePlan: globalFallbackCachePlan,
              commandPlan: {
                kind: "node-fixture",
                command: process.execPath,
                args: ["fake-installer.js"],
                timeoutMs: 12000,
              },
              verifyPlan: { markerPath: "fallback-installed.txt" },
            },
          },
        ],
      }, {
        fixtureRoot: fallbackFixtureDir,
        downloadEnabled: true,
        fixtureRunLockEnabled: true,
        fixtureExecutionEnabled: true,
        allowFixtureRuntimeHost: true,
        maxRedirects: 1,
      });
      assert(fallbackSequence.ok === true, "fixture source sequence should recover through global fallback");
      assert(fallbackSequence.selectedSource === "global", "fixture source sequence should select global after domestic failure");
      assert(fallbackSequence.fallbackUsed === true, "fixture source sequence should report fallback usage");
      assert(JSON.stringify(fallbackSequence.attempts.map((attempt) => attempt.source)) === JSON.stringify(["domestic", "global"]), "fixture source sequence should try domestic before global");
      assert(fallbackSequence.attempts[0].ok === false && fallbackSequence.attempts[0].reason.includes("checksum-mismatch"), "fixture source sequence should record domestic checksum failure");
      assert(fallbackSequence.attempts[1].ok === true, "fixture source sequence should verify global fallback success");
      assert(fs.existsSync(path.join(fallbackFixtureDir, "fallback-installed.txt")), "fixture fallback sequence should create marker inside fixture root");
      const verifyCommandDir = path.join(fixtureDir, "verify-command-fixture");
      fs.mkdirSync(verifyCommandDir, { recursive: true });
      fs.writeFileSync(
        path.join(verifyCommandDir, "fake-tool.js"),
        "console.log('fake-tool version 1.2.3');\n",
        "utf8",
      );
      const verifyCommandPlan = {
        commands: [{
          command: process.execPath,
          args: ["fake-tool.js"],
          expectedOutputIncludes: "version 1.2.3",
        }],
        timeoutMs: 12000,
      };
      const blockedCommandVerifyPlan = buildFixtureCommandVerifyPlan(verifyCommandPlan, {
        fixtureRoot: verifyCommandDir,
        allowFixtureRuntimeHost: true,
      });
      assert(blockedCommandVerifyPlan.canVerify === false, "fixture command verify should be disabled by default");
      assert(blockedCommandVerifyPlan.blockers.includes("verify-command: fixture verification disabled"), "fixture command verify should require explicit enablement");
      const blockedCommandVerify = await runFixtureCommandVerify(verifyCommandPlan, {
        fixtureRoot: verifyCommandDir,
        allowFixtureRuntimeHost: true,
      });
      assert(blockedCommandVerify.ok === false && blockedCommandVerify.willExecute === false, "fixture command verify must not execute by default");
      const commandVerify = await runFixtureCommandVerify(verifyCommandPlan, {
        fixtureRoot: verifyCommandDir,
        fixtureCommandVerifyEnabled: true,
        allowFixtureRuntimeHost: true,
      });
      assert(commandVerify.ok === true, "fixture command verify should run only the fixture command when enabled");
      assert(commandVerify.reason === "fixture-command-verify-ok", "fixture command verify should report success");
      assert(commandVerify.results[0].output.includes("fake-tool version 1.2.3"), "fixture command verify should capture command output");
      const mismatchCommandVerify = await runFixtureCommandVerify({
        ...verifyCommandPlan,
        commands: [{ ...verifyCommandPlan.commands[0], expectedOutputIncludes: "version 9.9.9" }],
      }, {
        fixtureRoot: verifyCommandDir,
        fixtureCommandVerifyEnabled: true,
        allowFixtureRuntimeHost: true,
      });
      assert(mismatchCommandVerify.ok === false && mismatchCommandVerify.reason === "verify-command-output-mismatch", "fixture command verify should fail on output mismatch");
      const outsideCommandVerify = await runFixtureCommandVerify({
        commands: [{ command: process.execPath, args: ["-e", "console.log('outside')"] }],
      }, {
        fixtureRoot: verifyCommandDir,
        fixtureCommandVerifyEnabled: true,
        allowFixtureRuntimeHost: true,
      });
      assert(outsideCommandVerify.ok === false && outsideCommandVerify.reason === "verify-command: command must be inside fixture root", "fixture command verify should reject runtime scripts outside fixture root");
    } finally {
      await localServer.close();
    }
    const cached = await prepareCachedInstallerFromFixture(goodDownloadPlan, fixturePath);
    assert(cached.ok === true, "offline fixture installer should be copied into cache");
    assert(cached.filePath === goodDownloadPlan.filePath, "offline fixture cache should use planned file path");
    assert(fs.existsSync(goodDownloadPlan.filePath), "offline fixture cache file should exist");
    const cachedChecksum = await verifyFileChecksum(goodDownloadPlan.filePath, goodDownloadPlan.checksum);
    assert(cachedChecksum.ok === true, "cached offline fixture checksum should verify");
    const preparedAndVerified = await prepareAndVerifyCachedInstaller(goodDownloadPlan, { fixturePath });
    assert(preparedAndVerified.ok === true, "offline fixture cache prepare+verify should pass");
    assert(preparedAndVerified.mode === "offline-fixture", "offline prepare+verify should not claim network mode");
    assert(preparedAndVerified.willExecute === false, "offline prepare+verify must not execute installers");
    const badPreparedAndVerified = await prepareAndVerifyCachedInstaller({
      ...goodDownloadPlan,
      checksum: { type: "sha256", value: "0".repeat(64) },
    }, { fixturePath });
    assert(badPreparedAndVerified.ok === false, "offline prepare+verify should fail on checksum mismatch");
    assert(badPreparedAndVerified.checksum.reason === "checksum-mismatch", "offline prepare+verify should report checksum mismatch");
    const downloadStagePlan = buildRealInstallStagePlan({
      type: "download",
      download: {
        url: goodDownloadPlan.url,
        checksum: { type: "sha256", value: expectedHash },
      },
      installer: { type: "msi", args: ["/qn"] },
      verify: { commands: ["node --version"] },
    }, installerCommandForOperation({
      type: "download",
      installer: { type: "msi", args: ["/qn"] },
    }, goodDownloadPlan.filePath), goodDownloadPlan);
    assert(
      JSON.stringify(downloadStagePlan.map((stage) => stage.name)) === JSON.stringify(["download", "checksum", "install", "verify"]),
      "download stage plan should cover download, checksum, install, and verify",
    );
    assert(downloadStagePlan.every((stage) => stage.willExecute === false), "download stage plan should remain non-executing");
    const badDownloadPlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: "file:///C:/Windows/not-allowed.exe",
        fileName: "../escape.exe",
        checksum: { type: "sha256", value: "" },
      },
    }, fixtureDir);
    assert(badDownloadPlan.ready === false, "download cache plan should fail closed for unsafe downloads");
    assert(badDownloadPlan.issues.some((issue) => issue.includes("http or https")), "download cache plan should require http/https");
    assert(badDownloadPlan.issues.some((issue) => issue.includes("checksum")), "download cache plan should require checksum");

    const spawnFixtureDir = path.join(fixtureDir, "spawn-fixture");
    const markerPath = path.join(spawnFixtureDir, "fixture-installed.txt");
    const fixtureScriptPath = path.join(spawnFixtureDir, "fake-installer.js");
    fs.mkdirSync(spawnFixtureDir, { recursive: true });
    fs.writeFileSync(
      fixtureScriptPath,
      [
        "const fs = require('node:fs');",
        "fs.writeFileSync('fixture-installed.txt', 'installed\\n', 'utf8');",
        "console.log('fixture installer running');",
      ].join("\n"),
      "utf8",
    );
    const fixtureCommandPlan = {
      kind: "node-fixture",
      command: process.execPath,
      args: ["fake-installer.js"],
      timeoutMs: 12000,
    };
    const blockedSpawnPlan = buildInstallerSpawnExecutionPlan(fixtureCommandPlan, { fixtureRoot: spawnFixtureDir });
    assert(blockedSpawnPlan.willExecute === false, "fixture spawn should be disabled by default");
    assert(blockedSpawnPlan.blockers.includes("spawn: fixture execution disabled"), "fixture spawn should require explicit enablement");
    const blockedSpawn = await runInstallerSpawnFixture(fixtureCommandPlan, { fixtureRoot: spawnFixtureDir });
    assert(blockedSpawn.ok === false && blockedSpawn.willExecute === false, "fixture spawn should not run without explicit enablement");
    const enabledSpawnPlan = buildInstallerSpawnExecutionPlan(fixtureCommandPlan, {
      fixtureRoot: spawnFixtureDir,
      fixtureExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
    });
    assert(enabledSpawnPlan.canSpawn === true && enabledSpawnPlan.willExecute === true, "fixture spawn should be allowed only inside fixture root with explicit enablement");
    const fixtureSpawn = await runInstallerSpawnFixture(fixtureCommandPlan, {
      fixtureRoot: spawnFixtureDir,
      fixtureExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
    });
    assert(fixtureSpawn.ok === true, "enabled fixture spawn should complete successfully");
    assert(fixtureSpawn.reason === "spawn-ok", "enabled fixture spawn should report spawn-ok");
    assert(fs.existsSync(markerPath), "enabled fixture spawn should create only the fixture marker file");
    const outsideSpawnPlan = buildInstallerSpawnExecutionPlan({
      ...fixtureCommandPlan,
      command: process.execPath,
    }, {
      fixtureRoot: spawnFixtureDir,
      fixtureExecutionEnabled: true,
    });
    assert(outsideSpawnPlan.willExecute === false, "fixture spawn should reject commands outside fixture root");
    assert(outsideSpawnPlan.blockers.includes("spawn: command must be inside fixture root"), "outside command should be blocked by fixture root boundary");

    const npmFixtureDir = path.join(fixtureDir, "npm-fixture");
    const npmMarkerPath = path.join(npmFixtureDir, "codex-installed.txt");
    fs.mkdirSync(npmFixtureDir, { recursive: true });
    fs.writeFileSync(
      path.join(npmFixtureDir, "fake-npm-install.js"),
      [
        "const fs = require('node:fs');",
        "const pkg = process.argv[2] || '';",
        "if (!pkg.includes('@openai/codex@0.50.0')) process.exit(3);",
        "fs.writeFileSync('codex-installed.txt', pkg + '\\n', 'utf8');",
        "console.log('fixture npm installed ' + pkg);",
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(npmFixtureDir, "fake-codex.js"),
      "console.log('codex version 0.50.0');\n",
      "utf8",
    );
    const npmFixturePlan = {
      package: "@openai/codex",
      packageVersion: "0.50.0",
      registry: "https://registry.npmmirror.com",
      integrity: "sha512-fixture-integrity",
      commandPlan: {
        kind: "node-fixture",
        command: process.execPath,
        args: ["fake-npm-install.js", "@openai/codex@0.50.0"],
        timeoutMs: 12000,
      },
      verifyPlan: {
        commands: [{
          command: process.execPath,
          args: ["fake-codex.js"],
          expectedOutputIncludes: "0.50.0",
        }],
        timeoutMs: 12000,
      },
    };
    const blockedNpmPlan = buildFixtureNpmInstallPlan(npmFixturePlan, {
      fixtureRoot: npmFixtureDir,
      allowFixtureRuntimeHost: true,
    });
    assert(blockedNpmPlan.canRun === false, "fixture npm install should be disabled by default");
    assert(blockedNpmPlan.blockers.includes("npm: fixture execution disabled"), "fixture npm install should require execution enablement");
    assert(blockedNpmPlan.blockers.includes("npm-verify: verify-command: fixture verification disabled"), "fixture npm install should require verify enablement");
    const blockedNpmPipeline = await runFixtureNpmInstallPipeline(npmFixturePlan, {
      fixtureRoot: npmFixtureDir,
      allowFixtureRuntimeHost: true,
    });
    assert(blockedNpmPipeline.ok === false && blockedNpmPipeline.willExecute === false, "fixture npm pipeline must not execute by default");
    assert(blockedNpmPipeline.stages.length === 1 && blockedNpmPipeline.stages[0].name === "package-metadata", "blocked fixture npm pipeline should stop before npm install");
    assert(!fs.existsSync(npmMarkerPath), "blocked fixture npm pipeline must not create marker");
    const missingPackageVersionNpm = await runFixtureNpmInstallPipeline({
      ...npmFixturePlan,
      packageVersion: "",
    }, {
      fixtureRoot: npmFixtureDir,
      fixtureNpmExecutionEnabled: true,
      fixtureNpmVerifyEnabled: true,
      allowFixtureRuntimeHost: true,
    });
    assert(missingPackageVersionNpm.ok === false && missingPackageVersionNpm.reason === "package-metadata-missing", "fixture npm pipeline should reject missing package version before execution");
    const outsideNpmPlan = buildFixtureNpmInstallPlan({
      ...npmFixturePlan,
      commandPlan: {
        ...npmFixturePlan.commandPlan,
        args: [path.join(fixtureDir, "outside-npm-install.js")],
      },
    }, {
      fixtureRoot: npmFixtureDir,
      fixtureNpmExecutionEnabled: true,
      fixtureNpmVerifyEnabled: true,
      allowFixtureRuntimeHost: true,
    });
    assert(outsideNpmPlan.canRun === false, "fixture npm install should reject scripts outside fixture root");
    assert(outsideNpmPlan.blockers.includes("npm-install: spawn: command must be inside fixture root"), "outside fixture npm script should be blocked by fixture root boundary");
    const npmPipeline = await runFixtureNpmInstallPipeline(npmFixturePlan, {
      fixtureRoot: npmFixtureDir,
      fixtureNpmExecutionEnabled: true,
      fixtureNpmVerifyEnabled: true,
      allowFixtureRuntimeHost: true,
    });
    assert(npmPipeline.ok === true, "enabled fixture npm pipeline should complete successfully");
    assert(npmPipeline.reason === "fixture-npm-install-verified", "enabled fixture npm pipeline should verify the installed command");
    assert(
      JSON.stringify(npmPipeline.stages.map((stage) => stage.name)) === JSON.stringify(["package-metadata", "npm-install", "verify"]),
      "fixture npm pipeline should preserve package metadata, npm install, verify order",
    );
    assert(npmPipeline.stages[1].willExecute === true && npmPipeline.stages[2].willExecute === true, "fixture npm pipeline should execute only the enabled fixture install and verify commands");
    assert(fs.existsSync(npmMarkerPath), "enabled fixture npm pipeline should create marker inside fixture root");

    const pathRepairDir = path.join(fixtureDir, "path-repair-fixture");
    const pathRepairBinDir = path.join(pathRepairDir, "bin");
    const pathRepairSnapshot = path.join(pathRepairDir, "path-snapshot.json");
    fs.mkdirSync(pathRepairBinDir, { recursive: true });
    fs.writeFileSync(
      path.join(pathRepairBinDir, "codex.cmd"),
      "@echo off\r\necho codex fixture\r\n",
      "utf8",
    );
    const pathRepairFixturePlan = {
      existingPathEntries: [path.join(pathRepairDir, "empty-bin")],
      requiredEntries: ["bin"],
      commandChecks: [{ command: "codex" }],
      snapshotFile: "path-snapshot.json",
    };
    const blockedPathRepairPlan = buildFixturePathRepairPlan(pathRepairFixturePlan, { fixtureRoot: pathRepairDir });
    assert(blockedPathRepairPlan.canRepair === false, "fixture PATH repair should be disabled by default");
    assert(blockedPathRepairPlan.blockers.includes("path-repair: fixture repair disabled"), "fixture PATH repair should require explicit enablement");
    const blockedPathRepair = await runFixturePathRepairPipeline(pathRepairFixturePlan, { fixtureRoot: pathRepairDir });
    assert(blockedPathRepair.ok === false && blockedPathRepair.willExecute === false, "fixture PATH repair must not write by default");
    assert(!fs.existsSync(pathRepairSnapshot), "blocked fixture PATH repair must not create snapshot");
    const outsidePathRepairPlan = buildFixturePathRepairPlan({
      ...pathRepairFixturePlan,
      requiredEntries: [path.join(fixtureDir, "outside-path")],
    }, {
      fixtureRoot: pathRepairDir,
      fixturePathRepairEnabled: true,
    });
    assert(outsidePathRepairPlan.canRepair === false, "fixture PATH repair should reject entries outside fixture root");
    assert(outsidePathRepairPlan.blockers.includes("path-repair: required entry must be inside fixture root"), "outside PATH entry should be blocked by fixture root boundary");
    const pathRepair = await runFixturePathRepairPipeline(pathRepairFixturePlan, {
      fixtureRoot: pathRepairDir,
      fixturePathRepairEnabled: true,
    });
    assert(pathRepair.ok === true, "enabled fixture PATH repair should complete successfully");
    assert(pathRepair.reason === "fixture-path-repair-verified", "enabled fixture PATH repair should verify command resolution");
    assert(
      JSON.stringify(pathRepair.stages.map((stage) => stage.name)) === JSON.stringify(["snapshot", "repair", "verify-command-resolution"]),
      "fixture PATH repair should preserve snapshot, repair, verify order",
    );
    assert(pathRepair.stages[1].willExecute === true, "fixture PATH repair should write only the fixture snapshot file");
    assert(fs.existsSync(pathRepairSnapshot), "enabled fixture PATH repair should write snapshot inside fixture root");

    const transactionFixtureDir = path.join(fixtureDir, "transaction-log-fixture");
    fs.mkdirSync(transactionFixtureDir, { recursive: true });
    const transactionFixturePlan = {
      itemId: "node",
      stageName: "install",
      transactionDir: "node-success",
      stdoutText: "node installed\n",
    };
    const blockedTransactionPlan = buildFixtureTransactionLogPlan(transactionFixturePlan, { fixtureRoot: transactionFixtureDir });
    assert(blockedTransactionPlan.canWrite === false, "fixture transaction logging should be disabled by default");
    assert(blockedTransactionPlan.blockers.includes("transaction-log: fixture logging disabled"), "fixture transaction logging should require explicit enablement");
    const blockedTransaction = await runFixtureTransactionLogPipeline(transactionFixturePlan, { fixtureRoot: transactionFixtureDir });
    assert(blockedTransaction.ok === false && blockedTransaction.willExecute === false, "fixture transaction logging must not write by default");
    assert(!fs.existsSync(path.join(transactionFixtureDir, "node-success", "before-snapshot.json")), "blocked fixture transaction logging must not create snapshots");
    const outsideTransactionPlan = buildFixtureTransactionLogPlan({
      ...transactionFixturePlan,
      transactionDir: path.join(fixtureDir, "outside-transaction"),
    }, {
      fixtureRoot: transactionFixtureDir,
      fixtureTransactionLoggingEnabled: true,
    });
    assert(outsideTransactionPlan.canWrite === false, "fixture transaction logging should reject dirs outside fixture root");
    assert(outsideTransactionPlan.blockers.includes("transaction-log: transaction dir must be inside fixture root"), "outside transaction dir should be blocked by fixture root boundary");
    const transactionSuccess = await runFixtureTransactionLogPipeline(transactionFixturePlan, {
      fixtureRoot: transactionFixtureDir,
      fixtureTransactionLoggingEnabled: true,
    });
    assert(transactionSuccess.ok === true, "enabled fixture transaction logging should complete success path");
    assert(transactionSuccess.reason === "fixture-transaction-logged", "enabled fixture transaction logging should report success");
    assert(
      JSON.stringify(transactionSuccess.stages.map((stage) => stage.name)) === JSON.stringify(["before-snapshot", "stage-log", "after-snapshot"]),
      "fixture transaction success should preserve before snapshot, stage log, after snapshot order",
    );
    assert(fs.existsSync(path.join(transactionFixtureDir, "node-success", "before-snapshot.json")), "fixture transaction success should write before snapshot");
    assert(fs.existsSync(path.join(transactionFixtureDir, "node-success", "after-snapshot.json")), "fixture transaction success should write after snapshot");
    assert(fs.existsSync(path.join(transactionFixtureDir, "node-success", "events.jsonl")), "fixture transaction success should write event log");
    const transactionFailure = await runFixtureTransactionLogPipeline({
      itemId: "codex",
      stageName: "npm-install",
      transactionDir: "codex-failure",
      simulateFailure: true,
      retryable: true,
    }, {
      fixtureRoot: transactionFixtureDir,
      fixtureTransactionLoggingEnabled: true,
    });
    assert(transactionFailure.ok === false, "fixture transaction failure should report failed stage");
    assert(transactionFailure.reason === "fixture-stage-failed", "fixture transaction failure should expose failed stage reason");
    assert(
      JSON.stringify(transactionFailure.stages.map((stage) => stage.name)) === JSON.stringify(["before-snapshot", "stage-log", "resume-hint"]),
      "fixture transaction failure should preserve before snapshot, stage log, resume hint order",
    );
    assert(fs.existsSync(path.join(transactionFixtureDir, "codex-failure", "resume-hint.json")), "retryable fixture transaction failure should write resume hint");
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
}

verifyOfflineExecutorPrimitives()
  .then(() => {
    console.log("PASS real install readiness gate verified");
    console.log(`INFO real install blocked items: ${validation.blockingItems.map((item) => item.id).join(", ")}`);
  })
  .catch((error) => {
    console.error(`FAIL ${error.message}`);
    process.exitCode = 1;
  });
