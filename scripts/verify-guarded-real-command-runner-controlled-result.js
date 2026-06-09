const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const {
  buildInstallerExitCodePolicy,
  buildRealInstallExecutionPlan,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-guarded-real-command-runner-controlled-result");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function installStage(patch = {}) {
  const command = {
    kind: "exe",
    command: path.join(runtimeDir, "Node-x64.exe"),
    args: ["/quiet", "/norestart"],
    timeoutMs: 900000,
  };
  return {
    sequence: patch.sequence || 1,
    stage: "install",
    transcriptStageId: "controlled-runner-result:install",
    itemId: "node",
    name: "Node.js",
    source: patch.source || "domestic",
    sourcePriority: patch.sourcePriority || "primary",
    fallbackTriggerOnFailure: true,
    requiresAdmin: false,
    handlerName: "runSilentInstallerHandler",
    handlerContract: "msi-exe-silent-installer",
    command,
    exitCodePolicy: buildInstallerExitCodePolicy(command, { type: "exe" }),
  };
}

function npmStage(patch = {}) {
  const command = {
    kind: "npm",
    command: "npm",
    args: ["install", "-g", "@openai/codex@0.50.0", "--registry=https://registry.npmmirror.com"],
    package: "@openai/codex",
    packageVersion: "0.50.0",
    packageSpec: "@openai/codex@0.50.0",
    registry: "https://registry.npmmirror.com",
    integrity: "sha512-fixture-integrity==",
    timeoutMs: 600000,
  };
  return {
    sequence: patch.sequence || 2,
    stage: "npm-install",
    transcriptStageId: "controlled-runner-result:npm",
    itemId: "codex",
    name: "Codex",
    source: patch.source || "domestic",
    sourcePriority: patch.sourcePriority || "primary",
    fallbackTriggerOnFailure: true,
    requiresAdmin: false,
    handlerName: "runNpmGlobalInstallHandler",
    handlerContract: "npm-global-install",
    command,
    verify: {
      commands: ["codex --version"],
      timeoutMs: 30000,
    },
    exitCodePolicy: buildInstallerExitCodePolicy(command, { type: "npm" }),
  };
}

function verifyStage() {
  return {
    sequence: 3,
    stage: "verify",
    transcriptStageId: "controlled-runner-result:verify",
    itemId: "codex",
    name: "Codex",
    source: "domestic",
    sourcePriority: "primary",
    fallbackTriggerOnFailure: true,
    requiresAdmin: false,
    handlerName: "runPostInstallVerifyHandler",
    handlerContract: "post-install-verify-gate",
    verify: {
      commands: [{
        command: "codex",
        args: ["--version"],
        expectedOutputPattern: "\\d+\\.\\d+\\.\\d+",
      }],
      timeoutMs: 30000,
    },
  };
}

function baseContext(plan, patch = {}) {
  return {
    plan,
    options: {
      guardedRealCommandHandlerEnabled: true,
      realCommandRunnerEnabled: true,
      commandLogPreparationEnabled: true,
      commandLogRoot,
      executorEnabled: true,
      userAuthorized: true,
      authorizationTicketExecutable: false,
      manifestGateAllowed: true,
      runLockHeld: true,
      freshEnvironmentCheckReady: true,
      desktopOneClick: true,
      adminPolicyKnown: true,
      adminUacApproved: true,
      checksumPassed: true,
      previousMutationSucceeded: false,
      postInstallVerifyReady: true,
      pathRepairHandoffReady: true,
      completionCheckReady: true,
      controlledGuardedCommandRunnerResult: {
        ok: true,
        exitCode: 0,
        stdoutBytes: 21,
        stderrBytes: 0,
        durationMs: 33,
      },
      ...patch.options,
    },
    runtimeState: {
      runLockHeld: true,
      runLock: {
        runId: "controlled-runner-result",
        lockFile: path.join(runtimeDir, "locks", "run.lock"),
      },
      freshEnvironmentCheckReady: true,
      freshEnvironmentCheckAfterRunLock: true,
      freshEnvironmentCheck: {
        mode: "controlled-fresh-environment-check-evidence",
        runId: "controlled-runner-result",
        checkedAt: new Date().toISOString(),
        afterRunLock: true,
      },
      checksumPassed: true,
      checksumEvidence: {
        mode: "runtime-checksum-evidence",
        passed: true,
        runId: "controlled-runner-result",
        afterRunLock: true,
        afterFreshCheck: true,
        filePath: path.join(runtimeDir, "Node-x64.exe"),
        checksum: { type: "sha256", value: "0".repeat(64) },
        actual: "0".repeat(64),
      },
      previousMutationSucceeded: false,
      previousMutationEvidence: null,
      ...patch.runtimeState,
    },
  };
}

