const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildGuardedRealCommandRunnerPreflightPlan,
  buildGuardedRealCommandSpawnGate,
  buildRealInstallExecutionPlan,
  finalizeGuardedRealCommandRunnerLogs,
  guardedCommandResultDecision,
  isPathInside,
  prepareGuardedRealCommandRunnerLogs,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-guarded-real-command-result-finalization");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

async function prepareGateForRow(row, suffix) {
  const prepared = await prepareGuardedRealCommandRunnerLogs(row, {
    commandLogPreparationEnabled: true,
  });
  assert(prepared.ok === true, `${suffix} logs should prepare`);
  const gate = buildGuardedRealCommandSpawnGate(prepared, {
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
  assert(gate.gates.commandLogsPrepared === true, `${suffix} spawn gate should see prepared logs`);
  assert(gate.willSpawn === false, `${suffix} spawn gate must not spawn`);
  return gate;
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
    runId: "guarded-result-finalization",
    freshEnvironmentCheckReady: true,
  });
  const preflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
    commandLogRoot,
    commandLogPreparationEnabled: true,
    runId: "guarded-result-finalization",
  });
  const installRows = preflightPlan.rows.filter((row) => row.stage === "install");
  assert(installRows.length >= 2, "preflight should include at least two installer rows for success/failure paths");

  const successGate = await prepareGateForRow(installRows[0], "success");
  const disabled = await finalizeGuardedRealCommandRunnerLogs(successGate, { exitCode: 0, ok: true });
  assert(disabled.ok === false, "result finalization should be disabled by default");
  assert(disabled.reason === "command-result-finalization-disabled", "disabled finalization should report explicit blocker");
  assert(disabled.willSpawn === false && disabled.willMutateSystem === false, "disabled finalization must not spawn or mutate");

  const success = await finalizeGuardedRealCommandRunnerLogs(successGate, {
    exitCode: 0,
    stdoutBytes: 12,
    stderrBytes: 0,
    durationMs: 42,
  }, {
    commandResultFinalizationEnabled: true,
  });
  assert(success.ok === true, "success result finalization should succeed");
  assert(success.reason === "guarded-command-result-finalized", "success finalization should expose success reason");
  assert(success.resumeHintWritten === false, "success finalization should not write resume hint");
  assert(success.willSpawn === false && success.willMutateSystem === false, "success finalization must not spawn or mutate");
  assert(fs.existsSync(success.files.afterSnapshot), "success finalization should write after snapshot");
  assert(!fs.existsSync(successGate.logs.files.resumeHint), "success finalization should not create resume hint");
  assert(isPathInside(commandLogRoot, success.files.afterSnapshot), "success after snapshot should stay inside command log root");
  const successAfter = readJson(success.files.afterSnapshot);
  assert(successAfter.mode === "guarded-real-command-after-snapshot", "after snapshot should expose canonical mode");
  assert(successAfter.result.exitCode === 0, "after snapshot should record exit code");
  assert(successAfter.result.decision.action === "continue-to-verify", "after snapshot should record continue decision");
  const successEvents = fs.readFileSync(success.files.events, "utf8");
  assert(successEvents.includes('"state":"completed"'), "success events should record completed state");
  assert(successEvents.includes('"willSpawn":false'), "success events should preserve no-spawn guarantee");

  const failureRow = installRows.find((row) => row.sourcePriority === "primary") || installRows[0];
  const failureGate = await prepareGateForRow(failureRow, "failure");
  const decision = guardedCommandResultDecision({ exitCode: 1619 }, failureGate);
  assert(decision.ok === false, "fallback-triggering exit code should be failed");
  assert(decision.retryable === true, "fallback-triggering exit code should be retryable");
  assert(decision.decision.action === "try-fallback-source", "exit code 1619 should choose fallback action");
  const failure = await finalizeGuardedRealCommandRunnerLogs(failureGate, {
    exitCode: 1619,
    stdoutBytes: 4,
    stderrBytes: 99,
    durationMs: 100,
  }, {
    commandResultFinalizationEnabled: true,
  });
  assert(failure.ok === false, "failed command finalization should report failed result");
  assert(failure.reason === "guarded-command-result-finalized-failed", "failed finalization should expose failure reason");
  assert(failure.resumeHintWritten === true, "retryable failed finalization should write resume hint");
  assert(failure.willSpawn === false && failure.willMutateSystem === false, "failed finalization must not spawn or mutate");
  assert(fs.existsSync(failure.files.afterSnapshot), "failed finalization should write after snapshot");
  assert(fs.existsSync(failure.files.resumeHint), "retryable failure should write resume hint");
  assert(isPathInside(commandLogRoot, failure.files.resumeHint), "failure resume hint should stay inside command log root");
  const failureAfter = readJson(failure.files.afterSnapshot);
  assert(failureAfter.result.exitCode === 1619, "failed after snapshot should record exit code");
  assert(failureAfter.result.decision.action === "try-fallback-source", "failed after snapshot should record fallback decision");
  const resumeHint = readJson(failure.files.resumeHint);
  assert(resumeHint.mode === "guarded-real-command-resume-hint", "resume hint should expose canonical mode");
  assert(resumeHint.retryable === true, "resume hint should mark retryable failure");
  assert(resumeHint.action === "try-fallback-source", "resume hint should preserve fallback action");
  assert(resumeHint.nextSource === "fallback", "resume hint should point at fallback source");
  const failureEvents = fs.readFileSync(failure.files.events, "utf8");
  assert(failureEvents.includes('"state":"failed"'), "failure events should record failed state");
  assert(failureEvents.includes('"retryable":true'), "failure events should record retryability");

  const unsafeGate = {
    ...failureGate,
    logs: {
      ...failureGate.logs,
      files: {
        ...failureGate.logs.files,
        afterSnapshot: path.join(runtimeDir, "outside-after.json"),
      },
    },
  };
  const unsafe = await finalizeGuardedRealCommandRunnerLogs(unsafeGate, { exitCode: 0 }, {
    commandResultFinalizationEnabled: true,
  });
  assert(unsafe.ok === false, "finalization should reject paths outside command log root");
  assert(unsafe.reason === "command-result-log-path-outside-root", "unsafe finalization should report path boundary blocker");

  console.log("PASS guarded real command result finalization verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
