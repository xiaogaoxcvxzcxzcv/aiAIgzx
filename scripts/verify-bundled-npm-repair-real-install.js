const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");

const {
  buildRealInstallExecutionPlan,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const runtimeDir = path.join(root, "runtime", "verify-bundled-npm-repair-real-install");
const commandLogRoot = path.join(runtimeDir, "command-logs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function baseOptions(patch = {}) {
  return {
    root,
    runId: "bundled-npm-repair",
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    commandLogPreparationEnabled: true,
    skipFlipChecklist: true,
    ...patch,
  };
}

function runtimeState(patch = {}) {
  return {
    runLockHeld: true,
    runLock: {
      runId: "bundled-npm-repair",
      lockFile: path.join(runtimeDir, "locks", "run.lock"),
    },
    freshEnvironmentCheckReady: true,
    freshEnvironmentCheckAfterRunLock: true,
    freshEnvironmentCheck: {
      mode: "controlled-fresh-environment-check-evidence",
      runId: "bundled-npm-repair",
      checkedAt: new Date().toISOString(),
      afterRunLock: true,
    },
    ...patch,
  };
}

function handoffOptions(patch = {}) {
  return {
    guardedRealCommandHandlerEnabled: true,
    realCommandRunnerEnabled: false,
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
    postInstallVerifyReady: true,
    pathRepairHandoffReady: true,
    completionCheckReady: true,
    ...patch,
  };
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8"));
  const checkResults = [
    { id: "webview2", name: "WebView2 Runtime", state: "passed" },
    { id: "git", name: "Git", state: "passed" },
    { id: "python", name: "Python", state: "passed" },
    { id: "node", name: "Node.js", state: "passed", version: "24.16.0" },
    { id: "npm", name: "npm", state: "repair", detail: "npm command is broken after Node detection" },
    { id: "claude", name: "Claude Code", state: "install" },
    { id: "codex", name: "Codex", state: "install" },
  ];

  const plan = buildRealInstallExecutionPlan(manifest, checkResults, ["npm", "claude", "codex"], baseOptions());
  const preflightNode = plan.workOrder.items.find((item) => item.itemId === "node");
  const preflightNpm = plan.workOrder.items.find((item) => item.itemId === "npm");
  assert(preflightNode, "repairing bundled npm should keep Node in the executable work order");
  assert(preflightNode.providerRepairRequired === true, "Node should be marked as provider repair for bundled npm");
  assert(preflightNode.repairProviderFor.includes("npm"), "Node provider repair should explain it repairs npm");
  assert(preflightNpm, "npm verify item should remain in the work order");

  const runtimeStages = plan.executorRuntimePlan.stages || [];
  const nodeInstall = runtimeStages.find((stage) => stage.itemId === "node" && stage.stage === "install");
  const npmVerify = runtimeStages.find((stage) => stage.itemId === "npm" && stage.stage === "verify");
  assert(nodeInstall, "runtime should include a Node installer stage when npm is in repair");
  assert(npmVerify, "runtime should include npm verify after Node provider repair");
  assert(npmVerify.verifyOnly === true, "npm bundled verify should be marked verify-only");
  assert(npmVerify.verifyAfterPreviousMutationRequired === false, "npm bundled verify should not require npm self-mutation evidence");
  assert(npmVerify.bundledProviderIds.includes("node"), "npm bundled verify should name Node as provider");

  const verifyResult = await runRealInstallExecutorHandler(npmVerify, {
    plan,
    options: handoffOptions(),
    runtimeState: runtimeState(),
  });
  const blockers = verifyResult.result?.spawnGate?.blockers || verifyResult.blockers || [];
  assert(!blockers.includes("previous-mutation-success-required"), "bundled npm verify must not be blocked by missing self-mutation");
  assert(!blockers.includes("previous-mutation-evidence-missing"), "bundled npm verify must not require previous mutation evidence");
  assert(verifyResult.result?.spawnGate?.gates?.previousMutationEvidenceReady !== false, "bundled npm verify should not expose failed mutation evidence gate");
  assert(verifyResult.result?.runner?.reason === "real-command-runner-disabled", "regression should remain non-spawning in local verification");
  assert(verifyResult.runtimeGuarantees.willRunInstaller === false, "regression must not run installer");
  assert(verifyResult.runtimeGuarantees.willRunNpmInstall === false, "regression must not run npm");
  assert(verifyResult.runtimeGuarantees.willMutateSystem === false, "regression must not mutate system");

  await fs.rm(runtimeDir, { recursive: true, force: true });
  console.log("PASS bundled npm repair real install verified");
}

main().catch(async (error) => {
  await fs.rm(runtimeDir, { recursive: true, force: true }).catch(() => {});
  console.error(error.message);
  process.exit(1);
});
