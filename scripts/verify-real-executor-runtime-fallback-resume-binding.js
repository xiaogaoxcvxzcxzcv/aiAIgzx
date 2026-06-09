const fs = require("node:fs");
const fsp = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { createHash } = require("node:crypto");

const {
  buildDownloadCachePlan,
  buildInstallerExitCodePolicy,
  buildRealInstallExecutionPlan,
  runRealInstallExecutorDispatchRuntime,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-real-executor-runtime-fallback-resume-binding");
const cacheRoot = path.join(runtimeDir, "cache");
const commandLogRoot = path.join(runtimeDir, "command-logs");
const lockRoot = path.join(runtimeDir, "locks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function createLocalFixtureServer(routes = {}) {
  const server = http.createServer((request, response) => {
    const route = routes[request.url] || routes["*"];
    if (!route) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("not found");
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

function installStage(patch = {}) {
  const command = {
    kind: "exe",
    command: path.join(runtimeDir, "Node-x64.exe"),
    args: ["/quiet", "/norestart"],
    timeoutMs: 900000,
  };
  return {
    sequence: patch.sequence || 1,
    stage: "install",
    transcriptStageId: patch.transcriptStageId || `fallback-resume:${patch.sourcePriority || "primary"}`,
    itemId: patch.itemId || "node",
    name: patch.name || "Node.js",
    source: patch.source || (patch.sourcePriority === "fallback" ? "global" : "domestic"),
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
    runId: "fallback-resume-binding",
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
      runId: "fallback-resume-binding",
      lockFile: path.join(lockRoot, "fallback-resume-binding", "run.lock"),
    },
    freshEnvironmentCheckReady: true,
    freshEnvironmentCheckAfterRunLock: true,
    freshEnvironmentCheck: {
      mode: "controlled-fresh-environment-check-evidence",
      runId: "fallback-resume-binding",
      checkedAt: new Date().toISOString(),
      afterRunLock: true,
    },
    checksumPassed: true,
    checksumEvidence: {
      mode: "runtime-checksum-evidence",
      passed: true,
      runId: "fallback-resume-binding",
      afterRunLock: true,
      afterFreshCheck: true,
      filePath: path.join(runtimeDir, "Node-x64.exe"),
      checksum: { type: "sha256", value: "0".repeat(64) },
      actual: "0".repeat(64),
    },
    ...patch,
  };
}

function fallbackEvidence(patch = {}) {
  return {
    mode: "runtime-fallback-resume-evidence",
    readyForFallback: true,
    itemId: "node",
    stage: "install",
    failedSource: "domestic",
    failedSourcePriority: "primary",
    nextSource: "fallback",
    action: "try-fallback-source",
    exitCode: 1619,
    reason: "controlled-guarded-command-finalized-failed",
    resumeHintFile: path.join(commandLogRoot, "resume-hint.json"),
    afterRunLock: true,
    afterFreshCheck: true,
    blockers: [],
    ...patch,
  };
}

function blockers(handlerResult) {
  return handlerResult.result?.spawnGate?.blockers || handlerResult.blockers || [];
}

async function main() {
  await fsp.rm(runtimeDir, { recursive: true, force: true });
  await fsp.mkdir(runtimeDir, { recursive: true });

  const body = Buffer.from("AI toolbox fallback resume binding fixture\n", "utf8");
  const expectedHash = sha256(body);
  const server = await createLocalFixtureServer({
    "/node-fallback-fixture.exe": { body },
  });

  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const plan = buildRealInstallExecutionPlan(manifest, [], ["node"], basePlanOptions());
    const cachePlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: `${server.baseUrl}/node-fallback-fixture.exe`,
        fileName: "node-fallback-fixture.exe",
        checksum: { type: "sha256", value: expectedHash },
      },
    }, cacheRoot);
    const runtimePlan = {
      ...plan,
      runId: "fallback-resume-binding",
      executorDispatchPlan: {
        ...plan.executorDispatchPlan,
        dispatchRows: (plan.executorDispatchPlan.dispatchRows || []).map((row) => {
          if (row.itemId !== "node") return row;
          if (row.stage === "download" || row.stage === "checksum") {
            return {
              ...row,
              cache: cachePlan,
            };
          }
          if (row.stage === "install") {
            const patchedStage = installStage({
              source: row.source,
              sourcePriority: row.sourcePriority,
              sequence: row.sequence,
            });
            return {
              ...row,
              command: {
                ...patchedStage.command,
                command: cachePlan.filePath,
              },
              cache: cachePlan,
              exitCodePolicy: patchedStage.exitCodePolicy,
            };
          }
          return row;
        }),
      },
    };

    const payloadOnlyFallback = await runRealInstallExecutorHandler(installStage({ sourcePriority: "fallback" }), {
    plan,
    options: baseHandoffOptions({
      fallbackResumeEvidenceReady: true,
    }),
    runtimeState: runtimeState(),
  });
  assert(payloadOnlyFallback.ok === false, "payload-only fallback should remain blocked");
  assert(blockers(payloadOnlyFallback).includes("fallback-resume-evidence-missing"), "fallback should require runtime fallback resume evidence");
  assert(payloadOnlyFallback.result.spawnGate.gates.fallbackResumeEvidenceReady === false, "fallback gate should expose missing evidence");

  const validFallback = await runRealInstallExecutorHandler(installStage({ sourcePriority: "fallback" }), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState({
      fallbackResumeEvidence: fallbackEvidence(),
    }),
  });
  assert(!blockers(validFallback).includes("fallback-resume-evidence-missing"), "valid fallback evidence should clear fallback blocker");
  assert(validFallback.result.spawnGate.gates.fallbackResumeEvidenceReady === true, "fallback gate should consume runtime evidence");
  assert(validFallback.result.spawnGate.fallbackResumeEvidence?.mode === "runtime-fallback-resume-evidence", "fallback gate should attach evidence");
  assert(validFallback.result.runner.reason === "real-command-runner-disabled", "valid fallback binding verifier should remain non-spawning");
  assert(validFallback.runtimeGuarantees.willRunInstaller === false, "valid fallback evidence must not run installer");

  const wrongItem = await runRealInstallExecutorHandler(installStage({ sourcePriority: "fallback" }), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState({
      fallbackResumeEvidence: fallbackEvidence({ itemId: "codex" }),
    }),
  });
  assert(blockers(wrongItem).includes("fallback-resume-evidence-missing"), "wrong item fallback evidence should be blocked");

  const staleFresh = await runRealInstallExecutorHandler(installStage({ sourcePriority: "fallback" }), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState({
      fallbackResumeEvidence: fallbackEvidence({ afterFreshCheck: false }),
    }),
  });
  assert(blockers(staleFresh).includes("fallback-resume-evidence-missing"), "stale fallback evidence should be blocked");

  const primaryFailureContext = {
    plan,
    options: baseHandoffOptions({
      realCommandRunnerEnabled: true,
      controlledGuardedCommandRunnerResult: {
        ok: false,
        exitCode: 1619,
        stdoutBytes: 5,
        stderrBytes: 11,
        durationMs: 22,
      },
    }),
    runtimeState: runtimeState(),
  };
  const primaryFailure = await runRealInstallExecutorHandler(installStage(), primaryFailureContext);
  assert(primaryFailure.ok === false, "primary controlled failure should fail");
  assert(primaryFailure.result.runner.finalization.resumeHintWritten === true, "primary failure should write resume hint");
  const generatedState = primaryFailureContext.runtimeState;
  const updatedState = runtimeState();
  const { updateRealExecutorRuntimeStateFromHandler } = require("../sidecar-src/dev-sidecar");
  updateRealExecutorRuntimeStateFromHandler(updatedState, installStage(), primaryFailure);
  assert(updatedState.fallbackResumeEvidence?.readyForFallback === true, "primary failure should create runtime fallback evidence");
  assert(updatedState.fallbackResumeEvidence?.itemId === "node", "runtime fallback evidence should preserve item id");
  assert(updatedState.fallbackResumeEvidence?.action === "try-fallback-source", "runtime fallback evidence should preserve fallback action");
  assert(generatedState.runLockHeld === true, "primary failure context should remain under run lock");

  const fallbackAfterGeneratedEvidence = await runRealInstallExecutorHandler(installStage({ sourcePriority: "fallback" }), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: updatedState,
  });
  assert(!blockers(fallbackAfterGeneratedEvidence).includes("fallback-resume-evidence-missing"), "generated fallback evidence should unlock fallback handoff");
  assert(fallbackAfterGeneratedEvidence.result.spawnGate.gates.fallbackResumeEvidenceReady === true, "generated fallback evidence should reach spawn gate");

  const dispatch = await runRealInstallExecutorDispatchRuntime(runtimePlan, {
      controlledProbe: true,
      controlledRealRunLockEnabled: true,
      controlledFreshEnvironmentCheckEvidence: true,
      controlledGuardedCommandRunnerResult: {
        ok: false,
        exitCode: 1619,
        stdoutBytes: 1,
        stderrBytes: 2,
        durationMs: 3,
      },
      freshEnvironmentCheckEvidence: {
        summary: { ready: false, blockingIds: ["node"] },
        results: [{ id: "node", state: "missing" }],
      },
      allowHandlerCacheWrite: true,
      downloadEnabled: true,
      allowExternalNetwork: false,
      checksumVerificationEnabled: true,
      realRunLockRoot: lockRoot,
      transactionLockFile: path.join(lockRoot, "fallback-resume-binding", "run.lock"),
      commandLogPreparationEnabled: true,
      commandLogRoot,
      executorEnabled: true,
      userAuthorized: true,
      authorizationTicketExecutable: false,
      manifestGateAllowed: true,
      desktopOneClick: true,
      adminPolicyKnown: true,
      adminUacApproved: true,
      postInstallVerifyReady: true,
      pathRepairHandoffReady: true,
      completionCheckReady: true,
      realCommandRunnerEnabled: true,
      guardedRealCommandHandlerEnabled: true,
  });
  assert(dispatch.reason === "controlled-handler-probe-completed", "runtime controlled probe should complete");
  const primaryInstallProbe = dispatch.stages.find((stage) => stage.stage === "install" && stage.itemId === "node" && stage.sourcePriority === "primary");
  assert(primaryInstallProbe?.runtimeStateBefore?.checksumPassed === true, "primary install should see runtime checksum evidence");
  assert(primaryInstallProbe?.runtimeStateAfter?.fallbackResumeReady === true, "primary failure should record fallback resume evidence");
  const fallbackInstallProbe = dispatch.stages.find((stage) => stage.stage === "install" && stage.itemId === "node" && stage.sourcePriority === "fallback");
  assert(fallbackInstallProbe?.runtimeStateBefore?.fallbackResumeReady === true, "fallback install should see primary failure evidence");
  assert(fallbackInstallProbe?.result?.result?.spawnGate?.gates?.fallbackResumeEvidenceReady === true, "fallback spawn gate should consume runtime fallback evidence");
  assert(dispatch.runtimeState.fallbackResumeReady === true, "runtime probe should expose fallback resume evidence");
  assert(dispatch.runtimeState.fallbackResumeAction === "try-fallback-source", "runtime snapshot should preserve fallback action");
  assert(dispatch.runtimeGuarantees.willRunInstaller === false, "runtime fallback probe must not run installer");
  assert(primaryInstallProbe.result?.result?.runner?.processResult?.willSpawn === false, "runtime fallback probe must use controlled non-spawning primary failure");
  assert(fallbackInstallProbe.result?.result?.runner?.willSpawn === false, "runtime fallback probe must keep fallback handoff non-spawning");

  for (const marker of ["installer.marker", "npm.marker", "path-repair.marker"]) {
    assert(!fs.existsSync(path.join(runtimeDir, marker)), `fallback resume binding must not create ${marker}`);
  }

    await fsp.rm(runtimeDir, { recursive: true, force: true });
    console.log("PASS real executor runtime fallback resume binding verified");
  } finally {
    await server.close();
  }
}

main().catch(async (error) => {
  await fsp.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
