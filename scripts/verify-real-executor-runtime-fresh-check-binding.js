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
const runtimeDir = path.join(root, "runtime", "verify-real-executor-runtime-fresh-check-binding");
const commandLogRoot = path.join(runtimeDir, "command-logs");
const lockRoot = path.join(runtimeDir, "locks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

function installStage() {
  const command = {
    kind: "exe",
    command: path.join(runtimeDir, "Node-x64.exe"),
    args: ["/quiet", "/norestart"],
    timeoutMs: 900000,
  };
  return {
    sequence: 3,
    stage: "install",
    transcriptStageId: "fresh-check-binding:install",
    itemId: "node",
    name: "Node.js",
    source: "domestic",
    sourcePriority: "primary",
    fallbackTriggerOnFailure: true,
    requiresAdmin: false,
    handlerName: "runSilentInstallerHandler",
    handlerContract: "msi-exe-silent-installer",
    command,
    exitCodePolicy: buildInstallerExitCodePolicy(command, { type: "exe" }),
  };
}

function freshStage() {
  return {
    sequence: 2,
    stage: "fresh-check",
    transcriptStageId: "fresh-check-binding:fresh-check",
    handlerName: "runFreshEnvironmentCheckHandler",
    handlerContract: "fresh-env-check-before-mutation",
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

function blockerList(handlerResult) {
  return handlerResult.result?.spawnGate?.blockers || handlerResult.blockers || [];
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    root,
    runId: "fresh-check-binding",
    skipFlipChecklist: true,
  });

  const rejectedFresh = await runRealInstallExecutorHandler(freshStage(), {
    plan,
    options: {
      controlledFreshEnvironmentCheckEvidence: true,
      freshEnvironmentCheckEvidence: {
        summary: { ready: false, blockingIds: ["node"] },
        results: [{ id: "node", state: "missing" }],
      },
    },
    runtimeState: {
      runLockHeld: false,
    },
  });
  assert(rejectedFresh.reason === "fresh-env-check-run-lock-required", "fresh check evidence should require a held run lock");
  assert(rejectedFresh.ok === false, "fresh check evidence without lock should be rejected");

  const staleBooleanOnly = await runRealInstallExecutorHandler(installStage(), {
    plan,
    options: baseHandoffOptions({
      runLockHeld: true,
      freshEnvironmentCheckReady: true,
    }),
    runtimeState: {
      runLockHeld: true,
      freshEnvironmentCheckReady: false,
      freshEnvironmentCheckAfterRunLock: false,
    },
  });
  assert(blockerList(staleBooleanOnly).includes("fresh-environment-check-missing"), "install handoff should reject stale payload-only fresh check booleans");
  assert(staleBooleanOnly.result?.spawnGate?.gates?.runLockHeld === true, "run lock should be satisfied in stale boolean test");
  assert(staleBooleanOnly.result?.spawnGate?.gates?.freshEnvironmentCheckReady === false, "spawn gate should require runtime fresh check evidence");

  const withFreshEvidence = await runRealInstallExecutorHandler(installStage(), {
    plan,
    options: baseHandoffOptions({
      runLockHeld: false,
      freshEnvironmentCheckReady: false,
    }),
    runtimeState: {
      runLockHeld: true,
      freshEnvironmentCheckReady: true,
      freshEnvironmentCheckAfterRunLock: true,
      freshEnvironmentCheck: {
        mode: "controlled-fresh-environment-check-evidence",
        runId: "fresh-check-binding",
        checkedAt: new Date().toISOString(),
        afterRunLock: true,
      },
    },
  });
  assert(!blockerList(withFreshEvidence).includes("fresh-environment-check-missing"), "runtime fresh check evidence should satisfy guarded spawn gate");
  assert(withFreshEvidence.result?.spawnGate?.gates?.freshEnvironmentCheckReady === true, "spawn gate should expose fresh check ready from runtime evidence");
  assert(withFreshEvidence.result?.runner?.reason === "real-command-runner-disabled", "fresh check evidence must still keep the local runner gate closed");
  assert(withFreshEvidence.result?.runner?.plan?.executorImplemented === true, "fresh check evidence should preserve implemented executor state");
  assert(withFreshEvidence.runtimeGuarantees.willRunInstaller === false, "fresh evidence must not run installer");
  assert(withFreshEvidence.runtimeGuarantees.willMutateSystem === false, "fresh evidence must not mutate system");

  const dispatch = await runRealInstallExecutorDispatchRuntime({
    ...plan,
    runId: "fresh-check-binding-runtime",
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
    transactionLockFile: path.join(lockRoot, "fresh-check-binding-runtime", "run.lock"),
    commandLogPreparationEnabled: true,
    commandLogRoot,
    executorEnabled: true,
    userAuthorized: true,
    authorizationTicketExecutable: true,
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
  const lockStage = dispatch.stages.find((stage) => stage.stage === "lock");
  assert(lockStage?.runtimeStateAfter?.runLockHeld === true, "runtime should hold lock after lock stage");
  const freshCheckStage = dispatch.stages.find((stage) => stage.stage === "fresh-check");
  assert(freshCheckStage?.result?.reason === "fresh-env-check-evidence-attached", "runtime fresh-check should attach controlled evidence");
  assert(freshCheckStage?.runtimeStateBefore?.runLockHeld === true, "fresh-check should run after lock is held");
  assert(freshCheckStage?.runtimeStateAfter?.freshEnvironmentCheckAfterRunLock === true, "fresh-check should mark evidence after run lock");
  const firstCommandStage = dispatch.stages.find((stage) => ["install", "npm-install", "verify"].includes(stage.stage));
  assert(firstCommandStage, "runtime probe should include a command-bound stage");
  assert(firstCommandStage.runtimeStateBefore?.freshEnvironmentCheckAfterRunLock === true, "command-bound stages should see fresh-check evidence before handler execution");
  if (firstCommandStage.result?.result?.spawnGate) {
    assert(firstCommandStage.result.result.spawnGate.gates.freshEnvironmentCheckReady === true, "command-bound spawn gate should receive fresh-check runtime evidence");
    assert(!firstCommandStage.result.result.spawnGate.blockers.includes("fresh-environment-check-missing"), "command-bound spawn gate should not block on fresh check after runtime evidence");
  }
  assert(dispatch.runtimeGuarantees.willRunInstaller === false, "runtime probe must not run installer");
  assert(dispatch.runtimeGuarantees.willRunNpmInstall === false, "runtime probe must not run npm");
  assert(dispatch.runtimeGuarantees.willRepairPath === false, "runtime probe must not repair PATH");
  assert(dispatch.runtimeGuarantees.willMutateSystem === false, "runtime probe must not mutate system");

  for (const marker of ["installer.marker", "npm.marker", "path-repair.marker", "download.marker"]) {
    assert(await fileExists(path.join(runtimeDir, marker)) === false, `fresh check binding must not create ${marker}`);
  }

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS real executor runtime fresh check binding verified");
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
