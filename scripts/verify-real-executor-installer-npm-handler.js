const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildInstallerExitCodePolicy,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const fixtureRoot = path.join(root, "runtime", "verify-real-executor-installer-npm-handler");
const transactionRoot = path.join(fixtureRoot, "transactions");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readJsonLines(filePath) {
  return fs.readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function assertTransaction(handlerResult, expected = {}) {
  const tx = handlerResult.transactionLog || {};
  assert(tx.written === true, `${expected.label} should write handler transaction log`);
  assert(tx.files?.beforeSnapshot && fs.existsSync(tx.files.beforeSnapshot), `${expected.label} should write before snapshot`);
  assert(tx.files?.afterSnapshot && fs.existsSync(tx.files.afterSnapshot), `${expected.label} should write after snapshot`);
  assert(tx.files?.events && fs.existsSync(tx.files.events), `${expected.label} should write events`);
  const before = readJson(tx.files.beforeSnapshot);
  const after = readJson(tx.files.afterSnapshot);
  const events = readJsonLines(tx.files.events);
  assert(before.stage === expected.stage, `${expected.label} before snapshot should record stage`);
  assert(after.result?.reason === handlerResult.reason, `${expected.label} after snapshot should preserve reason`);
  assert(events[0]?.state === "started", `${expected.label} events should start`);
  assert(events.at(-1)?.state === (handlerResult.ok ? "completed" : "failed"), `${expected.label} events should finish`);
  if (expected.resumeHint) {
    assert(tx.resumeHintWritten === true, `${expected.label} should write resume hint`);
    const hint = readJson(tx.files.resumeHint);
    assert(hint.failedStage === expected.stage, `${expected.label} resume hint should identify stage`);
    assert(hint.retryable === true, `${expected.label} resume hint should be retryable`);
  } else {
    assert(tx.resumeHintWritten === false, `${expected.label} should not write resume hint`);
  }
}

function installStage(commandPlan, patch = {}) {
  return {
    sequence: patch.sequence || 1,
    stage: "install",
    transcriptStageId: patch.transcriptStageId || "fixture:install",
    itemId: "fixture-node",
    name: "Fixture Node",
    source: "domestic",
    sourcePriority: "primary",
    fallbackTriggerOnFailure: true,
    handlerName: "runSilentInstallerHandler",
    handlerContract: "msi-exe-silent-installer",
    command: commandPlan,
    exitCodePolicy: buildInstallerExitCodePolicy(commandPlan, { type: commandPlan.kind || "exe" }),
  };
}

function npmStage(commandPlan, verifyPlan, patch = {}) {
  return {
    sequence: patch.sequence || 2,
    stage: "npm-install",
    transcriptStageId: patch.transcriptStageId || "fixture:npm-install",
    itemId: "fixture-claude",
    name: "Fixture Claude",
    source: "domestic",
    sourcePriority: "primary",
    fallbackTriggerOnFailure: true,
    handlerName: "runNpmGlobalInstallHandler",
    handlerContract: "npm-global-install",
    command: commandPlan,
    verify: verifyPlan,
    exitCodePolicy: buildInstallerExitCodePolicy(commandPlan, { type: "npm" }),
  };
}

async function main() {
  await fsp.rm(fixtureRoot, { recursive: true, force: true });
  await fsp.mkdir(fixtureRoot, { recursive: true });

  const installerScript = path.join(fixtureRoot, "fake-installer.js");
  const npmScript = path.join(fixtureRoot, "fake-npm-install.js");
  const claudeScript = path.join(fixtureRoot, "fake-claude.js");
  await fsp.writeFile(
    installerScript,
    [
      "const fs = require('node:fs');",
      "fs.writeFileSync('installer.marker', 'installed\\n', 'utf8');",
      "console.log('fixture installer executed');",
    ].join("\n"),
    "utf8",
  );
  await fsp.writeFile(
    npmScript,
    [
      "const fs = require('node:fs');",
      "const pkg = process.argv[2] || '';",
      "if (!pkg.includes('@anthropic-ai/claude-code@2.1.168')) process.exit(3);",
      "fs.writeFileSync('claude.marker', pkg + '\\n', 'utf8');",
      "console.log('fixture npm installed ' + pkg);",
    ].join("\n"),
    "utf8",
  );
  await fsp.writeFile(claudeScript, "console.log('claude-code version 2.1.168');\n", "utf8");

  const installerCommand = {
    kind: "node-fixture",
    command: process.execPath,
    args: ["fake-installer.js"],
    timeoutMs: 12000,
  };
  const npmCommand = {
    kind: "node-fixture",
    command: process.execPath,
    args: ["fake-npm-install.js", "@anthropic-ai/claude-code@2.1.168"],
    package: "@anthropic-ai/claude-code",
    packageVersion: "2.1.168",
    packageSpec: "@anthropic-ai/claude-code@2.1.168",
    registry: "https://registry.npmmirror.com",
    integrity: "sha512-fixture-integrity",
    timeoutMs: 12000,
  };
  const npmVerify = {
    commands: [{
      command: process.execPath,
      args: ["fake-claude.js"],
      expectedOutputIncludes: "2.1.168",
    }],
    timeoutMs: 12000,
  };

  const blockedInstaller = await runRealInstallExecutorHandler(installStage(installerCommand, { transcriptStageId: "fixture:install-blocked" }), {
    options: {
      handlerTransactionLoggingEnabled: true,
      handlerTransactionRoot: transactionRoot,
    },
  });
  assert(blockedInstaller.ok === false, "installer handler should block by default");
  assert(blockedInstaller.reason === "real-installer-execution-blocked", "installer handler should report real execution blocker");
  assert(blockedInstaller.runtimeGuarantees.willRunInstaller === false, "blocked installer handler must not run installer");
  assert(fs.existsSync(path.join(fixtureRoot, "installer.marker")) === false, "blocked installer handler must not create marker");
  assertTransaction(blockedInstaller, { label: "blocked installer", stage: "install", resumeHint: false });

  const installer = await runRealInstallExecutorHandler(installStage(installerCommand, { transcriptStageId: "fixture:install-ok", sequence: 3 }), {
    options: {
      fixtureRoot,
      fixtureInstallerExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
      handlerTransactionLoggingEnabled: true,
      handlerTransactionRoot: transactionRoot,
    },
  });
  assert(installer.ok === true, "installer handler should run fixture installer when explicitly enabled");
  assert(installer.reason === "fixture-installer-executed", "installer handler should report fixture execution");
  assert(installer.result?.decision?.action === "continue-to-verify", "installer handler should classify exit code 0 as continue-to-verify");
  assert(installer.runtimeGuarantees.willRunInstaller === true, "fixture installer handler should report fixture process execution");
  assert(installer.runtimeGuarantees.willMutateSystem === false, "fixture installer handler must not mutate system");
  assert(fs.existsSync(path.join(fixtureRoot, "installer.marker")) === true, "fixture installer should create marker inside fixture root");
  assertTransaction(installer, { label: "fixture installer", stage: "install", resumeHint: false });

  const outsideInstaller = await runRealInstallExecutorHandler(installStage({
    ...installerCommand,
    args: [path.join(root, "outside-installer.js")],
  }, { transcriptStageId: "fixture:install-outside", sequence: 4 }), {
    options: {
      fixtureRoot,
      fixtureInstallerExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
      handlerTransactionLoggingEnabled: true,
      handlerTransactionRoot: transactionRoot,
    },
  });
  assert(outsideInstaller.ok === false, "installer handler should reject fixture script outside root");
  assert(outsideInstaller.reason.includes("spawn: command must be inside fixture root"), "outside installer should hit fixture boundary");
  assert(outsideInstaller.runtimeGuarantees.willRunInstaller === false, "outside installer must not spawn");
  assertTransaction(outsideInstaller, { label: "outside installer", stage: "install", resumeHint: true });

  const blockedNpm = await runRealInstallExecutorHandler(npmStage(npmCommand, npmVerify, { transcriptStageId: "fixture:npm-blocked", sequence: 5 }), {
    options: {
      handlerTransactionLoggingEnabled: true,
      handlerTransactionRoot: transactionRoot,
    },
  });
  assert(blockedNpm.ok === false, "npm handler should block by default");
  assert(blockedNpm.reason === "real-npm-global-install-blocked", "npm handler should report real npm blocker");
  assert(blockedNpm.runtimeGuarantees.willRunNpmInstall === false, "blocked npm handler must not run npm");
  assert(fs.existsSync(path.join(fixtureRoot, "claude.marker")) === false, "blocked npm handler must not create marker");
  assertTransaction(blockedNpm, { label: "blocked npm", stage: "npm-install", resumeHint: false });

  const npm = await runRealInstallExecutorHandler(npmStage(npmCommand, npmVerify, { transcriptStageId: "fixture:npm-ok", sequence: 6 }), {
    options: {
      fixtureRoot,
      fixtureNpmExecutionEnabled: true,
      fixtureNpmVerifyEnabled: true,
      allowFixtureRuntimeHost: true,
      handlerTransactionLoggingEnabled: true,
      handlerTransactionRoot: transactionRoot,
    },
  });
  assert(npm.ok === true, "npm handler should run fixture npm pipeline when explicitly enabled");
  assert(npm.reason === "fixture-npm-install-verified", "npm handler should report fixture npm verification");
  assert(npm.result?.decision?.action === "continue-to-verify", "npm handler should classify exit code 0 as continue-to-verify");
  assert(npm.runtimeGuarantees.willRunNpmInstall === true, "fixture npm handler should report fixture process execution");
  assert(npm.runtimeGuarantees.willMutateSystem === false, "fixture npm handler must not mutate system");
  assert(fs.existsSync(path.join(fixtureRoot, "claude.marker")) === true, "fixture npm should create marker inside fixture root");
  assertTransaction(npm, { label: "fixture npm", stage: "npm-install", resumeHint: false });

  const badNpm = await runRealInstallExecutorHandler(npmStage({
    ...npmCommand,
    args: ["fake-npm-install.js", "@anthropic-ai/claude-code@0.0.0"],
  }, npmVerify, { transcriptStageId: "fixture:npm-fail", sequence: 7 }), {
    options: {
      fixtureRoot,
      fixtureNpmExecutionEnabled: true,
      fixtureNpmVerifyEnabled: true,
      allowFixtureRuntimeHost: true,
      handlerTransactionLoggingEnabled: true,
      handlerTransactionRoot: transactionRoot,
    },
  });
  assert(badNpm.ok === false, "npm handler should fail closed on fixture npm non-zero exit");
  assert(badNpm.reason.includes("npm-install:spawn-exit-nonzero"), "bad npm handler should preserve spawn non-zero reason");
  assert(badNpm.runtimeGuarantees.willRunNpmInstall === true, "bad fixture npm did execute fixture process");
  assert(badNpm.runtimeGuarantees.willMutateSystem === false, "bad fixture npm must not mutate system");
  assertTransaction(badNpm, { label: "bad fixture npm", stage: "npm-install", resumeHint: true });

  console.log("PASS real executor installer/npm handler verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
