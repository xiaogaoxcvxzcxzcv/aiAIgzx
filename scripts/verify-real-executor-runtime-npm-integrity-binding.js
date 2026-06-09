const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");

const {
  buildInstallerExitCodePolicy,
  buildRealInstallExecutionPlan,
  runRealInstallExecutorDispatchRuntime,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-real-executor-runtime-npm-integrity-binding");
const commandLogRoot = path.join(runtimeDir, "command-logs");
const lockRoot = path.join(runtimeDir, "locks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

function npmCommand(patch = {}) {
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
    ...patch,
  };
  if (!Object.hasOwn(patch, "args")) {
    command.args = ["install", "-g", command.packageSpec || command.package || "", command.registry ? `--registry=${command.registry}` : ""].filter(Boolean);
  }
  return command;
}

function npmStage(command = npmCommand(), patch = {}) {
  return {
    sequence: patch.sequence || 5,
    stage: "npm-install",
    transcriptStageId: patch.transcriptStageId || "npm-integrity-binding:npm-install",
    itemId: patch.itemId || "codex",
    name: patch.name || "Codex",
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

function baseHandoffOptions(patch = {}) {
  return {
    guardedRealCommandHandlerEnabled: true,
    realCommandRunnerEnabled: true,
    commandLogPreparationEnabled: true,
    commandLogRoot,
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
    previousMutationSucceeded: true,
    postInstallVerifyReady: true,
    pathRepairHandoffReady: true,
    completionCheckReady: true,
    ...patch,
  };
}

function runtimeState(patch = {}) {
  return {
    runLockHeld: true,
    runLock: {
      runId: "npm-integrity-binding",
      lockFile: path.join(lockRoot, "npm-integrity-binding", "run.lock"),
    },
    freshEnvironmentCheckReady: true,
    freshEnvironmentCheckAfterRunLock: true,
    freshEnvironmentCheck: {
      mode: "controlled-fresh-environment-check-evidence",
      runId: "npm-integrity-binding",
      checkedAt: new Date().toISOString(),
      afterRunLock: true,
    },
    checksumPassed: true,
    checksumEvidence: {
      mode: "runtime-checksum-evidence",
      passed: true,
      runId: "npm-integrity-binding",
      afterRunLock: true,
      afterFreshCheck: true,
      filePath: path.join(runtimeDir, "not-used-for-npm"),
      checksum: { type: "sha256", value: "0".repeat(64) },
      actual: "0".repeat(64),
    },
    previousMutationSucceeded: true,
    ...patch,
  };
}

function blockerList(handlerResult) {
  return handlerResult.result?.spawnGate?.blockers || handlerResult.blockers || [];
}

function gate(handlerResult) {
  return handlerResult.result?.spawnGate || {};
}

function assertBlockedByNpmEvidence(handlerResult, label, expectedEvidenceBlocker = "") {
  const blockers = blockerList(handlerResult);
  assert(blockers.includes("npm-integrity-evidence-missing"), `${label} should require runtime npm integrity evidence`);
  assert(gate(handlerResult).gates?.npmIntegrityEvidenceReady === false, `${label} should expose failed npm integrity gate`);
  assert(gate(handlerResult).readyExceptExecutor === false, `${label} should not be ready except executor`);
  assert(handlerResult.result?.runner?.plan?.spawnGateClearedExceptExecutor === false, `${label} runner should see uncleared spawn gate`);
  assert(handlerResult.result?.runner?.plan?.blockers.includes("real-command-runner-spawn-gate-not-cleared"), `${label} runner should block uncleared spawn gate`);
  assert(handlerResult.runtimeGuarantees.willRunNpmInstall === false, `${label} must not run npm`);
  assert(handlerResult.runtimeGuarantees.willMutateSystem === false, `${label} must not mutate system`);
  if (expectedEvidenceBlocker) {
    assert(handlerResult.result?.spawnGate?.npmIntegrityEvidence?.blockers?.includes(expectedEvidenceBlocker), `${label} evidence should include ${expectedEvidenceBlocker}`);
  }
}

function assertNpmEvidenceClears(handlerResult, label) {
  const blockers = blockerList(handlerResult);
  assert(!blockers.includes("npm-integrity-evidence-missing"), `${label} should satisfy runtime npm integrity evidence`);
  assert(gate(handlerResult).gates?.npmIntegrityEvidenceReady === true, `${label} should expose ready npm integrity gate`);
  assert(gate(handlerResult).npmIntegrityEvidence?.mode === "runtime-npm-integrity-evidence", `${label} should attach runtime npm evidence`);
  assert(gate(handlerResult).npmIntegrityEvidence?.ready === true, `${label} evidence should be ready`);
  assert(gate(handlerResult).npmIntegrityEvidence?.packageSpec === "@openai/codex@0.50.0", `${label} evidence should preserve package spec`);
  assert(gate(handlerResult).npmIntegrityEvidence?.registry === "https://registry.npmmirror.com", `${label} evidence should preserve registry`);
  assert(gate(handlerResult).npmIntegrityEvidence?.registryPinned === true, `${label} evidence should require registry arg`);
  assert(gate(handlerResult).npmIntegrityEvidence?.packageSpecPinnedInArgs === true, `${label} evidence should require package arg`);
  assert(gate(handlerResult).readyExceptExecutor === true, `${label} should be ready except final executor blocker`);
  assert(handlerResult.result?.runner?.plan?.spawnGateClearedExceptExecutor === true, `${label} runner should see final gates cleared except executor`);
  assert(blockers.length === 1 && blockers[0] === "real-executor-not-implemented", `${label} should keep only final executor blocker`);
  assert(handlerResult.result?.runner?.reason === "real-executor-not-implemented", `${label} should still stop at executor blocker`);
  assert(handlerResult.runtimeGuarantees.willRunNpmInstall === false, `${label} must not run npm`);
  assert(handlerResult.runtimeGuarantees.willMutateSystem === false, `${label} must not mutate system`);
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8"));
  const codexInstall = manifest.items.find((item) => item.id === "codex")?.install?.domestic || {};
  const codexPackageSpec = `${codexInstall.package}@${codexInstall.packageVersion}`;
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    root,
    runId: "npm-integrity-binding",
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    skipFlipChecklist: true,
  });

  const forgedOptionOnly = await runRealInstallExecutorHandler(npmStage(), {
    plan,
    options: baseHandoffOptions({
      npmIntegrityEvidenceReady: true,
    }),
    runtimeState: runtimeState({
      runLockHeld: false,
      freshEnvironmentCheckAfterRunLock: false,
      npmIntegrityEvidence: null,
    }),
  });
  assertBlockedByNpmEvidence(forgedOptionOnly, "payload-only npm integrity", "run-lock-not-held");

  const forgedRuntimeEvidence = await runRealInstallExecutorHandler(npmStage(), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState({
      npmIntegrityEvidence: {
        mode: "runtime-npm-integrity-evidence",
        ready: true,
        packageSpec: "fake@9.9.9",
        registry: "https://evil.invalid",
        integrity: "sha512-fake",
      },
    }),
  });
  assertNpmEvidenceClears(forgedRuntimeEvidence, "command-derived runtime npm integrity");
  assert(forgedRuntimeEvidence.result.spawnGate.npmIntegrityEvidence.packageSpec !== "fake@9.9.9", "handler should rebuild stale npm evidence from the guarded command");
  assert(forgedRuntimeEvidence.result.spawnGate.npmIntegrityEvidence.registry !== "https://evil.invalid", "handler should rebuild forged registry evidence");

  const valid = await runRealInstallExecutorHandler(npmStage(), {
    plan,
    options: baseHandoffOptions({
      runLockHeld: false,
      freshEnvironmentCheckReady: false,
      checksumPassed: false,
    }),
    runtimeState: runtimeState(),
  });
  assertNpmEvidenceClears(valid, "valid npm command");

  const unpinned = await runRealInstallExecutorHandler(npmStage(npmCommand({
    packageVersion: "",
    packageSpec: "@openai/codex",
  })), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState(),
  });
  assertBlockedByNpmEvidence(unpinned, "unpinned npm package", "npm-package-version-not-pinned");
  assert(unpinned.result?.boundaryRow?.allowlist?.allowed === false, "unpinned npm package should also fail command allowlist");

  const missingRegistryArg = await runRealInstallExecutorHandler(npmStage(npmCommand({
    args: ["install", "-g", "@openai/codex@0.50.0"],
  })), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState(),
  });
  assertBlockedByNpmEvidence(missingRegistryArg, "missing npm registry arg", "npm-registry-not-pinned-in-args");
  assert(missingRegistryArg.result?.boundaryRow?.allowlist?.allowed === false, "missing registry arg should fail command allowlist");

  const mismatchedRegistryArg = await runRealInstallExecutorHandler(npmStage(npmCommand({
    registry: "https://registry.npmmirror.com",
    args: ["install", "-g", "@openai/codex@0.50.0", "--registry=https://registry.npmjs.org"],
  })), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState(),
  });
  assertBlockedByNpmEvidence(mismatchedRegistryArg, "mismatched npm registry arg", "npm-registry-not-pinned-in-args");
  assert(mismatchedRegistryArg.result?.boundaryRow?.allowlist?.allowed === false, "mismatched registry arg should fail command allowlist");

  const missingIntegrity = await runRealInstallExecutorHandler(npmStage(npmCommand({
    integrity: "",
  })), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState(),
  });
  assertBlockedByNpmEvidence(missingIntegrity, "missing npm integrity", "npm-integrity-missing");
  assert(missingIntegrity.result?.boundaryRow?.allowlist?.allowed === false, "missing integrity should fail command allowlist");

  const missingPackageArg = await runRealInstallExecutorHandler(npmStage(npmCommand({
    args: ["install", "-g", "--registry=https://registry.npmmirror.com"],
  })), {
    plan,
    options: baseHandoffOptions(),
    runtimeState: runtimeState(),
  });
  assertBlockedByNpmEvidence(missingPackageArg, "missing npm package arg", "npm-package-spec-not-pinned-in-args");
  assert(missingPackageArg.result?.boundaryRow?.allowlist?.allowed === false, "missing package arg should fail command allowlist");

  const dispatch = await runRealInstallExecutorDispatchRuntime({
    ...plan,
    runId: "npm-integrity-binding",
  }, {
    controlledProbe: true,
    controlledRealRunLockEnabled: true,
    controlledFreshEnvironmentCheckEvidence: true,
    freshEnvironmentCheckEvidence: {
      summary: { ready: false, blockingIds: ["codex"] },
      results: [{ id: "codex", state: "missing" }],
    },
    realRunLockRoot: lockRoot,
    transactionLockFile: path.join(lockRoot, "npm-integrity-binding", "run.lock"),
    commandLogPreparationEnabled: true,
    commandLogRoot,
    executorEnabled: true,
    userAuthorized: true,
    authorizationTicketExecutable: false,
    manifestGateAllowed: true,
    desktopOneClick: true,
    adminPolicyKnown: true,
    adminUacApproved: true,
    checksumPassed: true,
    previousMutationSucceeded: true,
    postInstallVerifyReady: true,
    pathRepairHandoffReady: true,
    completionCheckReady: true,
    realCommandRunnerEnabled: true,
    guardedRealCommandHandlerEnabled: true,
  });
  assert(dispatch.reason === "controlled-handler-probe-completed", "runtime controlled probe should complete");
  const npmProbeStage = dispatch.stages.find((stage) => stage.stage === "npm-install" && stage.itemId === "codex");
  assert(npmProbeStage, "runtime probe should include codex npm stage");
  assert(npmProbeStage.runtimeStateBefore?.runLockHeld === true, "npm stage should run after lock is held");
  assert(npmProbeStage.runtimeStateBefore?.freshEnvironmentCheckAfterRunLock === true, "npm stage should run after fresh check evidence");
  assert(npmProbeStage.runtimeStateAfter?.npmIntegrityReady === true, "npm stage should record runtime npm integrity evidence");
  assert(npmProbeStage.runtimeStateAfter?.npmPackageSpec === codexPackageSpec, "runtime state should preserve manifest codex package spec");
  assert(npmProbeStage.runtimeStateAfter?.npmRegistry === codexInstall.registry, "runtime state should preserve manifest npm registry");
  assert(npmProbeStage.result?.result?.spawnGate?.gates?.npmIntegrityEvidenceReady === true, "npm spawn gate should receive runtime npm evidence");
  assert(!npmProbeStage.result.result.spawnGate.blockers.includes("npm-integrity-evidence-missing"), "runtime npm evidence should clear npm integrity blocker");
  assert(npmProbeStage.result.result.spawnGate.blockers.includes("real-executor-not-implemented"), "npm stage should keep final executor blocker");

  assert(dispatch.runtimeGuarantees.willRunInstaller === false, "runtime probe must not run installer");
  assert(dispatch.runtimeGuarantees.willRunNpmInstall === false, "runtime probe must not run npm");
  assert(dispatch.runtimeGuarantees.willRepairPath === false, "runtime probe must not repair PATH");
  assert(dispatch.runtimeGuarantees.willMutateSystem === false, "runtime probe must not mutate system");

  for (const marker of ["installer.marker", "npm.marker", "claude.marker", "codex.marker", "path-repair.marker"]) {
    assert(await fileExists(path.join(runtimeDir, marker)) === false, `npm integrity binding must not create ${marker}`);
  }

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS real executor runtime npm integrity binding verified");
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
