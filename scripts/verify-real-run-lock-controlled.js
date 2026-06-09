const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");

const {
  acquireRealInstallRunLock,
  buildRealInstallExecutionPlan,
  buildRealInstallRunLockPlan,
  readRealInstallRunLock,
  realInstallRunLockExpired,
  releaseRealInstallRunLock,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-real-run-lock-controlled");
const lockRoot = path.join(runtimeDir, "locks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

function lockStage(runId = "real-run-a") {
  return {
    sequence: 1,
    stage: "lock",
    transcriptStageId: `${runId}:lock`,
    handlerName: "acquireRealInstallRunLockHandler",
    handlerContract: "real-run-lock-acquire",
  };
}

function releaseStage(runId = "real-run-a") {
  return {
    sequence: 99,
    stage: "release-lock",
    transcriptStageId: `${runId}:release-lock`,
    handlerName: "releaseRealInstallRunLockHandler",
    handlerContract: "real-run-lock-release",
  };
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    root,
    runId: "real-run-a",
    skipFlipChecklist: true,
  });
  const lockFile = path.join(lockRoot, "real-install.run.lock");
  const transactionLockFile = path.join(lockRoot, "real-run-a", "run.lock");

  const defaultPlan = buildRealInstallRunLockPlan(plan, {
    runId: "real-run-a",
    realRunLockRoot: lockRoot,
  });
  assert(defaultPlan.mode === "real-install-run-lock-plan", "real run lock plan should expose canonical mode");
  assert(defaultPlan.canAcquire === false, "real run lock should be blocked by default");
  assert(defaultPlan.willAcquire === false, "default real run lock must not write");
  assert(defaultPlan.localBlockers.includes("real-run-lock-disabled"), "default plan should require explicit lock enablement");
  assert(defaultPlan.runtimeGuarantees.willMutateSystem === false, "default plan must not mutate system");

  const blockedAcquire = await acquireRealInstallRunLock(plan, {
    runId: "real-run-a",
    realRunLockRoot: lockRoot,
  });
  assert(blockedAcquire.ok === false, "real run lock should not acquire by default");
  assert(blockedAcquire.acquired === false, "blocked acquire must not acquire");
  assert(await fileExists(lockFile) === false, "blocked acquire must not write global lock file");

  const enabledPlan = buildRealInstallRunLockPlan(plan, {
    runId: "real-run-a",
    realRunLockRoot: lockRoot,
    transactionLockFile,
    controlledRealRunLockEnabled: true,
  });
  assert(enabledPlan.canAcquire === true, "controlled real run lock should be acquirable even while executor gate remains blocked");
  assert(enabledPlan.gateBlockers.includes("real-executor-not-implemented"), "controlled lock plan should still expose executor blocker separately");
  assert(enabledPlan.runtimeGuarantees.willWriteRunLock === true, "controlled lock plan should declare lock write only");
  assert(enabledPlan.runtimeGuarantees.willDownload === false, "controlled lock plan must not download");
  assert(enabledPlan.runtimeGuarantees.willRunInstaller === false, "controlled lock plan must not run installer");
  assert(enabledPlan.runtimeGuarantees.willRunNpmInstall === false, "controlled lock plan must not run npm");
  assert(enabledPlan.runtimeGuarantees.willRepairPath === false, "controlled lock plan must not repair PATH");

  const acquired = await acquireRealInstallRunLock(plan, {
    runId: "real-run-a",
    realRunLockRoot: lockRoot,
    transactionLockFile,
    controlledRealRunLockEnabled: true,
  });
  assert(acquired.ok === true, "controlled real run lock should acquire");
  assert(acquired.reason === "real-run-lock-acquired", "first controlled acquire should report acquired");
  assert(acquired.lock.runId === "real-run-a", "acquired lock should preserve runId");
  assert(acquired.runtimeGuarantees.willWriteRunLock === true, "acquire should declare run lock write");
  assert(acquired.runtimeGuarantees.willMutateSystem === false, "acquire must not mutate system");
  assert(await fileExists(lockFile) === true, "controlled acquire should write global lock");
  assert(await fileExists(transactionLockFile) === true, "controlled acquire should write transaction lock");
  const lockPayload = await readJson(lockFile);
  assert(lockPayload.mode === "real-install-run-lock", "global lock should contain canonical lock payload");
  assert(lockPayload.controlledOnly === true, "global lock should mark controlled-only mode");
  assert(lockPayload.willMutateSystem === false, "global lock should declare no system mutation");
  assert((await readRealInstallRunLock(lockFile)).runId === "real-run-a", "readRealInstallRunLock should read current owner");

  const duplicate = await acquireRealInstallRunLock({
    ...plan,
    runId: "real-run-b",
  }, {
    runId: "real-run-b",
    realRunLockRoot: lockRoot,
    transactionLockFile: path.join(lockRoot, "real-run-b", "run.lock"),
    controlledRealRunLockEnabled: true,
  });
  assert(duplicate.ok === false, "duplicate controlled lock should be rejected");
  assert(duplicate.reason === "real-run-lock-already-held", "duplicate should report already held");
  assert(duplicate.existing?.runId === "real-run-a", "duplicate should expose existing owner");

  const wrongRelease = await releaseRealInstallRunLock({
    ...plan,
    runId: "real-run-b",
  }, {
    runId: "real-run-b",
    realRunLockRoot: lockRoot,
    transactionLockFile,
    controlledRealRunLockEnabled: true,
  });
  assert(wrongRelease.ok === false, "wrong runId release should be rejected");
  assert(wrongRelease.reason === "real-run-lock-owned-by-another-run", "wrong release should report owner mismatch");
  assert(await fileExists(lockFile) === true, "wrong release must keep global lock");

  const disabledRelease = await releaseRealInstallRunLock(plan, {
    runId: "real-run-a",
    realRunLockRoot: lockRoot,
    transactionLockFile,
  });
  assert(disabledRelease.ok === false, "release should be blocked without explicit controlled enablement");
  assert(disabledRelease.reason === "real-run-lock-release-disabled", "disabled release should report disabled");
  assert(await fileExists(lockFile) === true, "disabled release must keep global lock");

  const released = await releaseRealInstallRunLock(plan, {
    runId: "real-run-a",
    realRunLockRoot: lockRoot,
    transactionLockFile,
    controlledRealRunLockEnabled: true,
  });
  assert(released.ok === true, "owner release should succeed");
  assert(released.reason === "real-run-lock-released", "owner release should report released");
  assert(await fileExists(lockFile) === false, "owner release should remove global lock");
  assert(await fileExists(transactionLockFile) === false, "owner release should remove transaction lock");

  const stalePayload = {
    mode: "real-install-run-lock",
    runId: "stale-real-run",
    owner: "verify-real-run-lock",
    acquiredAt: new Date(Date.now() - 120_000).toISOString(),
    updatedAt: new Date(Date.now() - 120_000).toISOString(),
    ttlMs: 1_000,
    lockFile,
    globalLockFile: lockFile,
    transactionLockFile,
    controlledOnly: true,
    willMutateSystem: false,
  };
  await fs.mkdir(path.dirname(lockFile), { recursive: true });
  await fs.writeFile(lockFile, `${JSON.stringify(stalePayload, null, 2)}\n`, "utf8");
  assert(realInstallRunLockExpired(stalePayload, Date.now()) === true, "stale real lock helper should detect expired locks");
  const staleRecovered = await acquireRealInstallRunLock(plan, {
    runId: "real-run-after-stale",
    realRunLockRoot: lockRoot,
    transactionLockFile: path.join(lockRoot, "real-run-after-stale", "run.lock"),
    controlledRealRunLockEnabled: true,
  });
  assert(staleRecovered.ok === true, "controlled real run lock should recover stale lock");
  assert(staleRecovered.reason === "stale-real-run-lock-recovered", "stale recovery should report recovery");
  assert(staleRecovered.recoveredStaleLock === true, "stale recovery should expose recoveredStaleLock");
  assert((await readJson(lockFile)).runId === "real-run-after-stale", "stale recovery should replace lock owner");
  await releaseRealInstallRunLock({
    ...plan,
    runId: "real-run-after-stale",
  }, {
    runId: "real-run-after-stale",
    realRunLockRoot: lockRoot,
    transactionLockFile: path.join(lockRoot, "real-run-after-stale", "run.lock"),
    controlledRealRunLockEnabled: true,
  });

  const handlerContext = {
    plan,
    options: {
      runId: "real-run-handler",
      realRunLockRoot: lockRoot,
      transactionLockFile: path.join(lockRoot, "real-run-handler", "run.lock"),
      controlledRealRunLockEnabled: true,
    },
  };
  const handlerAcquire = await runRealInstallExecutorHandler(lockStage("real-run-handler"), handlerContext);
  assert(handlerAcquire.ok === true, "lock handler should acquire in controlled mode");
  assert(handlerAcquire.reason === "real-run-lock-acquired", "lock handler should report controlled acquire");
  assert(handlerAcquire.runtimeGuarantees.willWriteRunLock === true, "lock handler should declare lock write");
  assert(handlerAcquire.runtimeGuarantees.willMutateSystem === false, "lock handler must not mutate system");
  const handlerRelease = await runRealInstallExecutorHandler(releaseStage("real-run-handler"), handlerContext);
  assert(handlerRelease.ok === true, "release handler should release in controlled mode");
  assert(["real-run-lock-released", "real-run-lock-not-present"].includes(handlerRelease.reason), "release handler should report release or no lock");
  assert(handlerRelease.runtimeGuarantees.willMutateSystem === false, "release handler must not mutate system");

  for (const marker of ["installer.marker", "npm.marker", "path-repair.marker", "download.marker"]) {
    assert(await fileExists(path.join(runtimeDir, marker)) === false, `controlled real run lock must not create ${marker}`);
  }

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS controlled real run lock verified");
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
