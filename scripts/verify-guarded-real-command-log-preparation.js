const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildGuardedRealCommandLogPreparation,
  buildGuardedRealCommandLogPreparationPlan,
  buildGuardedRealCommandRunnerPreflight,
  buildGuardedRealCommandRunnerPreflightPlan,
  buildRealInstallBlockedSnapshot,
  buildRealInstallExecutionPlan,
  isPathInside,
  prepareGuardedRealCommandRunnerLogs,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-guarded-real-command-log-preparation");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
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
    runId: "guarded-log-preparation",
    freshEnvironmentCheckReady: true,
  });
  const preflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
    commandLogRoot,
    runId: "guarded-log-preparation",
  });
  const preparationPlan = buildGuardedRealCommandLogPreparationPlan(preflightPlan);
  const enabledPreflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
    commandLogRoot,
    commandLogPreparationEnabled: true,
    runId: "guarded-log-preparation",
  });
  const enabledPreparationPlan = buildGuardedRealCommandLogPreparationPlan(enabledPreflightPlan, {
    commandLogPreparationEnabled: true,
  });
  const blockedSnapshot = buildRealInstallBlockedSnapshot({
    ...plan,
    commandRunnerPreflightPlan: enabledPreflightPlan,
    commandLogPreparationPlan: enabledPreparationPlan,
    commandLogPreparationEnabled: true,
  });

  assert(preparationPlan.mode === "guarded-real-command-log-preparation-plan", "preparation plan should expose canonical mode");
  assert(preparationPlan.canPrepare === false && preparationPlan.willPrepare === false, "preparation plan should be blocked by default");
  assert(preparationPlan.summary.rowCount === preflightPlan.summary.rowCount, "preparation plan should cover every preflight row");
  assert(preparationPlan.summary.blockedRowCount === preparationPlan.summary.rowCount, "default preparation rows should stay blocked");
  assert(preparationPlan.rows.every((row) => row.blockers.includes("command-log-preparation-disabled")), "default preparation should require explicit enablement");
  assert(preparationPlan.runtimeGuarantees.willRunInstaller === false, "default preparation must not run installers");
  assert(preparationPlan.runtimeGuarantees.willRunNpmInstall === false, "default preparation must not run npm");
  assert(preparationPlan.runtimeGuarantees.willMutateSystem === false, "default preparation must not mutate system");
  assert(!fs.existsSync(commandLogRoot), "default preparation planning must not create log root");

  assert(enabledPreparationPlan.canPrepare === true, "enabled preparation plan should be ready when preflight rows are log-ready");
  assert(enabledPreparationPlan.willPrepare === false, "enabled preparation plan should still not write until explicitly called");
  assert(enabledPreparationPlan.summary.readyRowCount === enabledPreparationPlan.summary.rowCount, "enabled preparation should make every row ready");
  assert(enabledPreparationPlan.summary.placeholderFileCount === enabledPreparationPlan.summary.rowCount * 4, "enabled preparation should plan four placeholder files per row");
  assert(enabledPreparationPlan.rows.every((row) => row.logs.createsAfterSnapshot === false), "enabled preparation must not plan early after snapshots");
  assert(enabledPreparationPlan.rows.every((row) => row.logs.createsResumeHint === false), "enabled preparation must not plan early resume hints");
  assert(!fs.existsSync(commandLogRoot), "enabled preparation planning alone must not create files");

  const firstRow = enabledPreflightPlan.rows[0];
  const disabledResult = await prepareGuardedRealCommandRunnerLogs(firstRow);
  assert(disabledResult.ok === false, "log preparation call should be blocked without explicit enablement");
  assert(disabledResult.reason === "command-log-preparation-disabled", "disabled preparation should report explicit blocker");
  assert(disabledResult.willSpawn === false && disabledResult.willMutateSystem === false, "disabled preparation must not spawn or mutate");

  const prepared = await prepareGuardedRealCommandRunnerLogs(firstRow, {
    commandLogPreparationEnabled: true,
  });
  assert(prepared.ok === true, "enabled command log preparation should succeed");
  assert(prepared.reason === "guarded-command-log-prepared", "enabled command log preparation should report prepared reason");
  assert(prepared.willExecute === false && prepared.willSpawn === false, "enabled command log preparation must not spawn");
  assert(prepared.runtimeGuarantees.willRunInstaller === false, "enabled command log preparation must not run installers");
  assert(prepared.runtimeGuarantees.willRunNpmInstall === false, "enabled command log preparation must not run npm");
  assert(prepared.runtimeGuarantees.willRepairPath === false, "enabled command log preparation must not repair PATH");
  assert(prepared.runtimeGuarantees.willMutateSystem === false, "enabled command log preparation must not mutate the system");
  assert(prepared.runtimeGuarantees.willWriteCommandLogPlaceholders === true, "enabled command log preparation should report placeholder writes only");
  assert(prepared.createdFiles.length === 4, "enabled command log preparation should create exactly four files");
  assert(prepared.createdFiles.every((filePath) => isPathInside(commandLogRoot, filePath)), "created command log files must stay inside command log root");

  const files = prepared.plan.logs.files;
  assert(fs.existsSync(files.beforeSnapshot), "before snapshot should be created");
  assert(fs.existsSync(files.stdout), "stdout placeholder should be created");
  assert(fs.existsSync(files.stderr), "stderr placeholder should be created");
  assert(fs.existsSync(files.events), "events log should be created");
  assert(!fs.existsSync(files.afterSnapshot), "after snapshot must not be created before command completion");
  assert(!fs.existsSync(files.resumeHint), "resume hint must not be created before retryable failure");
  assert(fs.readFileSync(files.stdout, "utf8") === "", "stdout placeholder should start empty");
  assert(fs.readFileSync(files.stderr, "utf8") === "", "stderr placeholder should start empty");
  const beforeSnapshot = readJson(files.beforeSnapshot);
  assert(beforeSnapshot.mode === "guarded-real-command-before-snapshot", "before snapshot should expose canonical mode");
  assert(beforeSnapshot.preparationMode === "controlled-command-log-preparation", "before snapshot should mark controlled preparation");
  assert(beforeSnapshot.itemId === firstRow.itemId, "before snapshot should bind item id");
  assert(beforeSnapshot.stage === firstRow.stage, "before snapshot should bind stage");
  const eventText = fs.readFileSync(files.events, "utf8");
  assert(eventText.includes('"state":"prepared"'), "events log should include prepared event");
  assert(eventText.includes('"willSpawn":false'), "events log should preserve no-spawn guarantee");
  assert(eventText.includes('"willMutateSystem":false'), "events log should preserve no-mutation guarantee");

  const oddRow = buildGuardedRealCommandRunnerPreflight(plan.commandExecutionBoundaryPlan.rows[0], {
    commandLogRoot: path.join(runtimeDir, "safe-root"),
    commandLogPreparationEnabled: true,
    runId: "..\\odd-run",
  });
  const oddPlan = buildGuardedRealCommandLogPreparation(oddRow, {
    commandLogPreparationEnabled: true,
  });
  assert(oddPlan.canPrepare === true, "sanitized odd run id should still prepare inside root");
  assert(Object.values(oddPlan.logs.files).filter(Boolean).every((filePath) => isPathInside(path.join(runtimeDir, "safe-root"), filePath)), "odd run id log paths must stay inside root");

  assert(plan.commandLogPreparationPlan?.mode === "guarded-real-command-log-preparation-plan", "real install plan should carry default command log preparation plan");
  assert(plan.commandLogPreparationPlan.canPrepare === false, "default real install plan should keep command log preparation disabled");
  assert(blockedSnapshot.commandLogPreparationPlan?.mode === "guarded-real-command-log-preparation-plan", "blocked snapshot should preserve command log preparation plan");
  assert(blockedSnapshot.summary.commandLogPreparationRowCount === enabledPreparationPlan.summary.rowCount, "blocked snapshot should summarize preparation rows");
  assert(blockedSnapshot.summary.commandLogPreparationReadyRowCount === enabledPreparationPlan.summary.readyRowCount, "blocked snapshot should summarize ready preparation rows");
  assert(blockedSnapshot.summary.commandLogPreparationBlockerCount === enabledPreparationPlan.summary.blockerCount, "blocked snapshot should summarize preparation blockers");

  console.log("PASS guarded real command log preparation verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
