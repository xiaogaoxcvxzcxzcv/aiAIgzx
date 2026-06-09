const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildInstallerExitCodePolicy,
  buildRealInstallExecutionPlan,
  restoreRuntimeFallbackResumeEvidenceFromResumeHint,
  runRealInstallExecutorDispatchRuntime,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-real-executor-persisted-resume-evidence");
const commandLogRoot = path.join(runtimeDir, "command-logs");
const handlerTransactionRoot = path.join(runtimeDir, "handler-transactions");
const outsideRoot = path.join(runtimeDir, "outside-root");
const lockRoot = path.join(runtimeDir, "locks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function writeJson(filePath, payload) {
  await fsp.mkdir(path.dirname(filePath), { recursive: true });
  await fsp.writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

function installStage(patch = {}) {
  const sourcePriority = patch.sourcePriority || "fallback";
  const source = patch.source || (sourcePriority === "fallback" ? "global" : "domestic");
  const command = {
    kind: "exe",
    command: path.join(runtimeDir, "Node-x64.exe"),
    args: ["/quiet", "/norestart"],
    timeoutMs: 900000,
  };
  return {
    sequence: patch.sequence || (sourcePriority === "fallback" ? 2 : 1),
    stage: "install",
    transcriptStageId: `persisted-resume:${sourcePriority}`,
    itemId: patch.itemId || "node",
    name: "Node.js",
    source,
    sourcePriority,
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
    runId: "persisted-resume-evidence",
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    skipFlipChecklist: true,
    ...patch,
  };
}

function baseHandoffOptions(patch = {}) {
  return {
    guardedRealCommandHandlerEnabled: true,
    realCommandRunnerEnabled: true,
    commandLogPreparationEnabled: true,
    commandLogRoot,
    handlerTransactionRoot,
    persistedResumeHintRecoveryEnabled: true,
    resumeHintRoots: [commandLogRoot, handlerTransactionRoot],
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
      runId: "persisted-resume-evidence",
      lockFile: path.join(lockRoot, "persisted-resume-evidence", "run.lock"),
    },
    freshEnvironmentCheckReady: true,
    freshEnvironmentCheckAfterRunLock: true,
    freshEnvironmentCheck: {
      mode: "controlled-fresh-environment-check-evidence",
      runId: "persisted-resume-evidence",
      checkedAt: new Date().toISOString(),
      afterRunLock: true,
    },
    checksumPassed: true,
    checksumEvidence: {
      mode: "runtime-checksum-evidence",
      passed: true,
      runId: "persisted-resume-evidence",
      afterRunLock: true,
      afterFreshCheck: true,
      filePath: path.join(runtimeDir, "Node-x64.exe"),
      checksum: { type: "sha256", value: "0".repeat(64) },
      actual: "0".repeat(64),
    },
    ...patch,
  };
}

function guardedResumeHint(patch = {}) {
  return {
    mode: "guarded-real-command-resume-hint",
    itemId: "node",
    source: "domestic",
    sourcePriority: "primary",
    stage: "install",
    failedAt: new Date().toISOString(),
    exitCode: 1619,
    retryable: true,
    action: "try-fallback-source",
    resumeFrom: path.join(commandLogRoot, "persisted-resume-evidence", "0001-node-install-domestic"),
    requiresNewAuthorizationTicket: false,
    nextSource: "fallback",
    ...patch,
  };
}

function handlerResumeHint(patch = {}) {
  return {
    mode: "real-executor-handler-resume-hint",
    controlledOnly: true,
    runId: "persisted-resume-evidence",
    itemId: "node",
    failedStage: "install",
    source: "domestic",
    sourcePriority: "primary",
    reason: "guarded-real-installer-runner-blocked",
    retryable: true,
    action: "try-fallback-source",
    nextSource: "fallback",
    resumeFrom: path.join(handlerTransactionRoot, "persisted-resume-evidence", "0001-node-install-domestic"),
    createdAt: new Date().toISOString(),
    ...patch,
  };
}

function blockers(handlerResult) {
  return handlerResult.result?.spawnGate?.blockers || handlerResult.blockers || [];
}

