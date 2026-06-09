const fs = require("node:fs/promises");
const path = require("node:path");

const {
  buildFixturePathRepairPlan,
  buildPathRepairContract,
  runFixturePathRepairPipeline,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime", "verify-path-repair-contract");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const contract = buildPathRepairContract();
  assert(contract.mode === "path-repair-contract", "PATH repair contract should expose canonical mode");
  assert(contract.realPathRepair.implemented === false, "real PATH repair should remain unimplemented");
  assert(contract.realPathRepair.canWriteUserPath === false, "real user PATH writes should remain blocked");
  assert(contract.realPathRepair.canWriteMachinePath === false, "real machine PATH writes should remain blocked");
  assert(contract.realPathRepair.willMutateSystem === false, "real PATH repair must not mutate the system");
  assert(contract.realPathRepair.blocker === "real-executor-not-implemented", "real PATH repair should expose executor blocker");
  assert(contract.fixturePathRepair.fixtureOnly === true, "fixture PATH repair should be fixture-only");
  assert(contract.fixturePathRepair.enabledByDefault === false, "fixture PATH repair should be disabled by default");
  assert(contract.fixturePathRepair.requiresExplicitEnablement === true, "fixture PATH repair should require explicit enablement");
  assert(JSON.stringify(contract.fixturePathRepair.allowedStages) === JSON.stringify(["snapshot", "repair", "verify-command-resolution"]), "fixture PATH repair should expose ordered stages");
  assert(contract.invariants.includes("PATH snapshot must be captured before repair"), "PATH repair contract should require snapshot before repair");
  assert(contract.invariants.includes("post-repair command resolution must pass before the next item can start"), "PATH repair contract should require command verification");

  const fixtureRoot = path.join(runtimeDir, "fixture-root");
  const binDir = path.join(fixtureRoot, "bin");
  const snapshotFile = path.join(fixtureRoot, "path-snapshot.json");
  await fs.mkdir(binDir, { recursive: true });
  await fs.writeFile(path.join(binDir, "codex.cmd"), "@echo off\r\necho codex fixture\r\n", "utf8");

  const repairPlan = {
    existingPathEntries: [path.join(fixtureRoot, "empty-bin")],
    requiredEntries: ["bin"],
    commandChecks: [{ command: "codex" }],
    snapshotFile: "path-snapshot.json",
  };

  const blockedPlan = buildFixturePathRepairPlan(repairPlan, { fixtureRoot });
  assert(blockedPlan.canRepair === false, "fixture PATH repair should be disabled by default");
  assert(blockedPlan.blockers.includes("path-repair: fixture repair disabled"), "fixture PATH repair should require explicit enablement");

  const blockedPipeline = await runFixturePathRepairPipeline(repairPlan, { fixtureRoot });
  assert(blockedPipeline.ok === false, "fixture PATH repair pipeline should not run by default");
  assert(blockedPipeline.willExecute === false, "blocked fixture PATH repair must not write snapshot");
  assert(blockedPipeline.stages.length === 1 && blockedPipeline.stages[0].name === "snapshot", "blocked fixture PATH repair should stop at snapshot planning");
  assert(await fileExists(snapshotFile) === false, "blocked fixture PATH repair must not create snapshot file");

  const outsideEntryPlan = buildFixturePathRepairPlan({
    ...repairPlan,
    requiredEntries: [path.join(runtimeDir, "outside-bin")],
  }, {
    fixtureRoot,
    fixturePathRepairEnabled: true,
  });
  assert(outsideEntryPlan.canRepair === false, "fixture PATH repair should reject entries outside fixture root");
  assert(outsideEntryPlan.blockers.includes("path-repair: required entry must be inside fixture root"), "outside PATH entry should hit fixture boundary blocker");

  const outsideSnapshotPlan = buildFixturePathRepairPlan({
    ...repairPlan,
    snapshotFile: path.join(runtimeDir, "outside-snapshot.json"),
  }, {
    fixtureRoot,
    fixturePathRepairEnabled: true,
  });
  assert(outsideSnapshotPlan.canRepair === false, "fixture PATH repair should reject snapshot outside fixture root");
  assert(outsideSnapshotPlan.blockers.includes("path-repair: snapshot file must be inside fixture root"), "outside snapshot should hit fixture boundary blocker");

  const missingCommandPlan = buildFixturePathRepairPlan({
    ...repairPlan,
    commandChecks: [{ command: "missing-tool" }],
  }, {
    fixtureRoot,
    fixturePathRepairEnabled: true,
  });
  assert(missingCommandPlan.canRepair === false, "fixture PATH repair should reject unresolved commands after repair");
  assert(missingCommandPlan.blockers.includes("path-repair: command unresolved after repair: missing-tool"), "unresolved command should block PATH repair");

  const pipeline = await runFixturePathRepairPipeline(repairPlan, {
    fixtureRoot,
    fixturePathRepairEnabled: true,
  });
  assert(pipeline.ok === true, "enabled fixture PATH repair should complete");
  assert(pipeline.reason === "fixture-path-repair-verified", "fixture PATH repair should verify command resolution");
  assert(JSON.stringify(pipeline.stages.map((stage) => stage.name)) === JSON.stringify(["snapshot", "repair", "verify-command-resolution"]), "fixture PATH repair should preserve snapshot, repair, verify order");
  assert(pipeline.stages[0].willExecute === false, "snapshot planning should not mutate by itself");
  assert(pipeline.stages[1].willExecute === true, "fixture repair stage should write only snapshot file");
  assert(pipeline.stages[2].ok === true, "fixture command resolution should pass after repair");
  assert(await fileExists(snapshotFile) === true, "enabled fixture PATH repair should write snapshot inside fixture root");
  const snapshot = JSON.parse(await fs.readFile(snapshotFile, "utf8"));
  assert(snapshot.repairedPathEntries.some((entry) => path.resolve(entry) === binDir), "snapshot should include repaired fixture bin path");
  assert(snapshot.commandResolution.some((entry) => entry.command === "codex" && entry.resolvedBefore === false && entry.resolvedAfter === true), "snapshot should prove command resolves only after fixture PATH repair");

  console.log("PASS PATH repair contract fixture verified");
  await fs.rm(runtimeDir, { recursive: true, force: true });
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
