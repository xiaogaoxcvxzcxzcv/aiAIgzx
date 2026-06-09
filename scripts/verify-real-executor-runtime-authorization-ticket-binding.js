const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");

const {
  buildInstallerExitCodePolicy,
  buildRealInstallExecutionPlan,
  runRealInstallExecutorDispatchRuntime,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-real-executor-runtime-authorization-ticket-binding");
const commandLogRoot = path.join(runtimeDir, "command-logs");
const lockRoot = path.join(runtimeDir, "locks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

function installStage(patch = {}) {
  const command = {
    kind: "exe",
    command: path.join(runtimeDir, "Node-x64.exe"),
    args: ["/quiet", "/norestart"],
    timeoutMs: 900000,
  };
  return {
    sequence: patch.sequence || 5,
    stage: "install",
    transcriptStageId: patch.transcriptStageId || "authorization-ticket-binding:install",
    itemId: patch.itemId || "node",
    name: patch.name || "Node.js",
    source: patch.source || "domestic",
    sourcePriority: patch.sourcePriority || "primary",
    fallbackTriggerOnFailure: true,
    requiresAdmin: false,
    handlerName: "runSilentInstallerHandler",
    handlerContract: "msi-exe-silent-installer",
    command,
    exitCodePolicy: buildInstallerExitCodePolicy(command, { type: "exe" }),
  };
}

function basePlanOptions(patch = {}) {
  return {
    root,
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    runId: "authorization-ticket-binding",
    freshEnvironmentCheckReady: true,
    skipFlipChecklist: true,
    ...patch,
  };
}

function baseHandoffOptions(patch = {}) {
  return {
    guardedRealCommandHandlerEnabled: true,
    realCommandRunnerEnabled: false,
    commandLogPreparationEnabled: true,
    commandLogRoot,
    executorEnabled: true,
    userAuthorized: true,
    authorizationTicketExecutable: true,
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
    ...patch,
  };
}

function runtimeState(patch = {}) {
  return {
    runLockHeld: true,
    runLock: {
      runId: "authorization-ticket-binding",
      lockFile: path.join(lockRoot, "authorization-ticket-binding", "run.lock"),
    },
    freshEnvironmentCheckReady: true,
    freshEnvironmentCheckAfterRunLock: true,
    freshEnvironmentCheck: {
      mode: "controlled-fresh-environment-check-evidence",
      runId: "authorization-ticket-binding",
      checkedAt: new Date().toISOString(),
      afterRunLock: true,
    },
    checksumPassed: true,
    checksumEvidence: {
      mode: "runtime-checksum-evidence",
      passed: true,
      runId: "authorization-ticket-binding",
      afterRunLock: true,
      afterFreshCheck: true,
      filePath: path.join(runtimeDir, "Node-x64.exe"),
      checksum: { type: "sha256", value: "0".repeat(64) },
      actual: "0".repeat(64),
    },
    previousMutationSucceeded: true,
    ...patch,
  };
}

function blockerList(handlerResult) {
  return handlerResult.result?.spawnGate?.blockers || handlerResult.blockers || [];
}

function gate(handlerResult) {
  return handlerResult.result?.spawnGate || {};
}

function assertAuthorizationEvidenceBlocked(handlerResult, label, expectedEvidenceBlocker = "") {
  const blockers = blockerList(handlerResult);
  assert(blockers.includes("authorization-ticket-evidence-missing"), `${label} should require runtime authorization ticket evidence`);
  assert(gate(handlerResult).gates?.authorizationTicketEvidenceReady === false, `${label} should expose failed authorization evidence gate`);
  assert(gate(handlerResult).gates?.authorizationTicketExecutable === false, `${label} should not trust payload-only executable ticket`);
  assert(gate(handlerResult).readyExceptExecutor === false, `${label} should not be ready except executor`);
  assert(handlerResult.result?.runner?.plan?.spawnGateClearedExceptExecutor === false, `${label} runner should see uncleared spawn gate`);
  assert(handlerResult.result?.runner?.plan?.blockers.includes("real-command-runner-spawn-gate-not-cleared"), `${label} runner should block uncleared spawn gate`);
  assert(handlerResult.runtimeGuarantees.willRunInstaller === false, `${label} must not run installer`);
  assert(handlerResult.runtimeGuarantees.willMutateSystem === false, `${label} must not mutate system`);
  if (expectedEvidenceBlocker) {
    assert(gate(handlerResult).authorizationTicketEvidence?.blockers?.includes(expectedEvidenceBlocker), `${label} evidence should include ${expectedEvidenceBlocker}`);
  }
}

function assertAuthorizationEvidenceClears(handlerResult, label) {
  const blockers = blockerList(handlerResult);
  assert(!blockers.includes("authorization-ticket-evidence-missing"), `${label} should satisfy runtime authorization ticket evidence`);
  assert(gate(handlerResult).gates?.authorizationTicketEvidenceReady === true, `${label} should expose ready authorization evidence gate`);
  assert(gate(handlerResult).gates?.authorizationTicketExecutable === true, `${label} should satisfy executable-ticket gate from runtime evidence`);
  assert(gate(handlerResult).authorizationTicketEvidence?.mode === "runtime-authorization-ticket-evidence", `${label} should attach runtime authorization evidence`);
  assert(gate(handlerResult).authorizationTicketEvidence?.readyExceptExecutor === true, `${label} evidence should be ready except executor`);
  assert(gate(handlerResult).authorizationTicketEvidence?.runId === "authorization-ticket-binding", `${label} should preserve ticket runId`);
  assert(gate(handlerResult).authorizationTicketEvidence?.origin === "desktop-env-one-click", `${label} should preserve desktop one-click origin`);
  assert(gate(handlerResult).authorizationTicketEvidence?.targetCovered === true, `${label} should cover the stage target`);
  assert(gate(handlerResult).authorizationTicketEvidence?.sourceOrderMatches === true, `${label} should preserve domestic/global source order`);
  assert(blockers.length === 0, `${label} should clear spawn-gate blockers`);
  assert(handlerResult.result?.runner?.reason === "real-command-runner-disabled", `${label} should keep this binding verifier non-spawning`);
  assert(handlerResult.runtimeGuarantees.willRunInstaller === false, `${label} must not run installer`);
  assert(handlerResult.runtimeGuarantees.willMutateSystem === false, `${label} must not mutate system`);
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], basePlanOptions());
  assert(plan.authorizationTicket?.issued === true, "plan should issue a desktop preview ticket for this verifier");
  assert(plan.authorizationTicket?.desktopOneClick === true, "plan ticket should bind desktop one-click origin");
  assert(plan.authorizationTicket?.runId === "authorization-ticket-binding", "plan ticket should bind runId");
  assert(plan.authorizationTicket?.freshEnvironmentCheckReady === true, "plan ticket should bind fresh check readiness");

  const payloadOnly = await runRealInstallExecutorHandler(installStage(), {
    plan: {
      ...plan,
      authorizationTicket: null,
    },
    options: baseHandoffOptions({
      authorizationTicketExecutable: true,
    }),
    runtimeState: runtimeState(),
  });
  assertAuthorizationEvidenceBlocked(payloadOnly, "payload-only authorization", "authorization-ticket-missing");

  const valid = await runRealInstallExecutorHandler(installStage(), {
    plan,
    options: baseHandoffOptions({
      authorizationTicketExecutable: false,
      runLockHeld: false,
      freshEnvironmentCheckReady: false,
    }),
    runtimeState: runtimeState(),
  });
  assertAuthorizationEvidenceClears(valid, "valid runtime authorization");

  const wrongRunPlan = buildRealInstallExecutionPlan(manifest, [], ["codex"], basePlanOptions({
    runId: "different-ticket-run",
  }));
  const wrongRun = await runRealInstallExecutorHandler(installStage(), {
    plan: wrongRunPlan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState(),
  });
  assertAuthorizationEvidenceBlocked(wrongRun, "wrong runId authorization", "authorization-run-id-mismatch");

  const wrongTargetPlan = buildRealInstallExecutionPlan(manifest, [], ["claude"], basePlanOptions());
  const wrongTarget = await runRealInstallExecutorHandler(installStage({ itemId: "codex", name: "Codex" }), {
    plan: wrongTargetPlan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState(),
  });
  assertAuthorizationEvidenceBlocked(wrongTarget, "wrong target authorization", "authorization-ticket-target-mismatch");

  const nonDesktopPlan = buildRealInstallExecutionPlan(manifest, [], ["codex"], basePlanOptions({
    desktopOneClick: false,
    origin: "api-script",
  }));
  const nonDesktop = await runRealInstallExecutorHandler(installStage(), {
    plan: nonDesktopPlan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState(),
  });
  assertAuthorizationEvidenceBlocked(nonDesktop, "non-desktop authorization", "desktop-one-click-origin-missing");

  const staleFresh = await runRealInstallExecutorHandler(installStage(), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState({
      freshEnvironmentCheckAfterRunLock: false,
    }),
  });
  assertAuthorizationEvidenceBlocked(staleFresh, "stale fresh-check authorization", "fresh-environment-check-missing");

  const dispatch = await runRealInstallExecutorDispatchRuntime({
    ...plan,
    runId: "authorization-ticket-binding",
  }, {
    controlledProbe: true,
    controlledRealRunLockEnabled: true,
    controlledFreshEnvironmentCheckEvidence: true,
    freshEnvironmentCheckEvidence: {
      summary: { ready: false, blockingIds: ["node", "npm", "codex"] },
      results: [
        { id: "node", state: "missing" },
        { id: "npm", state: "missing" },
        { id: "codex", state: "missing" },
      ],
    },
    realRunLockRoot: lockRoot,
    transactionLockFile: path.join(lockRoot, "authorization-ticket-binding", "run.lock"),
    commandLogPreparationEnabled: true,
    commandLogRoot,
    executorEnabled: true,
    userAuthorized: true,
    authorizationTicketExecutable: false,
    manifestGateAllowed: true,
    desktopOneClick: true,
    adminPolicyKnown: true,
    adminUacApproved: true,
    checksumPassed: true,
    previousMutationSucceeded: true,
    postInstallVerifyReady: true,
    pathRepairHandoffReady: true,
    completionCheckReady: true,
    realCommandRunnerEnabled: false,
    guardedRealCommandHandlerEnabled: true,
  });
  assert(dispatch.reason === "controlled-handler-probe-completed", "runtime controlled probe should complete");
  const firstCommandStage = dispatch.stages.find((stage) => ["install", "npm-install", "verify"].includes(stage.stage));
  assert(firstCommandStage, "runtime probe should include a command-bound stage");
  assert(firstCommandStage.runtimeStateBefore?.runLockHeld === true, "command-bound stage should run after lock is held");
  assert(firstCommandStage.runtimeStateBefore?.freshEnvironmentCheckAfterRunLock === true, "command-bound stage should run after fresh check evidence");
  assert(firstCommandStage.result?.result?.spawnGate?.gates?.authorizationTicketEvidenceReady === true, "command-bound spawn gate should receive runtime authorization evidence");
  assert(firstCommandStage.result.result.spawnGate.authorizationTicketEvidence?.ready === true, "command-bound evidence should be ready");
  assert(!firstCommandStage.result.result.spawnGate.blockers.includes("authorization-ticket-evidence-missing"), "runtime authorization evidence should clear evidence blocker");
  assert(firstCommandStage.result.result.runner?.reason === "real-command-runner-disabled", "binding verifier should keep the real runner disabled");
  assert(dispatch.runtimeState.authorizationTicketReadyExceptExecutor === true, "runtime final state should preserve authorization evidence");
  assert(dispatch.runtimeState.authorizationTicketRunId === "authorization-ticket-binding", "runtime final state should expose authorization runId");
  assert(dispatch.runtimeGuarantees.willRunInstaller === false, "runtime probe must not run installer");
  assert(dispatch.runtimeGuarantees.willRunNpmInstall === false, "runtime probe must not run npm");
  assert(dispatch.runtimeGuarantees.willRepairPath === false, "runtime probe must not repair PATH");
  assert(dispatch.runtimeGuarantees.willMutateSystem === false, "runtime probe must not mutate system");

  for (const marker of ["installer.marker", "npm.marker", "claude.marker", "codex.marker", "path-repair.marker"]) {
    assert(await fileExists(path.join(runtimeDir, marker)) === false, `authorization ticket binding must not create ${marker}`);
  }

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS real executor runtime authorization ticket binding verified");
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
