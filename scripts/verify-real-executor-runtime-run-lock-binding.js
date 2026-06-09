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
const runtimeDir = path.join(root, "runtime", "verify-real-executor-runtime-run-lock-binding");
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
    transcriptStageId: "run-lock-binding:install",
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

function baseHandoffOptions(patch = {}) {
  return {
    guardedRealCommandHandlerEnabled: true,
    realCommandRunnerEnabled: true,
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
    runId: "run-lock-binding",
    skipFlipChecklist: true,
  });

  const withoutLock = await runRealInstallExecutorHandler(installStage(), {
    plan,
    options: baseHandoffOptions({
      runLockHeld: false,
    }),
    runtimeState: {
      runLockHeld: false,
    },
  });
  assert(withoutLock.result?.mode === "guarded-real-command-handler-handoff", "install handoff should route through guarded command runner");
  assert(blockerList(withoutLock).includes("run-lock-not-held"), "install handoff must block when runtime lock is not held");
  assert(withoutLock.runtimeGuarantees.willMutateSystem === false, "install handoff without lock must not mutate system");

  const withRuntimeLock = await runRealInstallExecutorHandler(installStage(), {
    plan,
    options: baseHandoffOptions({
      runLockHeld: false,
    }),
    runtimeState: {
      runLockHeld: true,
    },
  });
  assert(withRuntimeLock.result?.mode === "guarded-real-command-handler-handoff", "install handoff with runtime lock should still route through guarded runner");
  assert(!blockerList(withRuntimeLock).includes("run-lock-not-held"), "runtime lock state should satisfy the guarded spawn gate run lock requirement");
  assert(withRuntimeLock.result.runner.reason === "real-command-runner-spawn-gate-not-cleared", "runtime lock alone must not bypass the remaining spawn gates");
  assert(withRuntimeLock.result.spawnGate.blockers.includes("fresh-environment-check-missing"), "runtime lock alone must still require runtime fresh-check evidence");
  assert(withRuntimeLock.result.spawnGate.blockers.includes("checksum-not-passed"), "runtime lock alone must still require checksum evidence");
  assert(withRuntimeLock.result.spawnGate.gates.runLockHeld === true, "spawn gate should expose runLockHeld true from runtime state");
  assert(withRuntimeLock.result.runner.plan?.executionAudit?.checks?.some((check) => check.key === "run-lock-held" && check.satisfied === true), "execution audit should mark run-lock-held satisfied");
  assert(withRuntimeLock.result.runner.plan?.willSpawn === false, "runtime lock must not enable real spawn");
  assert(withRuntimeLock.runtimeGuarantees.willRunInstaller === false, "runtime lock must not run installer");
  assert(withRuntimeLock.runtimeGuarantees.willMutateSystem === false, "runtime lock must not mutate system");

  const releaseStage = plan.executorRuntimePlan.stages.find((stage) => stage.stage === "release-lock");
  assert(releaseStage, "runtime plan should include release-lock stage");
  const dispatch = await runRealInstallExecutorDispatchRuntime({
    ...plan,
    runId: "run-lock-binding-runtime",
  }, {
    controlledProbe: true,
    controlledRealRunLockEnabled: true,
    realRunLockRoot: lockRoot,
    transactionLockFile: path.join(lockRoot, "run-lock-binding-runtime", "run.lock"),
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
    previousMutationSucceeded: true,
    postInstallVerifyReady: true,
    pathRepairHandoffReady: true,
    completionCheckReady: true,
    realCommandRunnerEnabled: true,
    guardedRealCommandHandlerEnabled: true,
  });
  assert(dispatch.reason === "controlled-handler-probe-completed", "runtime controlled probe should complete");
  const lockProbeStage = dispatch.stages.find((stage) => stage.stage === "lock");
  assert(lockProbeStage?.result?.reason === "real-run-lock-acquired", "runtime probe should acquire the run lock first");
  assert(lockProbeStage.runtimeStateAfter?.runLockHeld === true, "runtime state should mark lock held after lock stage");
  const firstCommandStage = dispatch.stages.find((stage) => ["install", "npm-install", "verify"].includes(stage.stage));
  assert(firstCommandStage, "runtime probe should include a command-bound stage");
  assert(firstCommandStage.runtimeStateBefore?.runLockHeld === true, "command-bound stages should see runLockHeld before handler execution");
  assert(firstCommandStage.result?.result?.spawnGate?.gates?.runLockHeld === true || firstCommandStage.stage === "verify", "command-bound spawn gate should receive runtime lock state");
  const releaseProbeStage = dispatch.stages.find((stage) => stage.stage === "release-lock");
  assert(releaseProbeStage?.runtimeStateBefore?.runLockHeld === true, "release-lock should run while lock is still held");
  assert(releaseProbeStage?.runtimeStateAfter?.runLockHeld === false, "release-lock should clear runtime lock state");
  assert(dispatch.runtimeState.runLockHeld === false, "runtime final state should release lock");
  assert(dispatch.runtimeGuarantees.willWriteRunLock === true, "runtime should report controlled run lock write");
  assert(dispatch.runtimeGuarantees.willRunInstaller === false, "runtime probe must not run installer");
  assert(dispatch.runtimeGuarantees.willRunNpmInstall === false, "runtime probe must not run npm");
  assert(dispatch.runtimeGuarantees.willRepairPath === false, "runtime probe must not repair PATH");
  assert(dispatch.runtimeGuarantees.willMutateSystem === false, "runtime probe must not mutate system");

  for (const marker of ["installer.marker", "npm.marker", "path-repair.marker", "download.marker"]) {
    assert(await fileExists(path.join(runtimeDir, marker)) === false, `runtime lock binding must not create ${marker}`);
  }

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS real executor runtime run lock binding verified");
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
