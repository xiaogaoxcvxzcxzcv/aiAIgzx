const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildGuardedCommandFixtureRunnerPlan,
  buildGuardedRealCommandRunnerPreflightPlan,
  buildGuardedRealCommandSpawnGate,
  buildRealInstallExecutionPlan,
  isPathInside,
  prepareGuardedRealCommandRunnerLogs,
  runGuardedCommandFixtureRunner,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-guarded-command-fixture-runner");
const fixtureRoot = path.join(runtimeDir, "fixture-root");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

async function writeFixtureScripts() {
  await fsp.mkdir(fixtureRoot, { recursive: true });
  await fsp.writeFile(
    path.join(fixtureRoot, "success.js"),
    [
      "console.log('fixture success stdout');",
      "console.error('fixture success stderr');",
    ].join("\n"),
    "utf8",
  );
  await fsp.writeFile(
    path.join(fixtureRoot, "fail-fallback.js"),
    [
      "console.log('fixture failure stdout');",
      "console.error('fixture failure stderr');",
      "process.exit(1619);",
    ].join("\n"),
    "utf8",
  );
}

async function prepareGate(row, scriptName) {
  const prepared = await prepareGuardedRealCommandRunnerLogs({
    ...row,
    command: process.execPath,
    args: [scriptName],
  }, {
    commandLogPreparationEnabled: true,
  });
  assert(prepared.ok === true, `${scriptName} logs should prepare`);
  const gate = buildGuardedRealCommandSpawnGate({
    ...prepared,
    plan: {
      ...prepared.plan,
      command: process.execPath,
      args: [scriptName],
    },
  }, {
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
  assert(gate.gates.commandLogsPrepared === true, `${scriptName} spawn gate should see prepared logs`);
  assert(gate.command === process.execPath, `${scriptName} gate should use fixture runtime host`);
  return gate;
}

async function main() {
  await fsp.rm(runtimeDir, { recursive: true, force: true });
  await writeFixtureScripts();

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    runId: "guarded-fixture-runner",
    freshEnvironmentCheckReady: true,
  });
  const preflightPlan = buildGuardedRealCommandRunnerPreflightPlan(plan, {
    commandLogRoot,
    commandLogPreparationEnabled: true,
    runId: "guarded-fixture-runner",
  });
  const primaryInstallRow = preflightPlan.rows.find((row) => row.stage === "install" && row.sourcePriority === "primary");
  assert(primaryInstallRow, "preflight should include a primary installer row");

  const successGate = await prepareGate(primaryInstallRow, "success.js");
  const blockedPlan = buildGuardedCommandFixtureRunnerPlan(successGate, {
    fixtureRoot,
    allowFixtureRuntimeHost: true,
  });
  assert(blockedPlan.canRun === false, "fixture runner should be disabled by default");
  assert(blockedPlan.blockers.includes("fixture-command-runner-disabled"), "fixture runner should require explicit enablement");
  const blocked = await runGuardedCommandFixtureRunner(successGate, {
    fixtureRoot,
    allowFixtureRuntimeHost: true,
  });
  assert(blocked.ok === false && blocked.willSpawn === false, "blocked fixture runner must not spawn");
  assert(!fs.existsSync(successGate.logs.files.afterSnapshot), "blocked fixture runner must not write after snapshot");

  const success = await runGuardedCommandFixtureRunner(successGate, {
    fixtureRoot,
    fixtureCommandRunnerEnabled: true,
    allowFixtureRuntimeHost: true,
    timeoutMs: 12000,
  });
  assert(success.ok === true, "enabled fixture runner should finalize successful command");
  assert(success.fixtureOnly === true, "enabled fixture runner should be fixture-only");
  assert(success.willSpawn === true, "enabled fixture runner should report fixture spawn");
  assert(success.runtimeGuarantees.willRunInstaller === false, "enabled fixture runner must not run real installer");
  assert(success.runtimeGuarantees.willRunNpmInstall === false, "enabled fixture runner must not run real npm");
  assert(success.runtimeGuarantees.willRepairPath === false, "enabled fixture runner must not repair PATH");
  assert(success.runtimeGuarantees.willMutateSystem === false, "enabled fixture runner must not mutate system");
  assert(fs.readFileSync(successGate.logs.files.stdout, "utf8").includes("fixture success stdout"), "fixture runner should stream stdout log");
  assert(fs.readFileSync(successGate.logs.files.stderr, "utf8").includes("fixture success stderr"), "fixture runner should stream stderr log");
  assert(fs.existsSync(success.finalization.files.afterSnapshot), "fixture runner should write after snapshot");
  assert(!fs.existsSync(successGate.logs.files.resumeHint), "successful fixture runner should not write resume hint");
  const successAfter = readJson(success.finalization.files.afterSnapshot);
  assert(successAfter.result.decision.action === "continue-to-verify", "successful fixture runner should continue to verify");
  const successEvents = fs.readFileSync(successGate.logs.files.events, "utf8");
  assert(successEvents.includes('"state":"spawn-started"'), "fixture runner should log spawn start");
  assert(successEvents.includes('"state":"spawn-exited"'), "fixture runner should log spawn exit");
  assert(successEvents.includes('"state":"completed"'), "fixture runner should log final completed state");

  const failureGate = await prepareGate(primaryInstallRow, "fail-fallback.js");
  const failure = await runGuardedCommandFixtureRunner(failureGate, {
    fixtureRoot,
    fixtureCommandRunnerEnabled: true,
    allowFixtureRuntimeHost: true,
    timeoutMs: 12000,
  });
  assert(failure.ok === false, "failing fixture runner should report failed finalization");
  assert(failure.processResult.exitCode === 1619, "failing fixture runner should preserve exit code");
  assert(fs.readFileSync(failureGate.logs.files.stderr, "utf8").includes("fixture failure stderr"), "failing fixture runner should stream stderr log");
  assert(fs.existsSync(failure.finalization.files.afterSnapshot), "failing fixture runner should write after snapshot");
  assert(fs.existsSync(failure.finalization.files.resumeHint), "failing fixture runner should write resume hint");
  const resumeHint = readJson(failure.finalization.files.resumeHint);
  assert(resumeHint.action === "try-fallback-source", "failing fixture runner should preserve fallback action");
  assert(resumeHint.nextSource === "fallback", "failing fixture runner should point to fallback source");
  assert(isPathInside(commandLogRoot, failure.finalization.files.resumeHint), "resume hint should stay inside command log root");

  const outside = buildGuardedCommandFixtureRunnerPlan(successGate, {
    fixtureRoot,
    fixtureCommandRunnerEnabled: true,
    command: process.execPath,
    args: [path.join(runtimeDir, "outside.js")],
    allowFixtureRuntimeHost: true,
  });
  assert(outside.canRun === false, "fixture runner should reject runtime script outside fixture root");
  assert(outside.blockers.includes("fixture-command-runner-command-outside-root"), "outside fixture script should be blocked");

  console.log("PASS guarded command fixture runner verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
