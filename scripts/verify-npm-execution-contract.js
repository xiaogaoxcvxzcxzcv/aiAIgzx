const fs = require("node:fs/promises");
const path = require("node:path");

const {
  buildFixtureNpmInstallPlan,
  buildNpmExecutionContract,
  runFixtureNpmInstallPipeline,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime", "verify-npm-execution-contract");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const contract = buildNpmExecutionContract();
  assert(contract.mode === "npm-execution-contract", "npm execution contract should expose canonical mode");
  assert(contract.realNpm.implemented === false, "real npm executor should remain unimplemented");
  assert(contract.realNpm.canRunNpmInstall === false, "real npm install should remain blocked");
  assert(contract.realNpm.canUseRegistryNetwork === false, "real npm registry network should remain blocked");
  assert(contract.realNpm.willMutateSystem === false, "real npm contract should not mutate the system");
  assert(contract.realNpm.blocker === "real-executor-not-implemented", "real npm contract should expose executor blocker");
  assert(contract.fixtureNpm.fixtureOnly === true, "fixture npm executor should be fixture-only");
  assert(contract.fixtureNpm.enabledByDefault === false, "fixture npm executor should be disabled by default");
  assert(contract.fixtureNpm.requiresExplicitEnablement === true, "fixture npm executor should require explicit enablement");
  assert(JSON.stringify(contract.fixtureNpm.allowedStages) === JSON.stringify(["package-metadata", "fixture-npm-install", "fixture-command-verify"]), "fixture npm executor should expose ordered stages");
  assert(contract.invariants.includes("package version must be pinned before npm install"), "npm contract should require pinned package version");
  assert(contract.invariants.includes("package integrity must be pinned before npm install"), "npm contract should require pinned package integrity");

  const fixtureRoot = path.join(runtimeDir, "fixture-root");
  const markerPath = path.join(fixtureRoot, "claude-installed.marker");
  await fs.mkdir(fixtureRoot, { recursive: true });
  await fs.writeFile(
    path.join(fixtureRoot, "fake-npm-install.js"),
    [
      "const fs = require('node:fs');",
      "const pkg = process.argv[2] || '';",
      "if (!pkg.includes('@anthropic-ai/claude-code@2.1.168')) process.exit(3);",
      "fs.writeFileSync('claude-installed.marker', pkg + '\\n', 'utf8');",
      "console.log('fixture npm installed ' + pkg);",
    ].join("\n"),
    "utf8",
  );
  await fs.writeFile(
    path.join(fixtureRoot, "fake-claude.js"),
    "console.log('claude-code version 2.1.168');\n",
    "utf8",
  );

  const npmPlan = {
    package: "@anthropic-ai/claude-code",
    packageVersion: "2.1.168",
    registry: "https://registry.npmmirror.com",
    integrity: "sha512-fixture-integrity",
    timeoutMs: 12000,
    verifyTimeoutMs: 12000,
    commandPlan: {
      kind: "node-fixture",
      command: process.execPath,
      args: ["fake-npm-install.js", "@anthropic-ai/claude-code@2.1.168"],
      timeoutMs: 12000,
    },
    verifyPlan: {
      commands: [{
        command: process.execPath,
        args: ["fake-claude.js"],
        expectedOutputIncludes: "2.1.168",
      }],
      timeoutMs: 12000,
    },
  };

  const blockedPlan = buildFixtureNpmInstallPlan(npmPlan, {
    fixtureRoot,
    allowFixtureRuntimeHost: true,
  });
  assert(blockedPlan.canRun === false, "fixture npm plan should be disabled by default");
  assert(blockedPlan.blockers.includes("npm: fixture execution disabled"), "fixture npm plan should require execution enablement");
  assert(blockedPlan.blockers.includes("npm-verify: verify-command: fixture verification disabled"), "fixture npm plan should require verify enablement");

  const blockedPipeline = await runFixtureNpmInstallPipeline(npmPlan, {
    fixtureRoot,
    allowFixtureRuntimeHost: true,
  });
  assert(blockedPipeline.ok === false, "fixture npm pipeline should not run by default");
  assert(blockedPipeline.willExecute === false, "blocked fixture npm pipeline must not execute");
  assert(blockedPipeline.stages.length === 1 && blockedPipeline.stages[0].name === "package-metadata", "blocked fixture npm pipeline should stop before npm install stage");
  assert(await fileExists(markerPath) === false, "blocked fixture npm pipeline must not create marker");

  const missingMetadata = await runFixtureNpmInstallPipeline({
    ...npmPlan,
    packageVersion: "",
  }, {
    fixtureRoot,
    fixtureNpmExecutionEnabled: true,
    fixtureNpmVerifyEnabled: true,
    allowFixtureRuntimeHost: true,
  });
  assert(missingMetadata.ok === false, "fixture npm pipeline should reject missing package version");
  assert(missingMetadata.reason === "package-metadata-missing", "missing package version should fail at metadata stage");
  assert(missingMetadata.willExecute === false, "missing metadata must not execute fixture npm install");

  const outsidePlan = buildFixtureNpmInstallPlan({
    ...npmPlan,
    commandPlan: {
      ...npmPlan.commandPlan,
      args: [path.join(runtimeDir, "outside-npm-install.js")],
    },
  }, {
    fixtureRoot,
    fixtureNpmExecutionEnabled: true,
    fixtureNpmVerifyEnabled: true,
    allowFixtureRuntimeHost: true,
  });
  assert(outsidePlan.canRun === false, "fixture npm install should reject scripts outside fixture root");
  assert(outsidePlan.blockers.includes("npm-install: spawn: command must be inside fixture root"), "outside npm fixture script should hit boundary blocker");

  const pipeline = await runFixtureNpmInstallPipeline(npmPlan, {
    fixtureRoot,
    fixtureNpmExecutionEnabled: true,
    fixtureNpmVerifyEnabled: true,
    allowFixtureRuntimeHost: true,
  });
  assert(pipeline.ok === true, "fixture npm pipeline should complete when explicitly enabled");
  assert(pipeline.reason === "fixture-npm-install-verified", "fixture npm pipeline should verify command after install");
  assert(JSON.stringify(pipeline.stages.map((stage) => stage.name)) === JSON.stringify(["package-metadata", "npm-install", "verify"]), "fixture npm pipeline should preserve stage order");
  assert(pipeline.stages[0].ok === true && pipeline.stages[0].willExecute === false, "metadata stage should validate without executing");
  assert(pipeline.stages[1].ok === true && pipeline.stages[1].willExecute === true, "fixture npm install stage should execute only fixture command");
  assert(pipeline.stages[2].ok === true && pipeline.stages[2].willExecute === true, "fixture npm verify stage should execute fixture verify command");
  assert(await fileExists(markerPath) === true, "enabled fixture npm pipeline should create marker inside fixture root");

  console.log("PASS npm execution contract fixture verified");
  await fs.rm(runtimeDir, { recursive: true, force: true });
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