async function main() {
  await fsp.rm(runtimeDir, { recursive: true, force: true });
  await fsp.mkdir(runtimeDir, { recursive: true });

  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const plan = buildRealInstallExecutionPlan(manifest, [], ["node"], basePlanOptions());

    const guardedHintFile = path.join(commandLogRoot, "persisted-resume-evidence", "0001-node-install-domestic", "resume-hint.json");
    await writeJson(guardedHintFile, guardedResumeHint());

    const restored = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(
      installStage({ sourcePriority: "fallback" }),
      runtimeState(),
      {
        persistedResumeHintRecoveryEnabled: true,
        resumeHintFile: guardedHintFile,
        resumeHintRoots: [commandLogRoot, handlerTransactionRoot],
        sourceOrder: ["domestic", "global"],
        runId: "persisted-resume-evidence",
      },
    );
    assert(restored.readyForFallback === true, "persisted guarded resume-hint should restore runtime fallback evidence");
    assert(restored.mode === "runtime-fallback-resume-evidence", "restored evidence should use runtime fallback evidence schema");
    assert(restored.persisted === true, "restored evidence should be marked persisted");
    assert(restored.resumeHintFile === guardedHintFile, "restored evidence should preserve resume hint file");
    assert(restored.action === "try-fallback-source", "restored evidence should preserve fallback action");
    assert(restored.nextSource === "fallback", "restored evidence should preserve fallback next source");

    const fallbackFromPersistedHint = await runRealInstallExecutorHandler(installStage({ sourcePriority: "fallback" }), {
      plan,
      options: baseHandoffOptions({
        resumeHintFile: guardedHintFile,
      }),
      runtimeState: runtimeState(),
    });
    assert(!blockers(fallbackFromPersistedHint).includes("fallback-resume-evidence-missing"), "fallback gate should consume restored persisted runtime evidence");
    assert(fallbackFromPersistedHint.result.spawnGate.gates.fallbackResumeEvidenceReady === true, "spawn gate should mark restored fallback evidence ready");
    assert(fallbackFromPersistedHint.result.spawnGate.fallbackResumeEvidence?.persisted === true, "spawn gate should attach persisted evidence");
    assert(fallbackFromPersistedHint.result.runner.reason === "real-executor-not-implemented", "persisted evidence should still stop on final executor blocker");
    assert(fallbackFromPersistedHint.runtimeGuarantees.willRunInstaller === false, "persisted fallback evidence must not run installer");

    const handlerHintFile = path.join(handlerTransactionRoot, "persisted-resume-evidence", "0001-node-install-domestic", "resume-hint.json");
    await writeJson(handlerHintFile, handlerResumeHint());
    const handlerRestored = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(
      installStage({ sourcePriority: "fallback" }),
      runtimeState(),
      {
        persistedResumeHintRecoveryEnabled: true,
        resumeHintFile: handlerHintFile,
        resumeHintRoots: [commandLogRoot, handlerTransactionRoot],
        sourceOrder: ["domestic", "global"],
        runId: "persisted-resume-evidence",
      },
    );
    assert(handlerRestored.readyForFallback === true, "persisted handler resume-hint should restore fallback evidence");
    assert(handlerRestored.resumeHintMode === "real-executor-handler-resume-hint", "handler resume hint mode should be preserved");

    const wrongItemFile = path.join(commandLogRoot, "wrong-item", "resume-hint.json");
    await writeJson(wrongItemFile, guardedResumeHint({ itemId: "codex" }));
    const wrongItem = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(
      installStage({ sourcePriority: "fallback" }),
      runtimeState(),
      {
        persistedResumeHintRecoveryEnabled: true,
        resumeHintFile: wrongItemFile,
        resumeHintRoots: [commandLogRoot],
        sourceOrder: ["domestic", "global"],
      },
    );
    assert(wrongItem.readyForFallback === false, "wrong item persisted resume-hint should be blocked");
    assert(wrongItem.blockers.includes("fallback-resume-hint-item-mismatch"), "wrong item blocker should be explicit");

    const staleFresh = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(
      installStage({ sourcePriority: "fallback" }),
      runtimeState({ freshEnvironmentCheckAfterRunLock: false }),
      {
        persistedResumeHintRecoveryEnabled: true,
        resumeHintFile: guardedHintFile,
        resumeHintRoots: [commandLogRoot],
        sourceOrder: ["domestic", "global"],
      },
    );
    assert(staleFresh.readyForFallback === false, "stale fresh-check persisted evidence should be blocked");
    assert(staleFresh.blockers.includes("fallback-resume-hint-stale-fresh-check"), "stale fresh-check blocker should be explicit");

    const noRunLock = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(
      installStage({ sourcePriority: "fallback" }),
      runtimeState({ runLockHeld: false }),
      {
        persistedResumeHintRecoveryEnabled: true,
        resumeHintFile: guardedHintFile,
        resumeHintRoots: [commandLogRoot],
        sourceOrder: ["domestic", "global"],
      },
    );
    assert(noRunLock.readyForFallback === false, "missing run lock persisted evidence should be blocked");
    assert(noRunLock.blockers.includes("fallback-resume-hint-run-lock-not-held"), "run lock blocker should be explicit");

    const outsideHintFile = path.join(outsideRoot, "resume-hint.json");
    await writeJson(outsideHintFile, guardedResumeHint());
    const outside = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(
      installStage({ sourcePriority: "fallback" }),
      runtimeState(),
      {
        persistedResumeHintRecoveryEnabled: true,
        resumeHintFile: outsideHintFile,
        resumeHintRoots: [commandLogRoot],
        sourceOrder: ["domestic", "global"],
      },
    );
    assert(outside.readyForFallback === false, "outside-root persisted resume-hint should be blocked");
    assert(outside.blockers.includes("fallback-resume-hint-file-outside-root"), "outside-root blocker should be explicit");

    const malformedFile = path.join(commandLogRoot, "malformed", "resume-hint.json");
    await fsp.mkdir(path.dirname(malformedFile), { recursive: true });
    await fsp.writeFile(malformedFile, "{not-json", "utf8");
    const malformed = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(
      installStage({ sourcePriority: "fallback" }),
      runtimeState(),
      {
        persistedResumeHintRecoveryEnabled: true,
        resumeHintFile: malformedFile,
        resumeHintRoots: [commandLogRoot],
        sourceOrder: ["domestic", "global"],
      },
    );
    assert(malformed.readyForFallback === false, "malformed persisted resume-hint should be blocked");
    assert(malformed.blockers.includes("fallback-resume-hint-json-invalid"), "malformed JSON blocker should be explicit");

    const primaryNotDomesticFile = path.join(commandLogRoot, "global-primary", "resume-hint.json");
    await writeJson(primaryNotDomesticFile, guardedResumeHint({ source: "global", sourcePriority: "primary" }));
    const primaryNotDomestic = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(
      installStage({ sourcePriority: "fallback" }),
      runtimeState(),
      {
        persistedResumeHintRecoveryEnabled: true,
        resumeHintFile: primaryNotDomesticFile,
        resumeHintRoots: [commandLogRoot],
        sourceOrder: ["domestic", "global"],
      },
    );
    assert(primaryNotDomestic.readyForFallback === false, "non-domestic primary persisted resume-hint should be blocked");
    assert(primaryNotDomestic.blockers.includes("fallback-resume-hint-not-primary-domestic-source"), "primary/domestic blocker should be explicit");

    const dispatch = await runRealInstallExecutorDispatchRuntime(plan, {
      controlledProbe: true,
      controlledRealRunLockEnabled: true,
      controlledFreshEnvironmentCheckEvidence: true,
      freshEnvironmentCheckEvidence: {
        summary: { ready: false, blockingIds: ["node"] },
        results: [{ id: "node", state: "missing" }],
      },
      persistedResumeHintRecoveryEnabled: true,
      resumeHintFile: guardedHintFile,
      resumeHintRoots: [commandLogRoot, handlerTransactionRoot],
      commandLogPreparationEnabled: true,
      commandLogRoot,
      handlerTransactionRoot,
      realRunLockRoot: lockRoot,
      transactionLockFile: path.join(lockRoot, "persisted-resume-evidence", "run.lock"),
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
      realCommandRunnerEnabled: true,
      guardedRealCommandHandlerEnabled: true,
    });
    assert(dispatch.reason === "controlled-handler-probe-completed", "runtime dispatch should complete controlled probe");
    const fallbackInstallProbe = dispatch.stages.find((stage) => stage.stage === "install" && stage.itemId === "node" && stage.sourcePriority === "fallback");
    assert(fallbackInstallProbe?.runtimeStateBefore?.fallbackResumeReady === true, "dispatch fallback stage should restore persisted fallback evidence before handler");
    assert(fallbackInstallProbe?.result?.result?.spawnGate?.gates?.fallbackResumeEvidenceReady === true, "dispatch fallback spawn gate should consume persisted evidence");
    assert(dispatch.runtimeGuarantees.willRunInstaller === false, "persisted resume dispatch must not run installer");
    assert(dispatch.runtimeGuarantees.willMutateSystem === false, "persisted resume dispatch must not mutate system");

    for (const marker of ["installer.marker", "npm.marker", "path-repair.marker"]) {
      assert(!fs.existsSync(path.join(runtimeDir, marker)), `persisted resume evidence must not create ${marker}`);
    }

    await fsp.rm(runtimeDir, { recursive: true, force: true });
    console.log("PASS real executor persisted resume evidence verified");
  } catch (error) {
    await fsp.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
