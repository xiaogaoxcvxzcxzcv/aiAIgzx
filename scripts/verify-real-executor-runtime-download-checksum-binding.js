const fs = require("node:fs/promises");
const fsSync = require("node:fs");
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
const runtimeDir = path.join(root, "runtime", "verify-real-executor-runtime-download-checksum-binding");
const cacheRoot = path.join(runtimeDir, "cache");
const commandLogRoot = path.join(runtimeDir, "command-logs");
const lockRoot = path.join(runtimeDir, "locks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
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

function downloadStage(cachePlan) {
  return {
    sequence: 3,
    stage: "download",
    transcriptStageId: "download-checksum-binding:download",
    itemId: "node",
    name: "Node.js",
    source: "domestic",
    sourcePriority: "primary",
    handlerName: "downloadInstallerToCacheHandler",
    handlerContract: "download-cache-write",
    cache: cachePlan,
  };
}

function checksumStage(cachePlan) {
  return {
    sequence: 4,
    stage: "checksum",
    transcriptStageId: "download-checksum-binding:checksum",
    itemId: "node",
    name: "Node.js",
    source: "domestic",
    sourcePriority: "primary",
    handlerName: "verifyCachedInstallerChecksumHandler",
    handlerContract: "sha256-before-install",
    cache: cachePlan,
  };
}

function installStage(cachePlan) {
  const command = {
    kind: "exe",
    command: cachePlan.filePath,
    args: ["/quiet", "/norestart"],
    timeoutMs: 900000,
  };
  return {
    sequence: 5,
    stage: "install",
    transcriptStageId: "download-checksum-binding:install",
    itemId: "node",
    name: "Node.js",
    source: "domestic",
    sourcePriority: "primary",
    fallbackTriggerOnFailure: true,
    requiresAdmin: false,
    handlerName: "runSilentInstallerHandler",
    handlerContract: "msi-exe-silent-installer",
    command,
    cache: cachePlan,
    exitCodePolicy: buildInstallerExitCodePolicy(command, { type: "exe" }),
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
    freshEnvironmentCheckReady: false,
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

function blockerList(handlerResult) {
  return handlerResult.result?.spawnGate?.blockers || handlerResult.blockers || [];
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const body = Buffer.from("AI toolbox runtime download checksum binding fixture\n", "utf8");
  const expectedHash = sha256(body);
  const server = await createLocalFixtureServer({
    "/node-fixture.exe": { body },
  });

  try {
    const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8"));
    const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
      root,
      runId: "download-checksum-binding",
      skipFlipChecklist: true,
    });
    const manifestDownloadRow = plan.executorDispatchPlan?.dispatchRows?.find((row) => row.itemId === "node" && row.stage === "download");
    assert(manifestDownloadRow?.cache?.safePath === true, "manifest-derived download dispatch row should preserve safePath for the real handler");
    assert(manifestDownloadRow?.cache?.downloadRequest?.blockers?.includes("download: disabled"), "manifest-derived download dispatch row should keep download disabled outside runtime");
    const cachePlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: `${server.baseUrl}/node-fixture.exe`,
        fileName: "node-fixture.exe",
        checksum: { type: "sha256", value: expectedHash },
      },
    }, cacheRoot);
    assert(cachePlan.ready === true, "download cache plan should be ready");
    const runtimePlan = {
      ...plan,
      runId: "download-checksum-binding-runtime",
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
            return {
              ...row,
              command: installStage(cachePlan).command,
              exitCodePolicy: installStage(cachePlan).exitCodePolicy,
              cache: cachePlan,
            };
          }
          return row;
        }),
      },
    };

    const staleChecksumBoolean = await runRealInstallExecutorHandler(installStage(cachePlan), {
      plan,
      options: baseHandoffOptions({
        checksumPassed: true,
      }),
      runtimeState: {
        runLockHeld: true,
        freshEnvironmentCheckReady: true,
        freshEnvironmentCheckAfterRunLock: true,
        checksumPassed: false,
        checksumEvidence: null,
      },
    });
    assert(blockerList(staleChecksumBoolean).includes("checksum-not-passed"), "install handoff should reject payload-only checksum booleans");
    assert(staleChecksumBoolean.result?.spawnGate?.gates?.freshEnvironmentCheckReady === true, "fresh-check gate should be satisfied in checksum test");

    const withChecksumEvidence = await runRealInstallExecutorHandler(installStage(cachePlan), {
      plan,
      options: baseHandoffOptions({
        checksumPassed: false,
      }),
      runtimeState: {
        runLockHeld: true,
        freshEnvironmentCheckReady: true,
        freshEnvironmentCheckAfterRunLock: true,
        checksumPassed: true,
        checksumEvidence: {
          mode: "runtime-checksum-evidence",
          passed: true,
          runId: "download-checksum-binding",
          afterRunLock: true,
          afterFreshCheck: true,
          filePath: cachePlan.filePath,
          checksum: cachePlan.checksum,
          actual: expectedHash,
        },
      },
    });
    assert(!blockerList(withChecksumEvidence).includes("checksum-not-passed"), "runtime checksum evidence should satisfy installer checksum gate");
    assert(withChecksumEvidence.result?.spawnGate?.gates?.checksumPassed === true, "spawn gate should expose checksum passed from runtime evidence");
    assert(withChecksumEvidence.result?.runner?.reason === "real-command-runner-disabled", "checksum evidence must still keep the local runner gate closed");
    assert(withChecksumEvidence.result?.runner?.plan?.executorImplemented === true, "checksum evidence should preserve implemented executor state");
    assert(withChecksumEvidence.runtimeGuarantees.willRunInstaller === false, "checksum evidence must not run installer");
    assert(withChecksumEvidence.runtimeGuarantees.willMutateSystem === false, "checksum evidence must not mutate system");

    const dispatch = await runRealInstallExecutorDispatchRuntime(runtimePlan, {
      controlledProbe: true,
      controlledRealRunLockEnabled: true,
      controlledFreshEnvironmentCheckEvidence: true,
      freshEnvironmentCheckEvidence: {
        summary: { ready: false, blockingIds: ["node"] },
        results: [{ id: "node", state: "missing" }],
      },
      allowHandlerCacheWrite: true,
      downloadEnabled: true,
      allowExternalNetwork: false,
      checksumVerificationEnabled: true,
      realRunLockRoot: lockRoot,
      transactionLockFile: path.join(lockRoot, "download-checksum-binding-runtime", "run.lock"),
      commandLogPreparationEnabled: true,
      commandLogRoot,
      executorEnabled: true,
      userAuthorized: true,
      authorizationTicketExecutable: true,
      manifestGateAllowed: true,
      desktopOneClick: true,
      adminPolicyKnown: true,
      adminUacApproved: true,
      previousMutationSucceeded: true,
      postInstallVerifyReady: true,
      pathRepairHandoffReady: true,
      completionCheckReady: true,
      realCommandRunnerEnabled: false,
      guardedRealCommandHandlerEnabled: true,
    });
    assert(dispatch.reason === "controlled-handler-probe-completed", "runtime controlled probe should complete");
    const downloadProbeStage = dispatch.stages.find((stage) => stage.stage === "download" && stage.itemId === "node");
    assert(downloadProbeStage?.result?.reason === "downloaded-and-verified", "runtime download should cache and verify fixture");
    assert(downloadProbeStage?.runtimeStateBefore?.freshEnvironmentCheckAfterRunLock === true, "download should run after lock and fresh check evidence");
    assert(downloadProbeStage?.runtimeStateAfter?.downloadCached === true, "download stage should record runtime cache evidence");
    assert(downloadProbeStage?.runtimeStateAfter?.checksumPassed === true, "download stage should record checksum evidence when download verifies sha256");
    const checksumProbeStage = dispatch.stages.find((stage) => stage.stage === "checksum" && stage.itemId === "node");
    assert(checksumProbeStage?.runtimeStateBefore?.downloadCached === true, "checksum should see cached file evidence before handler execution");
    assert(checksumProbeStage?.runtimeStateAfter?.checksumPassed === true, "checksum should keep checksum evidence after handler execution");
    const installProbeStage = dispatch.stages.find((stage) => stage.stage === "install" && stage.itemId === "node");
    assert(installProbeStage?.runtimeStateBefore?.checksumPassed === true, "installer handoff should see checksum evidence before execution");
    if (installProbeStage?.result?.result?.spawnGate) {
      assert(installProbeStage.result.result.spawnGate.gates.checksumPassed === true, "installer spawn gate should receive runtime checksum evidence");
      assert(!installProbeStage.result.result.spawnGate.blockers.includes("checksum-not-passed"), "installer spawn gate should not block on checksum after runtime evidence");
      assert(installProbeStage.result.result.runner?.reason === "real-command-runner-disabled", "installer handoff should keep the local runner gate closed");
    }
    assert(await fileExists(cachePlan.filePath) === true, "runtime download should create only the cached fixture file");
    assert(dispatch.runtimeGuarantees.willRunInstaller === false, "runtime probe must not run installer");
    assert(dispatch.runtimeGuarantees.willRunNpmInstall === false, "runtime probe must not run npm");
    assert(dispatch.runtimeGuarantees.willRepairPath === false, "runtime probe must not repair PATH");
    assert(installProbeStage?.result?.result?.runner?.willSpawn === false, "runtime probe must keep installer runner non-spawning");

    for (const marker of ["installer.marker", "npm.marker", "path-repair.marker"]) {
      assert(await fileExists(path.join(runtimeDir, marker)) === false, `download/checksum binding must not create ${marker}`);
    }

    await fs.rm(runtimeDir, { recursive: true, force: true });
    console.log("PASS real executor runtime download/checksum binding verified");
  } finally {
    await server.close();
  }
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