async function main() {
  await fsp.rm(runtimeDir, { recursive: true, force: true });
  await fsp.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    root,
    runId: "controlled-runner-result",
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    skipFlipChecklist: true,
  });

  const installContext = baseContext(plan);
  const install = await runRealInstallExecutorHandler(installStage(), installContext);
  assert(install.ok === true, "controlled successful install runner result should mark handler ok");
  assert(install.status === "guarded-runner-completed", "successful runner result should expose completed status");
  assert(install.result.runner.mode === "controlled-guarded-real-command-runner-result", "handler should use controlled runner result");
  assert(install.result.runner.finalization.finalized === true, "successful runner result should finalize logs");
  assert(install.result.runner.finalization.result.decision.action === "continue-to-verify", "successful install should hand off to verify");
  assert(install.blockers.length === 0, "successful controlled runner result should clear handler blockers");
  assert(install.runtimeGuarantees.willRunInstaller === false, "controlled install result must not run installer");
  assert(install.runtimeGuarantees.willMutateSystem === false, "controlled install result must not mutate system");
  assert(fs.existsSync(install.result.spawnGate.logs.files.afterSnapshot), "successful controlled result should write after snapshot");
  assert(!fs.existsSync(install.result.spawnGate.logs.files.resumeHint), "successful controlled result should not write resume hint");
  const installAfter = readJson(install.result.spawnGate.logs.files.afterSnapshot);
  assert(installAfter.mode === "guarded-real-command-after-snapshot", "install after snapshot should use canonical mode");
  assert(installAfter.result.exitCode === 0, "install after snapshot should record exit code");

  const npmContext = baseContext(plan);
  const npm = await runRealInstallExecutorHandler(npmStage(), npmContext);
  assert(npm.ok === true, "controlled successful npm runner result should mark handler ok");
  assert(npm.result.runner.finalization.result.decision.action === "continue-to-verify", "successful npm should hand off to verify");
  assert(npm.result.spawnGate.gates.npmIntegrityEvidenceReady === true, "npm controlled result should still require runtime npm integrity evidence");
  assert(npm.runtimeGuarantees.willRunNpmInstall === false, "controlled npm result must not run npm");

  const verifyContext = baseContext(plan, {
    runtimeState: {
      previousMutationEvidence: {
        mode: "runtime-previous-mutation-evidence",
        readyForVerify: true,
        itemId: "codex",
        stage: "npm-install",
        source: "domestic",
        sourcePriority: "primary",
        reason: "controlled-guarded-command-finalized",
        afterRunLock: true,
        afterFreshCheck: true,
        blockers: [],
      },
    },
  });
  const verify = await runRealInstallExecutorHandler(verifyStage(), verifyContext);
  assert(verify.ok === true, "controlled successful verify runner result should mark handler ok");
  assert(verify.result.spawnGate.gates.previousMutationEvidenceReady === true, "verify should consume previous mutation evidence");
  assert(verify.result.runner.finalization.result.decision.action === "continue-to-completion-check", "successful verify should continue to completion check");

  const failureContext = baseContext(plan, {
    options: {
      controlledGuardedCommandRunnerResult: {
        ok: false,
        exitCode: 1619,
        stdoutBytes: 5,
        stderrBytes: 99,
        durationMs: 44,
      },
    },
  });
  const failure = await runRealInstallExecutorHandler(installStage(), failureContext);
  assert(failure.ok === false, "failed controlled runner result should keep handler failed");
  assert(failure.reason === "controlled-guarded-command-finalized-failed", "failed controlled runner result should expose failed reason");
  assert(failure.result.runner.finalization.resumeHintWritten === true, "retryable failure should write resume hint");
  assert(failure.result.runner.finalization.result.decision.action === "try-fallback-source", "exit code 1619 should choose fallback");
  assert(fs.existsSync(failure.result.spawnGate.logs.files.resumeHint), "failed controlled result should write resume hint");
  const resumeHint = readJson(failure.result.spawnGate.logs.files.resumeHint);
  assert(resumeHint.mode === "guarded-real-command-resume-hint", "resume hint should use canonical mode");
  assert(resumeHint.nextSource === "fallback", "resume hint should point to fallback source");

  for (const marker of ["installer.marker", "npm.marker", "path-repair.marker"]) {
    assert(!fs.existsSync(path.join(runtimeDir, marker)), `controlled runner result must not create ${marker}`);
  }

  await fsp.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS guarded real command runner controlled result verified");
}

main().catch(async (error) => {
  await fsp.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
