const fs = require("node:fs/promises");
const path = require("node:path");

const {
  buildFixtureTransactionLogPlan,
  buildTransactionLogContract,
  runFixtureTransactionLogPipeline,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime", "verify-transaction-log-contract");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function readJsonLines(filePath) {
  const text = await fs.readFile(filePath, "utf8");
  return text.trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const contract = buildTransactionLogContract();
  assert(contract.mode === "transaction-log-contract", "transaction log contract should expose canonical mode");
  assert(contract.realTransactionLogging.implemented === false, "real transaction logging should remain unimplemented");
  assert(contract.realTransactionLogging.canWriteInstallLogs === false, "real install log writes should remain blocked");
  assert(contract.realTransactionLogging.canWriteSnapshots === false, "real snapshot writes should remain blocked");
  assert(contract.realTransactionLogging.canWriteRollbackPlan === false, "real rollback plan writes should remain blocked");
  assert(contract.realTransactionLogging.willMutateSystem === false, "real transaction logging must not mutate the system");
  assert(contract.realTransactionLogging.blocker === "real-executor-not-implemented", "real transaction logging should expose executor blocker");
  assert(contract.fixtureTransactionLogging.fixtureOnly === true, "fixture transaction logging should be fixture-only");
  assert(contract.fixtureTransactionLogging.enabledByDefault === false, "fixture transaction logging should be disabled by default");
  assert(contract.fixtureTransactionLogging.requiresExplicitEnablement === true, "fixture transaction logging should require explicit enablement");
  assert(JSON.stringify(contract.fixtureTransactionLogging.allowedStages) === JSON.stringify(["before-snapshot", "stage-log", "after-snapshot", "resume-hint"]), "fixture transaction logging should expose ordered stages");
  assert(contract.invariants.includes("before snapshot must be written before any mutating stage"), "transaction log contract should require before snapshot");
  assert(contract.invariants.includes("resume hint must be written when a retryable stage fails"), "transaction log contract should require resume hint on retryable failure");

  const fixtureRoot = path.join(runtimeDir, "fixture-root");
  await fs.mkdir(fixtureRoot, { recursive: true });
  const successPlan = {
    itemId: "node",
    stageName: "install",
    transactionDir: "node-success",
    stdoutText: "node installed\n",
  };

  const blockedPlan = buildFixtureTransactionLogPlan(successPlan, { fixtureRoot });
  assert(blockedPlan.canWrite === false, "fixture transaction logging should be disabled by default");
  assert(blockedPlan.blockers.includes("transaction-log: fixture logging disabled"), "fixture transaction logging should require explicit enablement");

  const blockedPipeline = await runFixtureTransactionLogPipeline(successPlan, { fixtureRoot });
  assert(blockedPipeline.ok === false, "fixture transaction logging pipeline should not run by default");
  assert(blockedPipeline.willExecute === false, "blocked fixture transaction logging must not write files");
  assert(blockedPipeline.stages.length === 1 && blockedPipeline.stages[0].name === "before-snapshot", "blocked fixture transaction logging should stop at before snapshot planning");
  assert(await fileExists(path.join(fixtureRoot, "node-success", "before-snapshot.json")) === false, "blocked fixture transaction logging must not create snapshot");

  const outsidePlan = buildFixtureTransactionLogPlan({
    ...successPlan,
    transactionDir: path.join(runtimeDir, "outside-transaction"),
  }, {
    fixtureRoot,
    fixtureTransactionLoggingEnabled: true,
  });
  assert(outsidePlan.canWrite === false, "fixture transaction logging should reject transaction dir outside fixture root");
  assert(outsidePlan.blockers.includes("transaction-log: transaction dir must be inside fixture root"), "outside transaction dir should hit fixture boundary blocker");

  const success = await runFixtureTransactionLogPipeline(successPlan, {
    fixtureRoot,
    fixtureTransactionLoggingEnabled: true,
  });
  assert(success.ok === true, "enabled fixture transaction logging should complete success path");
  assert(success.reason === "fixture-transaction-logged", "success path should report fixture transaction logged");
  assert(JSON.stringify(success.stages.map((stage) => stage.name)) === JSON.stringify(["before-snapshot", "stage-log", "after-snapshot"]), "success path should preserve before snapshot, stage log, after snapshot order");
  const successDir = path.join(fixtureRoot, "node-success");
  assert(await fileExists(path.join(successDir, "before-snapshot.json")) === true, "success path should write before snapshot");
  assert(await fileExists(path.join(successDir, "after-snapshot.json")) === true, "success path should write after snapshot");
  assert(await fileExists(path.join(successDir, "install.stdout.log")) === true, "success path should write stdout log");
  assert(await fileExists(path.join(successDir, "install.stderr.log")) === true, "success path should write stderr log");
  assert(await fileExists(path.join(successDir, "events.jsonl")) === true, "success path should write events jsonl");
  const successEvents = await readJsonLines(path.join(successDir, "events.jsonl"));
  assert(successEvents.some((event) => event.state === "started"), "success events should include started");
  assert(successEvents.some((event) => event.state === "completed"), "success events should include completed");
  const afterSnapshot = await readJson(path.join(successDir, "after-snapshot.json"));
  assert(afterSnapshot.verified === true, "success after snapshot should mark verified");

  const failurePlan = {
    itemId: "codex",
    stageName: "npm-install",
    transactionDir: "codex-failure",
    simulateFailure: true,
    retryable: true,
    stdoutText: "codex install started\n",
    stderrText: "codex install failed\n",
  };
  const failure = await runFixtureTransactionLogPipeline(failurePlan, {
    fixtureRoot,
    fixtureTransactionLoggingEnabled: true,
  });
  assert(failure.ok === false, "failure fixture transaction logging should report failed stage");
  assert(failure.reason === "fixture-stage-failed", "failure path should report fixture stage failure");
  assert(failure.retryable === true, "failure path should preserve retryable state");
  assert(JSON.stringify(failure.stages.map((stage) => stage.name)) === JSON.stringify(["before-snapshot", "stage-log", "resume-hint"]), "failure path should preserve before snapshot, stage log, resume hint order");
  const failureDir = path.join(fixtureRoot, "codex-failure");
  assert(await fileExists(path.join(failureDir, "before-snapshot.json")) === true, "failure path should write before snapshot");
  assert(await fileExists(path.join(failureDir, "after-snapshot.json")) === false, "failure path should not write after snapshot");
  assert(await fileExists(path.join(failureDir, "resume-hint.json")) === true, "retryable failure should write resume hint");
  const failureEvents = await readJsonLines(path.join(failureDir, "events.jsonl"));
  assert(failureEvents.some((event) => event.state === "started"), "failure events should include started");
  assert(failureEvents.some((event) => event.state === "failed" && event.retryable === true), "failure events should include retryable failure");
  const resumeHint = await readJson(path.join(failureDir, "resume-hint.json"));
  assert(resumeHint.itemId === "codex" && resumeHint.failedStage === "npm-install" && resumeHint.retryable === true, "resume hint should identify failed item and stage");

  console.log("PASS transaction log contract fixture verified");
  await fs.rm(runtimeDir, { recursive: true, force: true });
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
