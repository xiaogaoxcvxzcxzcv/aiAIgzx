const fs = require("node:fs/promises");
const path = require("node:path");

const {
  acquireFixtureRunLock,
  buildFixtureRunLockPlan,
  buildInstallCapabilities,
  releaseFixtureRunLock,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime", "verify-run-lock-contract");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const capabilities = buildInstallCapabilities({ realInstallEnabled: false, items: [] });
  assert(capabilities.realInstallRunLock?.mode === "real-install-run-lock-plan", "install capabilities should expose real run lock plan");
  assert(capabilities.realInstallRunLock.canAcquire === false, "real run lock plan should fail closed");
  assert(capabilities.fixtureRunLock?.mode === "fixture-run-lock-contract", "install capabilities should expose fixture run lock contract");
  assert(capabilities.fixtureRunLock.enabledByDefault === false, "fixture run lock should be disabled by default");
  assert(capabilities.fixtureRunLock.requiresExplicitEnablement === true, "fixture run lock should require explicit enablement");
  assert(capabilities.fixtureRunLock.canMutateSystem === false, "fixture run lock must not mutate the system");
  assert(JSON.stringify(capabilities.fixtureRunLock.allowedStages) === JSON.stringify(["plan", "acquire", "reject-duplicate", "release", "recover-stale"]), "fixture run lock should expose ordered lock stages");

  const fixtureRoot = path.join(runtimeDir, "fixture-root");
  await fs.mkdir(fixtureRoot, { recursive: true });
  const lockFile = path.join(fixtureRoot, "run.lock");
  const lock = {
    runId: "run-a",
    owner: "verify-run-lock",
    lockFile: "run.lock",
    ttlMs: 60_000,
  };

  const blockedPlan = buildFixtureRunLockPlan(lock, { fixtureRoot });
  assert(blockedPlan.canAcquire === false, "fixture run lock should be blocked by default");
  assert(blockedPlan.blockers.includes("run-lock: fixture lock disabled"), "fixture run lock should require explicit enablement");

  const blockedAcquire = await acquireFixtureRunLock(lock, { fixtureRoot });
  assert(blockedAcquire.ok === false, "fixture run lock should not acquire by default");
  assert(blockedAcquire.acquired === false && blockedAcquire.willAcquire === false, "blocked fixture run lock must not acquire");
  assert(await fileExists(lockFile) === false, "blocked fixture run lock must not write lock file");

  const outsidePlan = buildFixtureRunLockPlan({
    ...lock,
    lockFile: path.join(runtimeDir, "outside.lock"),
  }, {
    fixtureRoot,
    fixtureRunLockEnabled: true,
  });
  assert(outsidePlan.canAcquire === false, "fixture run lock should reject lock path outside fixture root");
  assert(outsidePlan.blockers.includes("run-lock: lock file must be inside fixture root"), "outside lock file should hit boundary blocker");

  const acquired = await acquireFixtureRunLock(lock, {
    fixtureRoot,
    fixtureRunLockEnabled: true,
  });
  assert(acquired.ok === true, "enabled fixture run lock should acquire");
  assert(acquired.reason === "run-lock-acquired", "first fixture lock acquire should report acquired");
  assert(acquired.lock.runId === "run-a", "acquired fixture lock should preserve run id");
  assert(await fileExists(lockFile) === true, "enabled fixture run lock should write lock file");
  const lockPayload = await readJson(lockFile);
  assert(lockPayload.runId === "run-a" && lockPayload.fixtureOnly === true, "lock file should contain fixture-only run metadata");

  const duplicate = await acquireFixtureRunLock({
    ...lock,
    runId: "run-b",
  }, {
    fixtureRoot,
    fixtureRunLockEnabled: true,
  });
  assert(duplicate.ok === false, "duplicate fixture run lock should be rejected");
  assert(duplicate.reason === "run-lock-already-held", "duplicate fixture run lock should report already held");
  assert(duplicate.existing?.runId === "run-a", "duplicate fixture run lock should expose existing owner");

  const wrongRelease = await releaseFixtureRunLock({
    ...lock,
    runId: "run-b",
  }, {
    fixtureRoot,
    fixtureRunLockEnabled: true,
  });
  assert(wrongRelease.ok === false, "fixture run lock should reject release from another run");
  assert(wrongRelease.reason === "run-lock-owned-by-another-run", "wrong owner release should report owner mismatch");
  assert(await fileExists(lockFile) === true, "wrong owner release must keep lock file");

  const released = await releaseFixtureRunLock(lock, {
    fixtureRoot,
    fixtureRunLockEnabled: true,
  });
  assert(released.ok === true, "fixture run lock owner should release lock");
  assert(released.reason === "run-lock-released", "fixture run lock release should report released");
  assert(await fileExists(lockFile) === false, "released fixture run lock should remove lock file");

  const reacquired = await acquireFixtureRunLock({
    ...lock,
    runId: "run-c",
  }, {
    fixtureRoot,
    fixtureRunLockEnabled: true,
  });
  assert(reacquired.ok === true && reacquired.lock.runId === "run-c", "fixture run lock should reacquire after release");
  await releaseFixtureRunLock({
    ...lock,
    runId: "run-c",
  }, {
    fixtureRoot,
    fixtureRunLockEnabled: true,
  });

  const stalePayload = {
    mode: "fixture-run-lock",
    runId: "stale-run",
    owner: "verify-run-lock",
    acquiredAt: new Date(Date.now() - 120_000).toISOString(),
    updatedAt: new Date(Date.now() - 120_000).toISOString(),
    ttlMs: 1_000,
    lockFile,
    fixtureOnly: true,
  };
  await fs.writeFile(lockFile, `${JSON.stringify(stalePayload, null, 2)}\n`, "utf8");
  const staleRecovered = await acquireFixtureRunLock({
    ...lock,
    runId: "run-after-stale",
    ttlMs: 60_000,
  }, {
    fixtureRoot,
    fixtureRunLockEnabled: true,
  });
  assert(staleRecovered.ok === true, "fixture run lock should recover stale locks");
  assert(staleRecovered.reason === "stale-run-lock-recovered", "stale lock recovery should report recovery");
  assert(staleRecovered.recoveredStaleLock === true, "stale lock recovery should expose recoveredStaleLock");
  const recoveredPayload = await readJson(lockFile);
  assert(recoveredPayload.runId === "run-after-stale", "stale lock recovery should replace lock owner");

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS run lock contract fixture verified");
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
