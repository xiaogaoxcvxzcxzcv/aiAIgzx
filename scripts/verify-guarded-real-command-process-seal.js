const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildGuardedRealCommandProcessSeal,
  buildGuardedRealCommandRunnerPlan,
  buildGuardedRealCommandRunnerPreflightPlan,
  buildGuardedRealCommandSpawnGate,
  buildRealInstallExecutionPlan,
  prepareGuardedRealCommandRunnerLogs,
  runGuardedRealCommandRunner,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-guarded-real-command-process-seal");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function blockerSet(seal) {
  return new Set(seal.blockers || []);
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
    runId: "guarded-process-seal",
    freshEnvironmentCheckReady: true,
  });
  const preflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
    commandLogRoot,
    commandLogPreparationEnabled: true,
    runId: "guarded-process-seal",
  });
  const installRow = preflightPlan.rows.find((row) => row.stage === "install" && row.sourcePriority === "primary");
  assert(installRow, "preflight should include a primary installer row");
  const prepared = await prepareGuardedRealCommandRunnerLogs(installRow, {
    commandLogPreparationEnabled: true,
  });
  assert(prepared.ok === true, "logs should prepare for process seal verification");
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
  assert(spawnGate.blockers.length === 1 && spawnGate.blockers[0] === "real-executor-not-implemented", "spawn gate should be clear except executor");

  const runnerPlan = buildGuardedRealCommandRunnerPlan(spawnGate, {
    realCommandRunnerEnabled: true,
  });
  assert(runnerPlan.processSeal?.mode === "guarded-real-command-process-seal", "runner plan should expose process seal");
  assert(runnerPlan.processSeal.readyExceptExecutor === true, "runner plan process seal should be ready except executor");
  assert(runnerPlan.processSeal.canSpawn === false, "runner plan process seal must not spawn while executor is missing");
  assert(runnerPlan.processSeal.blockers.length === 1, "runner plan process seal should have one blocker");
  assert(runnerPlan.processSeal.blockers[0] === "real-executor-not-implemented", "runner plan process seal should keep executor blocker");

  const seal = buildGuardedRealCommandProcessSeal(spawnGate, runnerPlan);
  assert(seal.readyExceptExecutor === true, "standalone seal should be ready except executor");
  assert(seal.canSpawn === false && seal.willSpawn === false, "standalone seal must not spawn");
  assert(seal.checks.commandMatches === true, "seal should verify command match");
  assert(seal.checks.argsMatch === true, "seal should verify args match");
  assert(seal.checks.stdioMatches === true, "seal should verify stdio log binding");
  assert(seal.checks.finalizationMatches === true, "seal should verify finalization log binding");
  assert(seal.checks.envAllowlisted === true, "seal should verify env allowlist");
  assert(seal.checks.requiredPreparedFilesExist === true, "seal should verify prepared log files exist");
  assert(seal.runtimeGuarantees.willMutateSystem === false, "seal must not mutate system");

  const commandMismatchPlan = clone(runnerPlan);
  commandMismatchPlan.spawnPlan.spawnInvocation.command = "powershell.exe";
  const commandMismatch = buildGuardedRealCommandProcessSeal(spawnGate, commandMismatchPlan);
  assert(blockerSet(commandMismatch).has("process-seal-command-mismatch"), "seal should block command mismatch");

  const shellPlan = clone(runnerPlan);
  shellPlan.spawnPlan.shell = true;
  shellPlan.spawnPlan.spawnInvocation.shell = true;
  const shellSeal = buildGuardedRealCommandProcessSeal(spawnGate, shellPlan);
  assert(blockerSet(shellSeal).has("process-seal-shell-enabled"), "seal should block shell-enabled spawn plans");

  const detachedPlan = clone(runnerPlan);
  detachedPlan.spawnPlan.detached = true;
  detachedPlan.spawnPlan.spawnInvocation.detached = true;
  const detachedSeal = buildGuardedRealCommandProcessSeal(spawnGate, detachedPlan);
  assert(blockerSet(detachedSeal).has("process-seal-detached-enabled"), "seal should block detached spawn plans");

  const stdioPlan = clone(runnerPlan);
  stdioPlan.spawnPlan.stdioPlan.stdoutFile = path.join(runtimeDir, "stdout-outside.log");
  const stdioSeal = buildGuardedRealCommandProcessSeal(spawnGate, stdioPlan);
  assert(blockerSet(stdioSeal).has("process-seal-stdio-log-mismatch"), "seal should block stdout log mismatch");

  const finalizationPlan = clone(runnerPlan);
  finalizationPlan.spawnPlan.finalizationPlan.resumeHint = path.join(runtimeDir, "resume-outside.json");
  const finalizationSeal = buildGuardedRealCommandProcessSeal(spawnGate, finalizationPlan);
  assert(blockerSet(finalizationSeal).has("process-seal-finalization-log-mismatch"), "seal should block finalization log mismatch");

  const envPlan = clone(runnerPlan);
  envPlan.spawnPlan.envPlan.inheritMode = "all";
  envPlan.spawnPlan.envPlan.stripsSensitiveKeys = false;
  const envSeal = buildGuardedRealCommandProcessSeal(spawnGate, envPlan);
  assert(blockerSet(envSeal).has("process-seal-env-not-allowlisted"), "seal should block non-allowlisted env plans");

  const missingLog = spawnGate.logs.files.stdout;
  await fsp.unlink(missingLog);
  const missingLogSeal = buildGuardedRealCommandProcessSeal(spawnGate, runnerPlan);
  assert(blockerSet(missingLogSeal).has("process-seal-prepared-logs-missing"), "seal should block missing prepared log files");

  const runResult = await runGuardedRealCommandRunner(spawnGate, {
    realCommandRunnerEnabled: true,
  });
  assert(runResult.ok === false, "runner should remain blocked");
  assert(runResult.reason === "real-executor-not-implemented", "runner should still stop at executor blocker");
  assert(runResult.willSpawn === false && runResult.willMutateSystem === false, "runner must not spawn or mutate");
  const eventsText = fs.readFileSync(spawnGate.logs.files.events, "utf8");
  assert(!eventsText.includes("spawn-started"), "process seal work must not produce spawn-started events");
  assert(!eventsText.includes("spawn-exited"), "process seal work must not produce spawn-exited events");

  const sidecarSource = fs.readFileSync(path.join(root, "sidecar-src", "dev-sidecar.js"), "utf8");
  const processBody = sidecarSource.slice(
    sidecarSource.indexOf("async function runGuardedRealCommandProcess"),
    sidecarSource.indexOf("async function runGuardedRealCommandRunner"),
  );
  const runnerBody = sidecarSource.slice(
    sidecarSource.indexOf("async function runGuardedRealCommandRunner"),
    sidecarSource.indexOf("async function runControlledGuardedRealCommandRunnerResult"),
  );
  assert(processBody.includes('state: "spawn-started"'), "process helper should write spawn-started only after the seal passes");
  assert(processBody.includes("guarded-real-command-start-log-failed"), "process helper should fail closed if spawn-started cannot be logged");
  assert(processBody.indexOf("buildGuardedRealCommandProcessSeal") < processBody.indexOf('state: "spawn-started"'), "process seal should run before spawn-started is logged");
  assert(processBody.indexOf('state: "spawn-started"') < processBody.indexOf("const child = spawn"), "spawn-started should be logged before creating the child process");
  assert(!runnerBody.includes('state: "spawn-started"'), "outer runner must not log spawn-started before the process seal");
  assert(runnerBody.includes("processResult.willSpawn !== true"), "outer runner should branch when the process helper did not spawn");
  assert(runnerBody.includes("guarded-real-command-process-did-not-spawn"), "outer runner should report a canonical no-spawn reason");
  assert(runnerBody.indexOf("processResult.willSpawn !== true") < runnerBody.indexOf('state: "spawn-exited"'), "outer runner should not log spawn-exited until the process helper spawned");
  assert(runnerBody.indexOf("processResult.willSpawn !== true") < runnerBody.indexOf("finalizeGuardedRealCommandRunnerLogs"), "outer runner should not finalize logs until the process helper spawned");
  assert(processBody.includes('state: "spawn-error"'), "process helper should record child process creation/runtime errors");
  assert(processBody.indexOf('state: "spawn-error"') < processBody.indexOf('reason: "guarded-real-command-error"'), "process helper should log spawn-error before resolving the error result");

  await fsp.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS guarded real command process seal verified");
}

main().catch(async (error) => {
  await fsp.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
