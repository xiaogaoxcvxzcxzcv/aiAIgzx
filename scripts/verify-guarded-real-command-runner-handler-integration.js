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
const runtimeDir = path.join(root, "runtime", "verify-guarded-real-command-runner-handler-integration");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function baseStage(stage, patch = {}) {
  return {
    sequence: patch.sequence || 1,
    stage,
    transcriptStageId: patch.transcriptStageId || `guarded:${stage}`,
    itemId: patch.itemId || "guarded-node",
    name: patch.name || "Guarded Node",
    source: patch.source || "domestic",
    sourcePriority: patch.sourcePriority || "primary",
    fallbackTriggerOnFailure: true,
    requiresAdmin: false,
    handlerName: patch.handlerName || "",
    handlerContract: patch.handlerContract || "",
  };
}

function installStage() {
  const command = {
    kind: "exe",
    command: path.join(runtimeDir, "Node-x64.exe"),
    args: ["/quiet", "/norestart"],
    timeoutMs: 900000,
  };
  return {
    ...baseStage("install", {
      itemId: "node",
      name: "Node.js",
      handlerName: "runSilentInstallerHandler",
      handlerContract: "msi-exe-silent-installer",
    }),
    command,
    exitCodePolicy: buildInstallerExitCodePolicy(command, { type: "exe" }),
  };
}

