const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildGuardedRealCommandRunnerPlan,
  buildGuardedRealCommandRunnerPreflightPlan,
  buildGuardedRealCommandSpawnGate,
  buildRealInstallExecutionPlan,
  prepareGuardedRealCommandRunnerLogs,
  runGuardedRealCommandRunner,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-guarded-real-command-runner-fail-closed");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isInside(parent, child) {
  const relativePath = path.relative(path.resolve(parent), path.resolve(child));
  return relativePath === "" || (relativePath && !relativePath.startsWith("..") && !path.isAbsolute(relativePath));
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
    runId: "guarded-real-runner",
    freshEnvironmentCheckReady: true,
  });
  const preflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
    commandLogRoot,
    commandLogPreparationEnabled: true,
    runId: "guarded-real-runner",
  });
  const installRow = preflightPlan.rows.find((row) => row.stage === "install" && row.sourcePriority === "primary");
  assert(installRow, "preflight should include a primary installer row");
  const prepared = await prepareGuardedRealCommandRunnerLogs(installRow, {
    commandLogPreparationEnabled: true,
  });
  assert(prepared.ok === true, "logs should prepare for real runner shell verification");
  const spawnGate = buildGuardedRealCommandSpawnGate(prepared, {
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
  });
  assert(spawnGate.gates.commandLogsPrepared === true, "spawn gate should see prepared logs");
  assert(spawnGate.blockers.length === 0, "spawn gate should clear desktop one-click gates when all runtime evidence is present");

  const defaultPlan = buildGuardedRealCommandRunnerPlan(spawnGate);
  assert(defaultPlan.mode === "guarded-real-command-runner-plan", "real runner plan should expose canonical mode");
  assert(defaultPlan.executorImplemented === true, "real runner plan should report implemented executor");
  assert(defaultPlan.canRun === false && defaultPlan.willSpawn === false, "real runner plan must be fail-closed");
  assert(defaultPlan.blockers.includes("real-command-runner-disabled"), "real runner plan should be disabled by default");
  assert(defaultPlan.allowlist.allowed === true, "real runner plan should repeat allowlist check");
  assert(defaultPlan.logsReady === true, "real runner plan should require prepared logs");
  assert(defaultPlan.spawnGateClearedForRunner === true, "real runner plan should recognize final gate is clear");
  assert(defaultPlan.executionAudit?.mode === "guarded-real-command-execution-audit", "real runner plan should expose execution audit");
  assert(defaultPlan.executionAudit.executorImplemented === true, "default real runner audit should report implemented executor");
  assert(defaultPlan.executionAudit.readyExceptExecutor === false, "default real runner audit should still require explicit runner enablement");
  assert(defaultPlan.executionAudit.canRunNow === false, "real runner audit should not allow running while runner is disabled");
  assert(defaultPlan.executionAudit.failedChecks.some((check) => check.key === "runner-enabled"), "default real runner audit should fail explicit runner enablement");
  assert(defaultPlan.executionAudit.checks.some((check) => check.key === "checksum-passed"), "real runner audit should include checksum gate");
  assert(defaultPlan.executionAudit.checks.some((check) => check.key === "admin-uac-approved"), "real runner audit should include UAC approval gate");
  assert(defaultPlan.spawnPlan?.mode === "guarded-real-command-spawn-plan", "real runner plan should include future spawn plan");
  assert(defaultPlan.spawnPlan.shell === false, "real runner spawn plan should force shell false");
  assert(defaultPlan.spawnPlan.windowsHide === true, "real runner spawn plan should hide background process windows");
  assert(defaultPlan.spawnPlan.detached === false, "real runner spawn plan should not detach child process");
  assert(defaultPlan.spawnPlan.stdioPlan.stdoutFile === spawnGate.logs.files.stdout, "real runner spawn plan should stream stdout to prepared log");
  assert(defaultPlan.spawnPlan.stdioPlan.stderrFile === spawnGate.logs.files.stderr, "real runner spawn plan should stream stderr to prepared log");
  assert(defaultPlan.spawnPlan.stdioPlan.eventsFile === spawnGate.logs.files.events, "real runner spawn plan should stream events to prepared log");
  assert(defaultPlan.spawnPlan.finalizationPlan.afterSnapshot === spawnGate.logs.files.afterSnapshot, "real runner finalization plan should use spawn gate after snapshot");
  assert(defaultPlan.spawnPlan.finalizationPlan.resumeHint === spawnGate.logs.files.resumeHint, "real runner finalization plan should use spawn gate resume hint");
  assert(defaultPlan.spawnPlan.finalizationPlan.pathsInsideRoot === true, "real runner finalization paths should stay inside log root");
  assert(isInside(commandLogRoot, defaultPlan.spawnPlan.finalizationPlan.afterSnapshot), "after snapshot should be inside command log root");
  assert(isInside(commandLogRoot, defaultPlan.spawnPlan.finalizationPlan.resumeHint), "resume hint should be inside command log root");
  assert(defaultPlan.spawnPlan.timeoutMs > 0 && defaultPlan.spawnPlan.timeoutMs <= 30 * 60 * 1000, "real runner timeout should stay bounded");
  assert(defaultPlan.spawnPlan.killPolicy.onTimeout === "kill-child-process", "real runner should define timeout kill policy");
  assert(defaultPlan.spawnPlan.envPlan.inheritMode === "allowlist", "real runner env plan should use allowlist inheritance");
  assert(defaultPlan.spawnPlan.envPlan.stripsSensitiveKeys === true, "real runner env plan should strip sensitive env keys");
  assert(defaultPlan.spawnPlan.exitCodePolicy?.kind, "real runner spawn plan should carry exit code policy");
  assert(defaultPlan.spawnPlan.handoffPlan.success === "post-install-verify", "installer runner success should hand off to post-install verify");
  assert(defaultPlan.spawnPlan.handoffPlan.verifyMustPassBeforeNextItem === true, "runner handoff should require verify before next item");
  assert(defaultPlan.spawnPlan.mutationScope.willMutateSystem === true, "real runner mutation scope should identify install stages as mutating when authorized");
  assert(defaultPlan.spawnPlan.sourceAttempt.itemId === spawnGate.itemId, "real runner source attempt should preserve item id");
  assert(defaultPlan.spawnPlan.sourceAttempt.sourcePriority === "primary", "real runner source attempt should preserve source priority");
  assert(defaultPlan.runtimeGuarantees.willRunInstaller === false, "real runner plan must not run installers");
  assert(defaultPlan.runtimeGuarantees.willRunNpmInstall === false, "real runner plan must not run npm");
  assert(defaultPlan.runtimeGuarantees.willRepairPath === false, "real runner plan must not repair PATH");
  assert(defaultPlan.runtimeGuarantees.willMutateSystem === false, "real runner plan must not mutate system");

  const runResult = await runGuardedRealCommandRunner(spawnGate, {
    realCommandRunnerEnabled: false,
  });
  assert(runResult.ok === false, "real runner shell should not run while local runner gate is closed");
  assert(runResult.reason === "real-command-runner-disabled", "real runner shell should report runner gate blocker");
  assert(runResult.willSpawn === false && runResult.willMutateSystem === false, "real runner shell must not spawn or mutate");
  assert(!fs.existsSync(spawnGate.logs.files.afterSnapshot), "real runner shell must not finalize after snapshot");
  assert(!fs.existsSync(spawnGate.logs.files.resumeHint), "real runner shell must not write resume hint");
  const eventsText = fs.readFileSync(spawnGate.logs.files.events, "utf8");
  assert(!eventsText.includes("spawn-started"), "real runner shell must not write spawn-started event");
  assert(!eventsText.includes("spawn-exited"), "real runner shell must not write spawn-exited event");
  assert(!eventsText.includes("guarded-real-command-result-finalization"), "real runner shell must not finalize events while blocked");

  const unsafeGate = {
    ...spawnGate,
    command: "powershell.exe",
    commandKind: "powershell",
  };
  const unsafePlan = buildGuardedRealCommandRunnerPlan(unsafeGate, {
    realCommandRunnerEnabled: true,
  });
  assert(unsafePlan.blockers.some((blocker) => blocker.startsWith("real-command-runner-allowlist:")), "real runner plan should repeat and enforce allowlist");
  assert(unsafePlan.canRun === false && unsafePlan.willSpawn === false, "unsafe real runner plan must not spawn");

  const sidecarSource = fs.readFileSync(path.join(root, "sidecar-src", "dev-sidecar.js"), "utf8");
  assert(sidecarSource.includes("function runGuardedRealCommandProcess"), "sidecar should include the future guarded real command process helper");
  assert(sidecarSource.includes("state: \"spawn-started\""), "real runner should have a future spawn-started event path");
  assert(sidecarSource.includes("state: \"spawn-exited\""), "real runner should have a future spawn-exited event path");
  assert(sidecarSource.includes("commandResultFinalizationEnabled: true"), "real runner should have a future finalizer handoff path");
  const runnerBody = sidecarSource.slice(
    sidecarSource.indexOf("async function runGuardedRealCommandRunner"),
    sidecarSource.indexOf("function realInstallExecutionOptionsFromPayload"),
  );
  assert(runnerBody.includes("if (plan.canRun === true)"), "real runner must gate process execution behind plan.canRun");
  assert(runResult.plan.canRun === false, "current real runner plan must keep the process helper unreachable");

  console.log("PASS guarded real command runner fail-closed verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
