const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildGuardedRealCommandRunnerPreflight,
  buildGuardedRealCommandRunnerPreflightPlan,
  buildRealInstallBlockedSnapshot,
  buildRealInstallExecutionPlan,
  isPathInside,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-guarded-real-command-runner-preflight");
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
    runId: "guarded-runner-preflight",
    freshEnvironmentCheckReady: true,
  });
  const preflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
    commandLogRoot,
    runId: "guarded-runner-preflight",
  });
  const blockedSnapshot = buildRealInstallBlockedSnapshot({
    ...plan,
    commandRunnerPreflightPlan: preflightPlan,
  });

  assert(preflightPlan.mode === "guarded-real-command-runner-preflight-plan", "preflight plan should expose canonical mode");
  assert(preflightPlan.canExecute === false && preflightPlan.willExecute === false, "preflight plan should be non-executing");
  assert(preflightPlan.willSpawn === false, "preflight plan must not spawn commands");
  assert(preflightPlan.willMutateSystem === false, "preflight plan must not mutate system");
  assert(preflightPlan.commandLogRoot === commandLogRoot, "preflight plan should preserve command log root");
  assert(preflightPlan.summary.rowCount === plan.commandExecutionBoundaryPlan.summary.rowCount, "preflight should cover every command boundary row");
  assert(preflightPlan.summary.allowlistedRowCount === preflightPlan.summary.rowCount, "manifest command rows should pass allowlist shape checks");
  assert(preflightPlan.summary.logReadyRowCount === preflightPlan.summary.rowCount, "log paths should be planned inside the command log root");
  assert(preflightPlan.summary.adminOrUacRowCount >= 1, "preflight should flag admin/UAC-sensitive installer rows");
  assert(preflightPlan.summary.blockedRowCount === preflightPlan.summary.rowCount, "preflight should keep every row blocked");
  assert(preflightPlan.summary.blockerCount > 0, "preflight should list blockers");
  assert(preflightPlan.runtimeGuarantees.willRunInstaller === false, "preflight must not run installers");
  assert(preflightPlan.runtimeGuarantees.willRunNpmInstall === false, "preflight must not run npm");
  assert(preflightPlan.runtimeGuarantees.willWriteInstallLogs === false, "preflight must not write real logs");
  assert(preflightPlan.runtimeGuarantees.willMutateSystem === false, "preflight must not mutate system");
  for (const work of [
    "turn log preflight into controlled log file creation",
    "enforce allowlist immediately before spawn",
    "wire admin/UAC prompt and 1602 cancellation handling",
    "handoff to post-install verify and PATH repair contracts",
  ]) {
    assert(preflightPlan.nextRequiredWork.includes(work), `preflight next work should include ${work}`);
  }

  for (const row of preflightPlan.rows) {
    assert(row.mode === "guarded-real-command-runner-preflight", "each row should expose canonical mode");
    assert(row.canExecute === false && row.willExecute === false && row.willSpawn === false, "each row should be non-executing");
    assert(row.logs.requiredBeforeMutation === true, "each row should require logs before mutation");
    assert(row.logs.pathsInsideRoot === true, "each row log paths should stay inside root");
    assert(row.logs.canPrepare === false, "log preparation should remain disabled by default");
    assert(row.blockers.includes("real-executor-not-implemented"), "each row should keep real executor blocker");
    assert(row.blockers.includes("authorization-ticket-not-executable"), "each row should keep ticket blocker");
    assert(row.blockers.some((blocker) => blocker === "command-log-preparation-disabled"), "each row should keep log preparation disabled");
    assert(row.runtimeGuarantees.willMutateSystem === false, "row should guarantee no mutation");
    for (const filePath of Object.values(row.logs.files).filter(Boolean)) {
      assert(isPathInside(commandLogRoot, filePath), "planned log file should stay inside command root");
      assert(!fs.existsSync(filePath), "preflight must not create log files");
    }
  }

  const installerRows = preflightPlan.rows.filter((row) => row.stage === "install");
  const npmRows = preflightPlan.rows.filter((row) => row.stage === "npm-install");
  const verifyRows = preflightPlan.rows.filter((row) => row.stage === "verify");
  assert(installerRows.length >= 1, "preflight should include installer rows");
  assert(installerRows.every((row) => row.allowlist.policy === "msi-msiexec-silent-only" || row.allowlist.policy === "pinned-exe-silent-only"), "installer preflight should use installer allowlist");
  assert(installerRows.every((row) => row.adminUac.required === true), "installer preflight should require admin/UAC where manifest says so");
  assert(installerRows.every((row) => row.adminUac.noBackgroundElevation === true), "installer preflight should block background elevation");
  assert(installerRows.every((row) => row.adminUac.userCancellationExitCode === 1602), "installer preflight should preserve user cancellation code");
  assert(installerRows.every((row) => row.adminUac.cancellationRequiresNewTicket === true), "installer cancellation should require new ticket");
  assert(installerRows.every((row) => row.handoffs.pathRepairReady === false), "installer preflight should keep PATH repair handoff blocked");

  assert(npmRows.length >= 1, "preflight should include npm rows");
  assert(npmRows.every((row) => row.allowlist.policy === "npm-global-pinned-package-registry-integrity"), "npm preflight should use pinned npm allowlist");
  assert(npmRows.every((row) => row.packageSpec.includes("@")), "npm preflight should carry pinned package spec");
  assert(npmRows.every((row) => row.handoffs.postInstallVerifyReady === true), "npm preflight should hand off to post-install verify");
  assert(npmRows.every((row) => row.handoffs.pathRepairReady === false), "npm preflight should keep PATH repair handoff blocked");

  assert(verifyRows.length >= 1, "preflight should include verify rows");
  assert(verifyRows.every((row) => row.allowlist.policy === "post-install-verify-read-only"), "verify preflight should be read-only");
  assert(verifyRows.every((row) => row.handoffs.completionCheckRequired === true), "verify preflight should preserve completion check requirement");

  const unsafe = buildGuardedRealCommandRunnerPreflight(plan.commandExecutionBoundaryPlan.rows[0], {
    commandLogRoot: path.join(runtimeDir, "safe-root"),
    runId: "..\\bad-run",
  });
  assert(unsafe.logs.pathsInsideRoot === true, "safe file names should keep even odd run ids inside the root");
  assert(Object.values(unsafe.logs.files).filter(Boolean).every((filePath) => isPathInside(path.join(runtimeDir, "safe-root"), filePath)), "sanitized unsafe run id should not escape root");

  const noRoot = buildGuardedRealCommandRunnerPreflight(plan.commandExecutionBoundaryPlan.rows[0], {});
  assert(noRoot.blockers.includes("command-log-root-missing"), "preflight should require command log root");
  assert(noRoot.blockers.includes("command-log-path-outside-root"), "preflight without root should not trust paths");

  assert(plan.commandRunnerPreflightPlan?.mode === "guarded-real-command-runner-preflight-plan", "real install plan should carry default runner preflight plan");
  assert(plan.commandRunnerPreflightPlan.summary.rowCount === plan.commandExecutionBoundaryPlan.summary.rowCount, "plan preflight should cover command boundary rows");
  assert(blockedSnapshot.commandRunnerPreflightPlan?.mode === "guarded-real-command-runner-preflight-plan", "blocked snapshot should preserve runner preflight plan");
  assert(blockedSnapshot.summary.commandRunnerPreflightRowCount === preflightPlan.summary.rowCount, "blocked snapshot should summarize preflight rows");
  assert(blockedSnapshot.summary.commandRunnerPreflightBlockerCount === preflightPlan.summary.blockerCount, "blocked snapshot should summarize preflight blockers");

  console.log("PASS guarded real command runner preflight verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