function npmStage() {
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
    ...baseStage("npm-install", {
      sequence: 2,
      itemId: "codex",
      name: "Codex",
      handlerName: "runNpmGlobalInstallHandler",
      handlerContract: "npm-global-install",
    }),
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
    ...baseStage("verify", {
      sequence: 3,
      itemId: "codex",
      name: "Codex",
      handlerName: "runPostInstallVerifyHandler",
      handlerContract: "post-install-verify-gate",
    }),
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

function assertGuardedHandoff(handlerResult, expected = {}) {
  assert(handlerResult.mode === "real-install-executor-handler-result", `${expected.label} should return canonical handler result`);
  assert(handlerResult.ok === false, `${expected.label} should remain blocked`);
  assert(handlerResult.result?.mode === "guarded-real-command-handler-handoff", `${expected.label} should expose guarded handler handoff`);
  assert(handlerResult.result?.runner?.mode === "guarded-real-command-runner", `${expected.label} should call guarded real command runner`);
  assert(handlerResult.result?.runner?.reason === "real-executor-not-implemented", `${expected.label} should stop on executor blocker`);
  assert(handlerResult.result?.runner?.plan?.logsReady === true, `${expected.label} runner should require prepared logs`);
  assert(handlerResult.result?.runner?.plan?.spawnGateClearedExceptExecutor === true, `${expected.label} runner should see final gates cleared except executor`);
  assert(handlerResult.result?.runner?.plan?.allowlist?.allowed === true, `${expected.label} runner should repeat allowlist successfully`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.mode === "guarded-real-command-spawn-plan", `${expected.label} runner should expose spawn plan`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.shell === false, `${expected.label} spawn plan should force shell false`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.windowsHide === true, `${expected.label} spawn plan should hide process windows`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.stdioPlan?.stdoutFile === handlerResult.result.spawnGate.logs.files.stdout, `${expected.label} spawn plan should bind stdout log`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.stdioPlan?.stderrFile === handlerResult.result.spawnGate.logs.files.stderr, `${expected.label} spawn plan should bind stderr log`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.finalizationPlan?.afterSnapshot === handlerResult.result.spawnGate.logs.files.afterSnapshot, `${expected.label} runner finalization should use spawn gate after snapshot`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.finalizationPlan?.resumeHint === handlerResult.result.spawnGate.logs.files.resumeHint, `${expected.label} runner finalization should use spawn gate resume hint`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.handoffPlan?.verifyMustPassBeforeNextItem === true, `${expected.label} runner should preserve verify gate handoff`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.mutationScope?.willMutateSystem === false, `${expected.label} runner mutation scope should stay false`);
  assert(handlerResult.result?.runner?.plan?.spawnPlan?.sourceAttempt?.sourcePriority === "primary", `${expected.label} runner should preserve source priority`);
  assert(handlerResult.result?.spawnGate?.mode === "guarded-real-command-spawn-gate", `${expected.label} should build spawn gate`);
  assert(handlerResult.result?.spawnGate?.blockers.length === 1, `${expected.label} spawn gate should have one blocker`);
  assert(handlerResult.result?.spawnGate?.blockers[0] === "real-executor-not-implemented", `${expected.label} spawn gate should block only missing executor`);
  assert(handlerResult.result?.logPreparation?.ok === true, `${expected.label} should prepare command log placeholders`);
  assert(handlerResult.willExecute === false, `${expected.label} handler must not execute`);
  assert(handlerResult.runtimeGuarantees.willMutateSystem === false, `${expected.label} must not mutate system`);
  assert(handlerResult.runtimeGuarantees.willRunInstaller === false, `${expected.label} must not run installer`);
  assert(handlerResult.runtimeGuarantees.willRunNpmInstall === false, `${expected.label} must not run npm`);
  assert(handlerResult.runtimeGuarantees.willRepairPath === false, `${expected.label} must not repair PATH`);
  assert(handlerResult.result.logPreparation.runtimeGuarantees.willWriteCommandLogPlaceholders === true, `${expected.label} may write controlled command log placeholders only`);

  const files = handlerResult.result.spawnGate.logs.files;
  assert(fs.existsSync(files.beforeSnapshot), `${expected.label} should write before snapshot placeholder`);
  assert(fs.existsSync(files.stdout), `${expected.label} should write stdout placeholder`);
  assert(fs.existsSync(files.stderr), `${expected.label} should write stderr placeholder`);
  assert(fs.existsSync(files.events), `${expected.label} should write event placeholder`);
  assert(!fs.existsSync(files.afterSnapshot), `${expected.label} must not write after snapshot before command completion`);
  assert(!fs.existsSync(files.resumeHint), `${expected.label} must not write resume hint while blocked before spawn`);
}

async function main() {
  await fsp.rm(runtimeDir, { recursive: true, force: true });
  await fsp.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    root,
    runId: "handler-guarded-integration",
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    skipFlipChecklist: true,
  });
  const context = {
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
      previousMutationSucceeded: true,
      postInstallVerifyReady: true,
      pathRepairHandoffReady: true,
      completionCheckReady: true,
    },
    runtimeState: {
      runLockHeld: true,
      runLock: {
        runId: "handler-guarded-integration",
        lockFile: path.join(runtimeDir, "locks", "run.lock"),
      },
      freshEnvironmentCheckReady: true,
      freshEnvironmentCheckAfterRunLock: true,
      freshEnvironmentCheck: {
        mode: "controlled-fresh-environment-check-evidence",
        runId: "handler-guarded-integration",
        checkedAt: new Date().toISOString(),
        afterRunLock: true,
      },
      checksumPassed: true,
      checksumEvidence: {
        mode: "runtime-checksum-evidence",
        passed: true,
        runId: "handler-guarded-integration",
        afterRunLock: true,
        afterFreshCheck: true,
        filePath: path.join(runtimeDir, "Node-x64.exe"),
        checksum: { type: "sha256", value: "0".repeat(64) },
        actual: "0".repeat(64),
      },
      previousMutationEvidence: {
        mode: "runtime-previous-mutation-evidence",
        readyForVerify: true,
        itemId: "codex",
        stage: "npm-install",
        source: "domestic",
        sourcePriority: "primary",
        reason: "controlled-previous-mutation-succeeded",
        afterRunLock: true,
        afterFreshCheck: true,
        blockers: [],
      },
    },
  };

  const installer = await runRealInstallExecutorHandler(installStage(), context);
  assertGuardedHandoff(installer, { label: "installer handler" });

  const npm = await runRealInstallExecutorHandler(npmStage(), context);
  assertGuardedHandoff(npm, { label: "npm handler" });
  assert(npm.result.boundaryRow.packageSpec === "@openai/codex@0.50.0", "npm handoff should preserve pinned package spec");
  assert(npm.result.boundaryRow.registryPinned === true, "npm handoff should preserve pinned registry");
  assert(npm.result.boundaryRow.integrityPinned === true, "npm handoff should preserve integrity metadata");
  assert(npm.result.runner.plan.packageSpec === "@openai/codex@0.50.0", "npm runner plan should preserve pinned package spec");
  assert(npm.result.runner.plan.spawnPlan.envPlan.inheritMode === "allowlist", "npm runner env plan should be allowlisted");
  assert(npm.result.runner.plan.spawnPlan.exitCodePolicy.kind === "npm", "npm runner plan should preserve npm exit code policy");

  const verify = await runRealInstallExecutorHandler(verifyStage(), context);
  assertGuardedHandoff(verify, { label: "verify handler" });
  assert(verify.result.spawnGate.gates.previousMutationEvidenceReady === true, "verify handoff should consume runtime previous mutation evidence");
  assert(verify.result.spawnGate.previousMutationEvidence?.itemId === "codex", "verify handoff should bind previous mutation evidence to codex");
  assert(verify.result.boundaryRow.commandKind === "verify", "verify handoff should use read-only verify command kind");
  assert(verify.result.runner.plan.allowlist.policy === "post-install-verify-read-only", "verify handoff should use read-only allowlist policy");

  const markers = [
    "installer.marker",
    "claude.marker",
    "path-repair.marker",
  ];
  for (const marker of markers) {
    assert(!fs.existsSync(path.join(runtimeDir, marker)), `guarded handoff must not create ${marker}`);
  }

  console.log("PASS guarded real command runner handler integration verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
