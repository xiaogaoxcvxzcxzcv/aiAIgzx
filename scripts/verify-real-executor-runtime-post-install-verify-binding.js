const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");

const {
  buildRealInstallExecutionPlan,
  runRealInstallExecutorDispatchRuntime,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-real-executor-runtime-post-install-verify-binding");
const commandLogRoot = path.join(runtimeDir, "command-logs");
const lockRoot = path.join(runtimeDir, "locks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

function verifyStage(patch = {}) {
  return {
    sequence: patch.sequence || 7,
    stage: "verify",
    transcriptStageId: patch.transcriptStageId || "post-install-verify-binding:verify",
    itemId: patch.itemId || "codex",
    name: patch.name || "Codex",
    source: patch.source || "domestic",
    sourcePriority: patch.sourcePriority || "primary",
    fallbackTriggerOnFailure: true,
    requiresAdmin: false,
    handlerName: "runPostInstallVerifyHandler",
    handlerContract: "post-install-verify-gate",
    verify: {
      commands: [{
        command: "codex",
        args: ["--version"],
        expectedOutputPattern: "\\d+\\.\\d+\\.\\d+",
      }],
      timeoutMs: 30000,
    },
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
    runId: "post-install-verify-binding",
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
    ...patch,
  };
}

function runtimeState(patch = {}) {
  return {
    runLockHeld: true,
    runLock: {
      runId: "post-install-verify-binding",
      lockFile: path.join(lockRoot, "post-install-verify-binding", "run.lock"),
    },
    freshEnvironmentCheckReady: true,
    freshEnvironmentCheckAfterRunLock: true,
    freshEnvironmentCheck: {
      mode: "controlled-fresh-environment-check-evidence",
      runId: "post-install-verify-binding",
      checkedAt: new Date().toISOString(),
      afterRunLock: true,
    },
    previousMutationSucceeded: false,
    ...patch,
  };
}

function mutationEvidence(patch = {}) {
  return {
    mode: "runtime-previous-mutation-evidence",
    readyForVerify: true,
    itemId: "codex",
    stage: "npm-install",
    source: "domestic",
    sourcePriority: "primary",
    reason: "controlled-previous-mutation-succeeded",
    resultMode: "controlled-previous-mutation-evidence",
    afterRunLock: true,
    afterFreshCheck: true,
    verified: false,
    fixtureOnly: false,
    controlledOnly: true,
    blockers: [],
    ...patch,
  };
}

function blockerList(handlerResult) {
  return handlerResult.result?.spawnGate?.blockers || handlerResult.blockers || [];
}

function gate(handlerResult) {
  return handlerResult.result?.spawnGate || {};
}

function assertVerifyBlocked(handlerResult, label) {
  const blockers = blockerList(handlerResult);
  assert(blockers.includes("previous-mutation-evidence-missing"), `${label} should require runtime previous mutation evidence`);
  assert(blockers.includes("previous-mutation-success-required"), `${label} should keep previous mutation success gate`);
  assert(gate(handlerResult).gates?.previousMutationEvidenceReady === false, `${label} should expose failed mutation evidence gate`);
  assert(gate(handlerResult).readyExceptExecutor === false, `${label} should not be ready except executor`);
  assert(handlerResult.runtimeGuarantees.willMutateSystem === false, `${label} must not mutate system`);
}

function assertVerifyClears(handlerResult, label) {
  const blockers = blockerList(handlerResult);
  assert(!blockers.includes("previous-mutation-evidence-missing"), `${label} should satisfy runtime previous mutation evidence`);
  assert(!blockers.includes("previous-mutation-success-required"), `${label} should clear previous mutation success gate`);
  assert(gate(handlerResult).gates?.previousMutationEvidenceReady === true, `${label} should expose ready mutation evidence gate`);
  assert(gate(handlerResult).previousMutationEvidence?.mode === "runtime-previous-mutation-evidence", `${label} should attach mutation evidence`);
  assert(gate(handlerResult).previousMutationEvidence?.itemId === "codex", `${label} should preserve mutation item id`);
  assert(blockers.length === 0, `${label} should clear spawn gate blockers before the local runner switch`);
  assert(handlerResult.result?.runner?.reason === "real-command-runner-disabled", `${label} should stop at the local non-spawning runner switch`);
  assert(handlerResult.runtimeGuarantees.willMutateSystem === false, `${label} must not mutate system`);
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], basePlanOptions());

  const payloadOnly = await runRealInstallExecutorHandler(verifyStage(), {
    plan,
    options: baseHandoffOptions({
      previousMutationSucceeded: true,
    }),
    runtimeState: runtimeState(),
  });
  assertVerifyBlocked(payloadOnly, "payload-only previous mutation");

  const valid = await runRealInstallExecutorHandler(verifyStage(), {
    plan,
    options: baseHandoffOptions({
      previousMutationSucceeded: false,
    }),
    runtimeState: runtimeState({
      previousMutationEvidence: mutationEvidence(),
    }),
  });
  assertVerifyClears(valid, "valid previous mutation evidence");

  const wrongItem = await runRealInstallExecutorHandler(verifyStage(), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState({
      previousMutationEvidence: mutationEvidence({ itemId: "claude" }),
    }),
  });
  assertVerifyBlocked(wrongItem, "wrong item previous mutation evidence");

  const staleFresh = await runRealInstallExecutorHandler(verifyStage(), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState({
      previousMutationEvidence: mutationEvidence({ afterFreshCheck: false }),
    }),
  });
  assertVerifyBlocked(staleFresh, "stale fresh previous mutation evidence");

  const controlledEvidence = await runRealInstallExecutorHandler(verifyStage(), {
    plan,
    options: {
      controlledPreviousMutationEvidence: true,
      previousMutationItemId: "codex",
      previousMutationStage: "npm-install",
    },
    runtimeState: runtimeState(),
  });
  assert(controlledEvidence.reason === "previous-mutation-evidence-attached", "controlled evidence handler should attach previous mutation evidence");
  assert(controlledEvidence.ok === true, "controlled evidence handler should succeed when lock and fresh evidence are present");
  assert(controlledEvidence.result?.readyForVerify === true, "controlled evidence should be ready for verify");
  assert(controlledEvidence.runtimeGuarantees.willRunInstaller === false, "controlled evidence must not run installer");
  assert(controlledEvidence.runtimeGuarantees.willRunNpmInstall === false, "controlled evidence must not run npm");
  assert(controlledEvidence.runtimeGuarantees.willMutateSystem === false, "controlled evidence must not mutate system");

  const dispatch = await runRealInstallExecutorDispatchRuntime({
    ...plan,
    runId: "post-install-verify-binding",
  }, {
    controlledProbe: true,
    controlledRealRunLockEnabled: true,
    controlledFreshEnvironmentCheckEvidence: true,
    controlledPreviousMutationEvidence: true,
    previousMutationItemId: "codex",
    previousMutationStage: "npm-install",
    freshEnvironmentCheckEvidence: {
      summary: { ready: false, blockingIds: ["codex"] },
      results: [{ id: "codex", state: "missing" }],
    },
    realRunLockRoot: lockRoot,
    transactionLockFile: path.join(lockRoot, "post-install-verify-binding", "run.lock"),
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
    postInstallVerifyReady: true,
    pathRepairHandoffReady: true,
    completionCheckReady: true,
    realCommandRunnerEnabled: false,
    guardedRealCommandHandlerEnabled: true,
  });
  assert(dispatch.reason === "controlled-handler-probe-completed", "runtime controlled probe should complete");
  const verifyProbeStage = dispatch.stages.find((stage) => stage.stage === "verify" && stage.itemId === "codex");
  assert(verifyProbeStage, "runtime probe should include codex verify stage");
  assert(verifyProbeStage.runtimeStateBefore?.previousMutationReadyForVerify === true, "verify stage should see previous mutation evidence before handler execution");
  assert(verifyProbeStage.result?.result?.spawnGate?.gates?.previousMutationEvidenceReady === true, "verify spawn gate should receive previous mutation evidence");
  assert(!verifyProbeStage.result.result.spawnGate.blockers.includes("previous-mutation-evidence-missing"), "runtime previous mutation evidence should clear evidence blocker");
  assert(verifyProbeStage.result.result.spawnGate.blockers.length === 0, "verify stage should clear spawn gate blockers before the local runner switch");
  assert(verifyProbeStage.result.result.runner?.reason === "real-command-runner-disabled", "verify stage should stop at the local non-spawning runner switch");
  assert(dispatch.runtimeGuarantees.willRunInstaller === false, "runtime probe must not run installer");
  assert(dispatch.runtimeGuarantees.willRunNpmInstall === false, "runtime probe must not run npm");
  assert(dispatch.runtimeGuarantees.willRepairPath === false, "runtime probe must not repair PATH");
  assert(dispatch.runtimeGuarantees.willMutateSystem === false, "runtime probe must not mutate system");

  for (const marker of ["installer.marker", "npm.marker", "claude.marker", "codex.marker", "path-repair.marker"]) {
    assert(await fileExists(path.join(runtimeDir, marker)) === false, `post-install verify binding must not create ${marker}`);
  }

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS real executor runtime post-install verify binding verified");
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
