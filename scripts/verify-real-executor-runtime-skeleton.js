const fs = require("node:fs");
const path = require("node:path");

const {
  buildInstallCapabilities,
  buildRealInstallBlockedSnapshot,
  buildRealInstallExecutionPlan,
  buildRealInstallExecutorHandlerRegistry,
  buildRealInstallExecutorRuntimePlan,
  runRealInstallExecutorHandler,
  runRealInstallExecutorDispatchRuntime,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const capabilities = buildInstallCapabilities(manifest);
  assert(capabilities.executorRuntime?.mode === "real-install-executor-runtime-plan", "install capabilities should expose executor runtime skeleton");
  assert(capabilities.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "install capabilities should expose executor handler registry");
  assert(capabilities.executorHandlerRegistry.missingRegisteredStages.length === 0, "executor handler registry should register every required handler stage");
  assert(capabilities.executorRuntime.canDispatch === false, "executor runtime capability should fail closed");
  assert(capabilities.executorRuntime.willExecute === false, "executor runtime capability must not execute");
  assert(capabilities.executorRuntime.runtimeGuarantees.willMutateSystem === false, "executor runtime capability must guarantee no mutation");

  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"]);
  const registry = buildRealInstallExecutorHandlerRegistry(plan);
  assert(registry.mode === "real-install-executor-handler-registry", "standalone registry should expose canonical mode");
  assert(registry.registeredHandlerCount === registry.handlerStages.length, "standalone registry should register every handler stage");
  assert(registry.handlerNames.includes("downloadInstallerToCacheHandler"), "registry should include download handler");
  assert(registry.handlerNames.includes("verifyCachedInstallerChecksumHandler"), "registry should include checksum handler");
  assert(plan.executorHandlerRegistry?.missingRegisteredStages?.length === 0, "real install plan should carry a complete handler registry");
  assert(plan.executorRuntimePlan?.mode === "real-install-executor-runtime-plan", "real install plan should include runtime skeleton");
  assert(plan.executorRuntimePlan.canDispatch === false, "runtime skeleton should not dispatch while gates are blocked");
  assert(plan.executorRuntimePlan.willExecute === false, "runtime skeleton must not execute");
  assert(plan.executorRuntimePlan.summary.dispatchStageCount === plan.executorDispatchPlan.summary.dispatchStageCount, "runtime skeleton should cover every dispatch stage");
  assert(plan.executorRuntimePlan.summary.blockedStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "runtime skeleton should block every stage by default");
  assert(plan.executorRuntimePlan.summary.registeredHandlerStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "runtime skeleton should know every stage has a registered handler");
  assert(plan.executorRuntimePlan.stages[0].stage === "lock", "runtime skeleton should start with lock");
  assert(plan.executorRuntimePlan.stages[1].stage === "fresh-check", "runtime skeleton should run fresh check before install stages");
  assert(plan.executorRuntimePlan.stages.at(-1).stage === "release-lock", "runtime skeleton should end with release lock");
  assert(plan.executorRuntimePlan.stages.every((stage) => stage.canDispatch === false && stage.willExecute === false), "runtime stages must remain non-dispatching");
  assert(plan.executorRuntimePlan.stages.some((stage) => stage.stage === "npm-install" && stage.handlerName === "runNpmGlobalInstallHandler"), "runtime skeleton should include npm handler rows");
  assert(
    !plan.executorRuntimePlan.stages.some((stage) => stage.stage === "install") ||
      plan.executorRuntimePlan.stages.some((stage) => stage.stage === "install" && stage.handlerName === "runSilentInstallerHandler"),
    "runtime skeleton should bind planned install stages to installer handler",
  );

  const result = await runRealInstallExecutorDispatchRuntime(plan);
  assert(result.mode === "real-install-executor-runtime-result", "runtime runner should expose canonical result mode");
  assert(result.ok === false, "runtime runner should fail closed");
  assert(result.reason === "runtime-dispatch-blocked", "runtime runner should report dispatch gate blocker");
  assert(result.canDispatch === false && result.willExecute === false, "runtime runner must not dispatch or execute");
  assert(result.executedStageCount === 1, "runtime runner should stop at the first blocked stage");
  assert(result.stages[0].stage === "lock", "runtime runner should stop at lock while blocked");
  assert(result.stages[0].status === "blocked-before-dispatch", "runtime runner lock stage should be blocked before dispatch");
  assert(result.runtimeGuarantees.willDownload === false, "runtime runner must not download");
  assert(result.runtimeGuarantees.willRunInstaller === false, "runtime runner must not run installers");
  assert(result.runtimeGuarantees.willRunNpmInstall === false, "runtime runner must not run npm installs");
  assert(result.runtimeGuarantees.willRepairPath === false, "runtime runner must not repair PATH");
  assert(result.runtimeGuarantees.willMutateSystem === false, "runtime runner must not mutate the system");

  const lockProbe = await runRealInstallExecutorHandler(plan.executorRuntimePlan.stages[0], { plan, runtimePlan: plan.executorRuntimePlan, options: {} });
  assert(lockProbe.mode === "real-install-executor-handler-result", "individual handler probe should return canonical handler result");
  assert(lockProbe.reason === "real-run-lock-acquire-blocked", "lock handler probe should fail closed before writing run.lock");
  assert(lockProbe.runtimeGuarantees.willMutateSystem === false, "individual handler probe must guarantee no mutation");

  const probeResult = await runRealInstallExecutorDispatchRuntime(plan, { controlledProbe: true });
  assert(probeResult.reason === "controlled-handler-probe-completed", "controlled runtime probe should invoke registered handlers");
  assert(probeResult.executedStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "controlled runtime probe should visit every runtime stage");
  assert(probeResult.stages[0].result?.reason === "real-run-lock-acquire-blocked", "controlled runtime probe should start at lock handler");
  assert(probeResult.stages[1].result?.reason === "fresh-env-check-probe-only", "controlled runtime probe should run fresh check handler second");
  assert(probeResult.stages.at(-1).stage === "release-lock", "controlled runtime probe should end at release lock");
  assert(probeResult.stages.every((stage) => stage.result?.willExecute === false), "controlled handler probes must remain non-executing");
  assert(probeResult.runtimeGuarantees.willMutateSystem === false, "controlled runtime probe must guarantee no mutation");

  const blockedSnapshot = buildRealInstallBlockedSnapshot(plan);
  assert(blockedSnapshot.executorRuntimePlan?.mode === "real-install-executor-runtime-plan", "blocked snapshot should preserve runtime skeleton");
  assert(blockedSnapshot.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "blocked snapshot should preserve handler registry");
  assert(blockedSnapshot.summary.executorHandlerRegistryMissingStageCount === 0, "blocked snapshot should report no missing registered handlers");
  assert(blockedSnapshot.summary.executorRuntimeStageCount === plan.executorRuntimePlan.summary.dispatchStageCount, "blocked snapshot should summarize runtime stages");
  assert(blockedSnapshot.summary.executorRuntimeBlockedStageCount === plan.executorRuntimePlan.summary.blockedStageCount, "blocked snapshot should summarize blocked runtime stages");
  assert(blockedSnapshot.executorRuntimePlan.runtimeGuarantees.willMutateSystem === false, "blocked snapshot runtime skeleton should guarantee no mutation");

  console.log("PASS real executor runtime skeleton verified");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
