const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildGuardedRealCommandLogPreparationPlan,
  buildGuardedRealCommandRunnerPreflightPlan,
  buildGuardedRealCommandSpawnGate,
  buildGuardedRealCommandSpawnGatePlan,
  buildRealInstallBlockedSnapshot,
  buildRealInstallExecutionPlan,
  isPathInside,
  prepareGuardedRealCommandRunnerLogs,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-guarded-real-command-spawn-gate");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  await fsp.rm(runtimeDir, { recursive: true, force: true });
  await fsp.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    runId: "guarded-spawn-gate",
    freshEnvironmentCheckReady: true,
  });
  const preflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
    commandLogRoot,
    commandLogPreparationEnabled: true,
    runId: "guarded-spawn-gate",
  });
  const preparationPlan = buildGuardedRealCommandLogPreparationPlan(preflightPlan, {
    commandLogPreparationEnabled: true,
  });
  const defaultSpawnGatePlan = buildGuardedRealCommandSpawnGatePlan({
    ...plan,
    commandLogPreparationPlan: preparationPlan,
  });
  const blockedSnapshot = buildRealInstallBlockedSnapshot({
    ...plan,
    commandLogPreparationPlan: preparationPlan,
    commandSpawnGatePlan: defaultSpawnGatePlan,
  });

  assert(defaultSpawnGatePlan.mode === "guarded-real-command-spawn-gate-plan", "spawn gate plan should expose canonical mode");
  assert(defaultSpawnGatePlan.canSpawn === false && defaultSpawnGatePlan.willSpawn === false, "spawn gate plan must be non-spawning");
  assert(defaultSpawnGatePlan.willMutateSystem === false, "spawn gate plan must not mutate system");
  assert(defaultSpawnGatePlan.summary.rowCount === preparationPlan.summary.rowCount, "spawn gate should cover every preparation row");
  assert(defaultSpawnGatePlan.summary.allowlistedRowCount === defaultSpawnGatePlan.summary.rowCount, "spawn gate should preserve allowlisted rows");
  assert(defaultSpawnGatePlan.summary.blockerCount > 0, "spawn gate should list blockers");
  assert(defaultSpawnGatePlan.runtimeGuarantees.willRunInstaller === false, "spawn gate must not run installers");
  assert(defaultSpawnGatePlan.runtimeGuarantees.willRunNpmInstall === false, "spawn gate must not run npm");
  assert(defaultSpawnGatePlan.runtimeGuarantees.willRepairPath === false, "spawn gate must not repair PATH");
  assert(defaultSpawnGatePlan.runtimeGuarantees.willMutateSystem === false, "spawn gate must not mutate system");

  for (const row of defaultSpawnGatePlan.rows) {
    assert(row.mode === "guarded-real-command-spawn-gate", "each row should expose canonical mode");
    assert(row.canSpawn === false && row.willSpawn === false, "each spawn gate row must be non-spawning");
    assert(row.gates.commandLogsPrepared === false, "default spawn gate rows should require prepared logs");
    assert(row.blockers.includes("command-log-placeholders-not-prepared"), "default spawn gate should block unprepared logs");
    assert(row.blockers.includes("real-executor-not-implemented"), "default spawn gate should keep executor blocker");
    assert(row.blockers.includes("authorization-ticket-not-executable"), "default spawn gate should keep ticket blocker");
    assert(row.blockers.includes("manifest-gate-not-allowed"), "default spawn gate should keep manifest gate blocker");
    assert(row.executionAudit?.mode === "guarded-real-command-execution-audit", "spawn gate should expose execution audit");
    assert(row.executionAudit.canRunNow === false, "default execution audit should not allow running");
    assert(row.executionAudit.checks.some((check) => check.key === "desktop-one-click"), "execution audit should check desktop one-click origin");
    assert(row.executionAudit.checks.some((check) => check.key === "run-lock-held"), "execution audit should check run lock");
    assert(row.executionAudit.checks.some((check) => check.key === "fresh-environment-check"), "execution audit should check fresh environment check");
    assert(row.executionAudit.checks.some((check) => check.key === "authorization-ticket-executable"), "execution audit should check executable authorization ticket");
    assert(row.logs.mustExistBeforeSpawn === true, "spawn gate should require logs before spawn");
    assert(row.logs.afterSnapshotDeferred === true, "spawn gate should defer after snapshot until completion");
    assert(row.logs.resumeHintDeferred === true, "spawn gate should defer resume hint until retryable failure");
    assert(row.runtimeGuarantees.willMutateSystem === false, "spawn gate row should guarantee no mutation");
  }

  const installRow = preflightPlan.rows.find((row) => row.stage === "install");
  assert(installRow, "preflight should include an installer row");
  const prepared = await prepareGuardedRealCommandRunnerLogs(installRow, {
    commandLogPreparationEnabled: true,
  });
  assert(prepared.ok === true, "fixture command logs should prepare for spawn gate verification");
  assert(prepared.createdFiles.every((filePath) => isPathInside(commandLogRoot, filePath)), "prepared logs must stay inside command root");

  const stillBlocked = buildGuardedRealCommandSpawnGate(prepared, {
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
    postInstallVerifyReady: true,
    completionCheckReady: true,
    realCommandRunnerEnabled: true,
  });
  assert(stillBlocked.gates.commandLogsPrepared === true, "prepared spawn gate should recognize log placeholders");
  assert(stillBlocked.gates.runLockHeld === true, "prepared spawn gate should recognize run lock option");
  assert(stillBlocked.gates.freshEnvironmentCheckReady === true, "prepared spawn gate should recognize fresh check option");
  assert(stillBlocked.gates.adminUacApproved === true, "prepared spawn gate should recognize UAC approval option");
  assert(stillBlocked.gates.checksumPassed === true, "prepared spawn gate should recognize checksum option");
  assert(!stillBlocked.blockers.includes("command-log-placeholders-not-prepared"), "prepared spawn gate should clear log blocker");
  assert(!stillBlocked.blockers.includes("run-lock-not-held"), "prepared spawn gate should clear run lock blocker");
  assert(!stillBlocked.blockers.includes("fresh-environment-check-missing"), "prepared spawn gate should clear fresh check blocker");
  assert(!stillBlocked.blockers.includes("admin-uac-not-approved"), "prepared spawn gate should clear UAC blocker");
  assert(!stillBlocked.blockers.includes("checksum-not-passed"), "prepared spawn gate should clear checksum blocker");
  assert(stillBlocked.blockers.includes("real-executor-not-implemented"), "prepared spawn gate must still block until executor exists");
  assert(stillBlocked.executionAudit.mode === "guarded-real-command-execution-audit", "prepared spawn gate should expose execution audit");
  assert(stillBlocked.executionAudit.readyExceptExecutor === true, "prepared execution audit should be ready except executor");
  assert(stillBlocked.executionAudit.canRunNow === false, "prepared execution audit should still not run while executor is missing");
  assert(stillBlocked.executionAudit.failedChecks.length === 1, "prepared execution audit should have one failed check");
  assert(stillBlocked.executionAudit.failedChecks[0].key === "executor-implemented", "prepared execution audit should only fail executor implementation");
  assert(stillBlocked.canSpawn === false && stillBlocked.willSpawn === false, "prepared spawn gate must still not spawn");
  assert(stillBlocked.runtimeGuarantees.willMutateSystem === false, "prepared spawn gate must still not mutate");

  const verifyPreparation = preparationPlan.rows.find((row) => row.stage === "verify");
  assert(verifyPreparation, "preparation plan should include verify row");
  const verifyBlocked = buildGuardedRealCommandSpawnGate(verifyPreparation, {
    executorEnabled: true,
    userAuthorized: true,
    authorizationTicketExecutable: true,
    manifestGateAllowed: true,
    runLockHeld: true,
    freshEnvironmentCheckReady: true,
    desktopOneClick: true,
    commandLogsPrepared: true,
    previousMutationSucceeded: false,
  });
  assert(verifyBlocked.blockers.includes("previous-mutation-success-required"), "verify spawn gate should require successful installer/npm mutation first");
  assert(verifyBlocked.executionAudit.failedChecks.some((check) => check.key === "previous-mutation-success"), "verify execution audit should fail previous mutation success");
  assert(verifyBlocked.gates.pathRepairHandoffReady === true, "verify spawn gate should preserve PATH repair handoff readiness");

  assert(plan.commandSpawnGatePlan?.mode === "guarded-real-command-spawn-gate-plan", "real install plan should carry default spawn gate plan");
  assert(plan.commandSpawnGatePlan.summary.rowCount === plan.commandLogPreparationPlan.summary.rowCount, "plan spawn gate should cover preparation rows");
  assert(blockedSnapshot.commandSpawnGatePlan?.mode === "guarded-real-command-spawn-gate-plan", "blocked snapshot should preserve spawn gate plan");
  assert(blockedSnapshot.summary.commandSpawnGateRowCount === defaultSpawnGatePlan.summary.rowCount, "blocked snapshot should summarize spawn gate rows");
  assert(blockedSnapshot.summary.commandSpawnGateBlockerCount === defaultSpawnGatePlan.summary.blockerCount, "blocked snapshot should summarize spawn gate blockers");

  console.log("PASS guarded real command spawn gate verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
