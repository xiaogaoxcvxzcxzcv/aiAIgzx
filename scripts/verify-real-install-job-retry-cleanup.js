const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");

const {
  buildRealInstallExecutionPlan,
  readRealInstallRunLock,
  releaseRealInstallRunLock,
  runRealInstallExecutorDispatchRuntime,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-real-install-job-retry-cleanup");
const lockRoot = path.join(runtimeDir, "real-run-locks");
const handlerTransactionRoot = path.join(runtimeDir, "handler-transactions");
const commandLogRoot = path.join(runtimeDir, "command-logs");
const runId = "retry-cleanup-handler-throw";
const transactionLockFile = path.join(lockRoot, runId, "run.lock");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["git"], {
    root,
    runId,
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    executorRuntimeEnabled: true,
    desktopOneClick: true,
    freshEnvironmentCheckReady: true,
    commandLogPreparationEnabled: true,
    skipFlipChecklist: true,
  });
  assert(plan.allowed === true, "real install plan should be allowed for the controlled retry cleanup probe");
  assert(plan.executorRuntimePlan?.canDispatch === true, "runtime plan should be dispatchable for the controlled retry cleanup probe");

  let sabotagedAfterLock = false;
  const dispatch = await runRealInstallExecutorDispatchRuntime(plan, {
    controlledProbe: true,
    controlledRealRunLockEnabled: true,
    controlledFreshEnvironmentCheckEvidence: true,
    freshEnvironmentCheckEvidence: {
      summary: { ready: false, blockingIds: ["git"] },
      results: [{ id: "git", state: "install" }],
    },
    realRunLockRoot: lockRoot,
    transactionLockFile,
    handlerTransactionLoggingEnabled: true,
    handlerTransactionRoot,
    commandLogPreparationEnabled: true,
    commandLogRoot,
    executorEnabled: true,
    userAuthorized: true,
    authorizationTicketExecutable: true,
    manifestGateAllowed: true,
    desktopOneClick: true,
    adminPolicyKnown: true,
    adminUacApproved: true,
    checksumVerificationEnabled: true,
    previousMutationSucceeded: true,
    postInstallVerifyReady: true,
    pathRepairHandoffReady: true,
    completionCheckReady: true,
    realCommandRunnerEnabled: false,
    guardedRealCommandHandlerEnabled: true,
    onStageComplete: async (stageResult) => {
      if (stageResult.stage === "lock" && stageResult.ok === true && sabotagedAfterLock !== true) {
        sabotagedAfterLock = true;
        await fs.rm(handlerTransactionRoot, { recursive: true, force: true });
        await fs.writeFile(handlerTransactionRoot, "block later handler transactions", "utf8");
      }
    },
  });

  assert(sabotagedAfterLock === true, "test should sabotage handler transaction logging after the lock stage");
  const lockStage = dispatch.stages.find((stage) => stage.stage === "lock");
  assert(lockStage?.ok === true, "lock stage should acquire before the simulated handler failure");
  assert(lockStage?.runtimeStateAfter?.runLockHeld === true, "runtime state should hold lock after lock stage");
  const thrownStage = dispatch.stages.find((stage) => stage.result?.reason === "real-executor-handler-threw");
  assert(thrownStage, "runtime should convert handler exceptions into failed stages");
  assert(thrownStage.result?.result?.mode === "real-executor-handler-exception", "handler exception should be structured in the stage result");
  assert(dispatch.stages.at(-1)?.stage === "release-lock", "runtime should still reach the release-lock row after handler failures in controlled probes");
  assert(dispatch.runtimeState.runLockHeld === true, "failed release-lock transaction should leave runtime lock state visible for job-level cleanup");
  assert(await readRealInstallRunLock(path.join(lockRoot, "real-install.run.lock")), "test should leave a lock for explicit cleanup verification");

  const release = await releaseRealInstallRunLock(plan, {
    runId,
    realRunLockRoot: lockRoot,
    transactionLockFile,
    controlledRealRunLockEnabled: true,
    force: true,
  });
  assert(release.ok === true, `forced cleanup release should succeed: ${release.reason || ""}`);
  assert(await readRealInstallRunLock(path.join(lockRoot, "real-install.run.lock")) === null, "forced cleanup should remove the real run lock");

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS real install retry cleanup verified");
}

main().catch(async (error) => {
  await releaseRealInstallRunLock({ runId }, {
    runId,
    realRunLockRoot: lockRoot,
    transactionLockFile,
    controlledRealRunLockEnabled: true,
    force: true,
  }).catch(() => {});
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
