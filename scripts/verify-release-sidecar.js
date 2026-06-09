const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const sidecarPath = path.join(root, "sidecars", "env-sidecar.exe");
const runtimeDir = path.join(root, "runtime", "verify-release-sidecar");
const token = "verify-release-sidecar-token";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertDiagnosticsBundle(diagnostics) {
  assert(diagnostics.filePath, "release diagnostics should return a file path");
  assert(diagnostics.installRunsDir, "release diagnostics should expose install runs dir");
  assert(Array.isArray(diagnostics.installRuns), "release diagnostics should include install runs");
  assert(diagnostics.diagnosticsBundleDir, "release diagnostics should expose a complete diagnostics bundle directory");
  assert(diagnostics.summaryPath, "release diagnostics should expose SUMMARY.txt path");
  assert(diagnostics.runtimeArtifactsPath, "release diagnostics should expose runtime-artifacts.json path");
  assert(diagnostics.runtimeArtifacts?.mode === "sidecar-diagnostics-runtime-artifacts", "release diagnostics should include runtime artifact summary");
  assert(fs.statSync(diagnostics.filePath).isFile(), "release diagnostics report should exist on disk");
  assert(fs.statSync(diagnostics.summaryPath).isFile(), "release diagnostics SUMMARY.txt should exist on disk");
  assert(fs.statSync(diagnostics.runtimeArtifactsPath).isFile(), "release diagnostics runtime-artifacts.json should exist on disk");
  assert(fs.statSync(path.join(diagnostics.diagnosticsBundleDir, "app.log")).isFile(), "release diagnostics bundle should copy app.log");
  for (const artifactDir of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
    assert(
      fs.statSync(path.join(diagnostics.diagnosticsBundleDir, artifactDir)).isDirectory(),
      `release diagnostics bundle should include ${artifactDir} directory even when it is empty`,
    );
  }
  const summaryText = fs.readFileSync(diagnostics.summaryPath, "utf8");
  assert(summaryText.includes("AppLogCopied=true"), "release diagnostics summary should record copied app log");
  assert(summaryText.includes("InstallRunsCopied=true"), "release diagnostics summary should record copied install runs after blocked job snapshot");
}

async function requestJson(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  const payload = await response.json();
  assert(response.ok, `${pathname} returned ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function requestStatus(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  return { status: response.status, payload };
}

async function requestCorsPreflight(baseUrl, pathname) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: "OPTIONS",
    headers: {
      origin: "wails://wails.localhost",
      "access-control-request-method": "GET",
      "access-control-request-headers": "x-ai-toolbox-token,content-type",
    },
  });
  return {
    status: response.status,
    allowOrigin: response.headers.get("access-control-allow-origin") || "",
    allowMethods: response.headers.get("access-control-allow-methods") || "",
    allowHeaders: response.headers.get("access-control-allow-headers") || "",
  };
}

async function waitForStartup(child) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`release sidecar did not announce startup. stdout=${stdout} stderr=${stderr}`));
    }, 6000);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      const line = stdout.split(/\r?\n/).find((entry) => entry.trim().startsWith("{"));
      if (!line) return;
      clearTimeout(timer);
      try {
        resolve(JSON.parse(line));
      } catch (error) {
        reject(error);
      }
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`release sidecar exited early with code ${code}. stdout=${stdout} stderr=${stderr}`));
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function main() {
  assert(fs.existsSync(sidecarPath), "sidecars/env-sidecar.exe is missing; run node scripts\\build-sidecar-sea.js first");
  fs.rmSync(runtimeDir, { recursive: true, force: true });
  fs.mkdirSync(runtimeDir, { recursive: true });

  const child = spawn(sidecarPath, [], {
    cwd: path.dirname(sidecarPath),
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: "0",
      AI_TOOLBOX_SIDECAR_TOKEN: token,
      AI_TOOLBOX_RUNTIME_DIR: runtimeDir,
      AI_TOOLBOX_APP_ROOT: root,
      AI_TOOLBOX_MANIFEST_PATH: path.join(root, "env", "manifest.json"),
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  try {
    const startup = await waitForStartup(child);
    assert(startup.ok === true, "release sidecar startup should be ok");
    assert(startup.baseUrl, "release sidecar should announce baseUrl");
    assert(startup.realInstallEnabled === true, "release sidecar startup should expose the enabled manifest real install switch");
    assert(startup.tokenRequired === true, "release sidecar should require token during desktop launch");
    assert(path.resolve(startup.manifestPath) === path.join(root, "env", "manifest.json"), "release sidecar should use the same env/manifest.json");

    const health = await requestJson(startup.baseUrl, "/health", {
      headers: { "x-ai-toolbox-token": token },
    });
    assert(health.ok === true, "release sidecar health should be ok");
    assert(health.manifestReady === true, "release sidecar health should report manifestReady");
    assert(health.realInstallEnabled === true, "release sidecar health should expose the enabled manifest real install switch");
    assert(health.installCapabilities?.defaultMode === "dry-run", "release sidecar health should keep dry-run as default install mode");
    assert(health.installCapabilities?.realInstall?.realInstallEnabled === true, "release sidecar health should expose the enabled manifest real install switch");
    assert(health.installCapabilities?.realInstall?.executorImplemented === true, "release sidecar health should expose the implemented real install executor");
    assert(health.installCapabilities?.realInstall?.readyForRealInstall === true, "release sidecar health should report manifest data ready for real install");
    assert(health.installCapabilities?.realInstall?.blockers?.some((blocker) => blocker.type === "user-authorization-missing"), "release sidecar health should still require explicit user authorization");
    assert(health.installCapabilities?.realInstall?.blockers?.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "release sidecar health should still require desktop one-click origin");
    assert(health.installCapabilities?.downloadOnly?.enabled === false, "release sidecar health should keep download-only disabled by default");
    assert(health.installCapabilities?.installerExecution?.realExecutor?.canRunInstaller === false, "release sidecar health should block real installer execution");
    assert(health.installCapabilities?.installerExecution?.fixtureExecutor?.fixtureOnly === true, "release sidecar health should expose fixture-only installer execution");
    assert(health.installCapabilities?.installerExecution?.stageDecisionPolicy?.examples?.some((example) => example.action === "try-fallback-source"), "release sidecar health should expose installer stage decision policy");
    assert(health.installCapabilities?.stageDecisionPolicy?.decisions?.some((decision) => decision.action === "continue-to-verify-and-record-reboot"), "release sidecar health should expose canonical stage decision plan");
    assert(health.installCapabilities?.authorizationTicket?.mode === "real-install-authorization-ticket", "release sidecar health should expose authorization ticket contract");
    assert(health.installCapabilities?.authorizationTicket?.issued === false, "release sidecar health should keep authorization ticket unissued by default");
    assert(health.installCapabilities?.npmExecution?.realNpm?.canRunNpmInstall === false, "release sidecar health should block real npm global install execution");
    assert(health.installCapabilities?.npmExecution?.realNpm?.canUseRegistryNetwork === false, "release sidecar health should block real npm registry network");
    assert(health.installCapabilities?.npmExecution?.fixtureNpm?.enabledByDefault === false, "release sidecar health should keep fixture npm execution disabled by default");
    assert(health.installCapabilities?.npmExecution?.fixtureNpm?.fixtureOnly === true, "release sidecar health should expose fixture-only npm execution");
    assert(health.installCapabilities?.pathRepair?.realPathRepair?.canWriteUserPath === false, "release sidecar health should block real user PATH writes");
    assert(health.installCapabilities?.pathRepair?.realPathRepair?.canWriteMachinePath === false, "release sidecar health should block real machine PATH writes");
    assert(health.installCapabilities?.pathRepair?.fixturePathRepair?.enabledByDefault === false, "release sidecar health should keep fixture PATH repair disabled by default");
    assert(health.installCapabilities?.pathRepair?.fixturePathRepair?.fixtureOnly === true, "release sidecar health should expose fixture-only PATH repair");
    assert(health.installCapabilities?.transactionLogging?.realTransactionLogging?.canWriteInstallLogs === true, "release sidecar health should allow guarded install logs inside runtime roots");
    assert(health.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.enabledByDefault === false, "release sidecar health should keep fixture transaction logging disabled by default");
    assert(health.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.fixtureOnly === true, "release sidecar health should expose fixture-only transaction logging");
    assert(health.installCapabilities?.executorStageAudit?.mode === "real-install-executor-stage-audit", "release sidecar health should expose executor stage audit capability");
    assert(health.installCapabilities?.executorStageAudit?.willExecute === false, "release sidecar health executor stage audit capability must be non-executing");
    assert(health.installCapabilities?.executorStageAudit?.stageChecks?.includes("fresh-env-check"), "release sidecar health executor stage audit should require fresh env check");
    assert(health.installCapabilities?.executorStageAudit?.runtimeGuarantees?.willMutateSystem === false, "release sidecar health executor stage audit should guarantee no mutation");
    assert(health.installCapabilities?.realInstallRunLock?.mode === "real-install-run-lock-plan", "release sidecar health should expose real install run lock plan");
    assert(health.installCapabilities?.realInstallRunLock?.willAcquire === false, "release sidecar health run lock plan should not acquire while blocked");
    assert(health.installCapabilities?.executorDispatch?.mode === "real-install-executor-dispatch-plan", "release sidecar health should expose executor dispatch planning");
    assert(health.installCapabilities?.executorDispatch?.canDispatch === false, "release sidecar health executor dispatch should fail closed");
    assert(health.installCapabilities?.executorDispatch?.requiredHandlers?.includes("runSilentInstallerHandler"), "release sidecar health should name future installer handler");
    assert(health.installCapabilities?.executorDispatch?.requiredHandlers?.includes("runNpmGlobalInstallHandler"), "release sidecar health should name future npm handler");
    assert(health.installCapabilities?.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "release sidecar health should expose executor handler registry");
    assert(health.installCapabilities?.executorHandlerRegistry?.missingRegisteredStages?.length === 0, "release sidecar health handler registry should cover every stage");
    assert(health.installCapabilities?.executorRuntime?.mode === "real-install-executor-runtime-plan", "release sidecar health should expose executor runtime skeleton");
    assert(health.installCapabilities?.executorRuntime?.willExecute === false, "release sidecar health executor runtime should not execute");
    assert(health.installCapabilities?.fixtureRunLock?.mode === "fixture-run-lock-contract", "release sidecar health should expose fixture run lock contract");
    assert(health.installCapabilities?.fixtureRunLock?.enabledByDefault === false, "release sidecar health should keep fixture run lock disabled by default");
    assert(health.installCapabilities?.realInstall?.implemented === true, "release sidecar health should expose implemented real install executor");
    assert(health.installCapabilities?.realInstall?.enabled === false, "release sidecar health should keep executor disabled for unissued authorization");
    const rejectedToolLaunch = await requestStatus(startup.baseUrl, "/api/tools/launch", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ toolId: "powershell" }),
    });
    assert(rejectedToolLaunch.status === 400, "release sidecar should reject non-whitelisted tool launch requests");
    assert(rejectedToolLaunch.payload.error === "unsupported-tool", "release sidecar rejected tool launch should expose unsupported-tool");
    assert(rejectedToolLaunch.payload.supportedToolIds?.includes("claude"), "release sidecar tool launch allowlist should include Claude");
    const preflight = await requestCorsPreflight(startup.baseUrl, "/api/env/manifest");
    assert(preflight.status === 204, "release sidecar should answer CORS preflight with 204");
    assert(preflight.allowOrigin === "*", "release sidecar should allow desktop WebView origins");
    assert(preflight.allowMethods.includes("GET") && preflight.allowMethods.includes("POST") && preflight.allowMethods.includes("OPTIONS"), "release sidecar CORS should allow GET/POST/OPTIONS");
    assert(preflight.allowHeaders.toLowerCase().includes("x-ai-toolbox-token"), "release sidecar CORS should allow x-ai-toolbox-token");

    const capabilities = await requestJson(startup.baseUrl, "/api/env/install/capabilities", {
      headers: { "x-ai-toolbox-token": token },
    });
    assert(capabilities.installCapabilities?.mode === "install-capabilities", "release sidecar capabilities endpoint should expose canonical contract");
    assert(capabilities.installCapabilities?.npmExecution?.mode === "npm-execution-contract", "release sidecar capabilities endpoint should expose npm execution contract");
    assert(capabilities.installCapabilities?.npmExecution?.realNpm?.blocker === "real-npm-requires-desktop-one-click-runner", "release sidecar capabilities endpoint should require the desktop one-click runner for real npm");
    assert(capabilities.installCapabilities?.npmExecution?.realNpm?.willMutateSystem === false, "release sidecar capabilities endpoint should keep real npm non-mutating");
    assert(capabilities.installCapabilities?.npmExecution?.fixtureNpm?.requiresExplicitEnablement === true, "release sidecar capabilities endpoint should require explicit fixture npm enablement");
    assert(capabilities.installCapabilities?.npmExecution?.invariants?.includes("package integrity must be pinned before npm install"), "release sidecar capabilities endpoint should expose npm integrity invariant");
    assert(capabilities.installCapabilities?.installerExecution?.stageDecisionPolicy?.examples?.some((example) => example.exitCode === 1602 && example.action === "stop-user-cancelled"), "release sidecar capabilities endpoint should expose user-cancelled stop policy");
    assert(capabilities.installCapabilities?.stageDecisionPolicy?.decisions?.some((decision) => decision.action === "try-fallback-source"), "release sidecar capabilities endpoint should expose fallback decision plan");
    assert(capabilities.installCapabilities?.authorizationTicket?.mode === "real-install-authorization-ticket", "release sidecar capabilities endpoint should expose authorization ticket contract");
    assert(capabilities.installCapabilities?.authorizationTicket?.issued === false, "release sidecar capabilities endpoint should keep authorization ticket unissued by default");
    assert(capabilities.installCapabilities?.pathRepair?.mode === "path-repair-contract", "release sidecar capabilities endpoint should expose PATH repair contract");
    assert(capabilities.installCapabilities?.pathRepair?.realPathRepair?.blocker === "real-path-repair-requires-separate-gated-handoff", "release sidecar capabilities endpoint should expose separate gated PATH repair handoff");
    assert(capabilities.installCapabilities?.pathRepair?.realPathRepair?.willMutateSystem === false, "release sidecar capabilities endpoint should keep real PATH repair non-mutating");
    assert(capabilities.installCapabilities?.pathRepair?.fixturePathRepair?.requiresExplicitEnablement === true, "release sidecar capabilities endpoint should require explicit fixture PATH repair enablement");
    assert(capabilities.installCapabilities?.pathRepair?.invariants?.includes("PATH snapshot must be captured before repair"), "release sidecar capabilities endpoint should expose PATH snapshot invariant");
    assert(capabilities.installCapabilities?.transactionLogging?.mode === "transaction-log-contract", "release sidecar capabilities endpoint should expose transaction logging contract");
    assert(capabilities.installCapabilities?.transactionLogging?.realTransactionLogging?.blocker === "", "release sidecar capabilities endpoint should allow guarded runtime transaction logging");
    assert(capabilities.installCapabilities?.transactionLogging?.realTransactionLogging?.willMutateSystem === false, "release sidecar capabilities endpoint should keep real transaction logging non-mutating");
    assert(capabilities.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.requiresExplicitEnablement === true, "release sidecar capabilities endpoint should require explicit fixture transaction logging enablement");
    assert(capabilities.installCapabilities?.transactionLogging?.invariants?.includes("resume hint must be written when a retryable stage fails"), "release sidecar capabilities endpoint should expose resume hint invariant");
    assert(capabilities.installCapabilities?.commandExecutionBoundary?.mode === "real-command-execution-boundary-contract", "release sidecar capabilities endpoint should expose command execution boundary");
    assert(capabilities.installCapabilities?.commandExecutionBoundary?.canRunRealCommands === false, "release sidecar capabilities endpoint should keep real commands blocked");
    assert(capabilities.installCapabilities?.commandExecutionBoundary?.requiredGates?.includes("admin-uac-policy-known"), "release sidecar command boundary should require admin/UAC policy");
    assert(capabilities.installCapabilities?.commandExecutionBoundary?.requiredGates?.includes("completion-check-login-gate"), "release sidecar command boundary should keep completion check as login gate");
    assert(capabilities.installCapabilities?.commandLogPreparation?.mode === "guarded-real-command-log-preparation-plan", "release sidecar capabilities endpoint should expose command log preparation planning");
    assert(capabilities.installCapabilities?.commandLogPreparation?.canPrepare === false, "release sidecar capabilities endpoint should keep command log preparation disabled by default");
    assert(capabilities.installCapabilities?.commandLogPreparation?.runtimeGuarantees?.willMutateSystem === false, "release sidecar command log preparation should guarantee no mutation");
    assert(capabilities.installCapabilities?.commandSpawnGate?.mode === "guarded-real-command-spawn-gate-plan", "release sidecar capabilities endpoint should expose command spawn gate planning");
    assert(capabilities.installCapabilities?.commandSpawnGate?.willSpawn === false, "release sidecar capabilities endpoint should keep command spawn disabled");
    assert(capabilities.installCapabilities?.commandSpawnGate?.runtimeGuarantees?.willMutateSystem === false, "release sidecar command spawn gate should guarantee no mutation");
    assert(capabilities.installCapabilities?.executorStageAudit?.mode === "real-install-executor-stage-audit", "release sidecar capabilities endpoint should expose executor stage audit capability");
    assert(capabilities.installCapabilities?.executorStageAudit?.canExecute === false, "release sidecar capabilities endpoint executor stage audit should fail closed");
    assert(capabilities.installCapabilities?.executorStageAudit?.runtimeGuarantees?.willDownload === false, "release sidecar capabilities endpoint executor stage audit should guarantee no download");
    assert(capabilities.installCapabilities?.realInstallRunLock?.mode === "real-install-run-lock-plan", "release sidecar capabilities endpoint should expose run lock plan");
    assert(capabilities.installCapabilities?.realInstallRunLock?.canAcquire === false, "release sidecar capabilities endpoint run lock plan should fail closed");
    assert(capabilities.installCapabilities?.executorTranscript?.mode === "real-install-executor-transcript", "release sidecar capabilities endpoint should expose executor transcript plan");
    assert(capabilities.installCapabilities?.executorTranscript?.willExecute === false, "release sidecar capabilities endpoint executor transcript should stay non-executing");
    assert(capabilities.installCapabilities?.executorDispatch?.mode === "real-install-executor-dispatch-plan", "release sidecar capabilities endpoint should expose executor dispatch planning");
    assert(capabilities.installCapabilities?.executorDispatch?.canDispatch === false, "release sidecar capabilities endpoint executor dispatch should fail closed");
    assert(capabilities.installCapabilities?.executorDispatch?.handlerStages?.includes("install"), "release sidecar capabilities endpoint should include installer handler stage");
    assert(capabilities.installCapabilities?.executorDispatch?.handlerStages?.includes("npm-install"), "release sidecar capabilities endpoint should include npm handler stage");
    assert(capabilities.installCapabilities?.executorDispatch?.requiredHandlers?.includes("runSilentInstallerHandler"), "release sidecar capabilities endpoint should name future installer handler");
    assert(capabilities.installCapabilities?.executorDispatch?.requiredHandlers?.includes("runNpmGlobalInstallHandler"), "release sidecar capabilities endpoint should name future npm handler");
    assert(capabilities.installCapabilities?.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "release sidecar capabilities endpoint should expose executor handler registry");
    assert(capabilities.installCapabilities?.executorHandlerRegistry?.registeredHandlerCount === capabilities.installCapabilities?.executorHandlerRegistry?.handlerStages?.length, "release sidecar capabilities endpoint should register every handler stage");
    assert(capabilities.installCapabilities?.executorRuntime?.mode === "real-install-executor-runtime-plan", "release sidecar capabilities endpoint should expose executor runtime skeleton");
    assert(capabilities.installCapabilities?.executorRuntime?.canDispatch === false, "release sidecar capabilities endpoint executor runtime should fail closed");
    assert(capabilities.installCapabilities?.fixtureRunLock?.mode === "fixture-run-lock-contract", "release sidecar capabilities endpoint should expose fixture run lock contract");
    assert(capabilities.installCapabilities?.fixtureRunLock?.allowedStages?.includes("recover-stale"), "release sidecar capabilities endpoint fixture run lock should expose stale recovery");

    const manifest = await requestJson(startup.baseUrl, "/api/env/manifest", {
      headers: { "x-ai-toolbox-token": token },
    });
    assert(Array.isArray(manifest.manifest?.items) && manifest.manifest.items.length === 9, "release sidecar should serve 9 manifest items including optional desktop apps");
    assert(manifest.manifest.items.filter((item) => item.required !== false).length === 7, "release sidecar should keep 7 required P0 manifest items");
    assert(manifest.manifest.items.some((item) => item.id === "claude-desktop" && item.required === false), "release sidecar should include optional Claude desktop app");
    assert(manifest.manifest.items.some((item) => item.id === "codex-desktop" && item.required === false), "release sidecar should include optional Codex desktop app");
    assert(manifest.manifest.defaultSource === "domestic", "release sidecar should keep domestic source first");
    assert(manifest.manifest.fallbackSource === "global", "release sidecar should keep global fallback");
    const localInstallFixtureResults = (manifest.manifest.items || []).map((item) => ({
      id: item.id,
      name: item.name,
      order: item.order,
      state: ["node", "npm", "codex"].includes(item.id) ? "install" : "passed",
      detail: ["node", "npm", "codex"].includes(item.id) ? "fixture missing" : "fixture passed",
    }));

    const realPlan = await requestJson(startup.baseUrl, "/api/env/install/plan", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ ids: ["codex"], results: localInstallFixtureResults }),
    });
    assert(realPlan.plan?.mode === "real-install-plan", "release sidecar should expose a real install plan");
    assert(realPlan.plan?.willExecute === false, "release sidecar real install plan must not execute");
    assert(realPlan.plan?.allowed === false, "release sidecar real install plan should stay blocked");
    assert(realPlan.plan?.executor?.implemented === true, "release sidecar real install plan should expose implemented executor");
    assert(realPlan.plan?.executor?.enabled === false, "release sidecar real install plan should keep executor disabled without per-run authorization");
    assert(realPlan.plan?.authorizationTicket?.issued === false, "release sidecar real install plan should include non-issued authorization ticket");
    assert(realPlan.plan?.gate?.blockers?.some((blocker) => blocker.type === "user-authorization-missing"), "release sidecar real install plan should block missing user authorization");
    assert(realPlan.plan?.gate?.blockers?.some((blocker) => blocker.type === "authorization-ticket-missing"), "release sidecar real install plan should block missing authorization ticket");
    assert(
      JSON.stringify(realPlan.plan?.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "release sidecar should expand Codex install to Node and npm dependencies",
    );
    assert(realPlan.plan?.steps?.every((step) => step.attempts?.[0]?.source === "domestic"), "release sidecar install plan should keep domestic source first");
    assert(realPlan.plan?.steps?.some((step) => step.attempts?.some((attempt) => attempt.source === "global")), "release sidecar install plan should include global fallback");
    assert(realPlan.plan?.steps?.every((step) => step.attempts?.every((attempt) => attempt.stagePlan?.every((stage) => stage.willExecute === false))), "release sidecar install plan stages must stay non-executing");
    assert(realPlan.plan?.executorStageAudit?.mode === "real-install-executor-stage-audit", "release sidecar real install plan should include executor stage audit");
    assert(realPlan.plan?.executorStageAudit?.willExecute === false, "release sidecar executor stage audit must stay non-executing");
    assert(realPlan.plan?.executorStageAudit?.summary?.stageCount === realPlan.plan?.runnerPlan?.stageCount, "release sidecar executor stage audit should cover every runner stage");
    assert(realPlan.plan?.executorStageAudit?.summary?.failedCheckCount > 0, "release sidecar executor stage audit should report failed pre-execution checks");
    const executorAuditInstallRows = realPlan.plan?.executorStageAudit?.stageRows?.filter((row) => row.stage === "install") || [];
    assert(
      executorAuditInstallRows.every((row) => row.preExecutionChecks?.some((check) => check.key === "checksum-passed-before-install")),
      "release sidecar executor audit should require checksum before installer stages when installer stages are planned",
    );
    assert(realPlan.plan?.executorStageAudit?.stageRows?.some((row) => row.stage === "npm-install" && row.preExecutionChecks?.some((check) => check.key === "package-integrity-pinned")), "release sidecar executor audit should require npm integrity before npm install stages");
    assert(realPlan.plan?.lockPlan?.mode === "real-install-run-lock-plan", "release sidecar real install plan should include run lock plan");
    assert(realPlan.plan?.lockPlan?.willAcquire === false, "release sidecar real install run lock plan must not acquire while blocked");
    assert(realPlan.plan?.executorTranscript?.mode === "real-install-executor-transcript", "release sidecar real install plan should include executor transcript");
    assert(realPlan.plan?.executorTranscript?.transcript?.[0]?.stage === "lock", "release sidecar executor transcript should start with lock");
    assert(realPlan.plan?.executorTranscript?.transcript?.[1]?.stage === "fresh-check", "release sidecar executor transcript should run fresh check before install stages");
    assert(realPlan.plan?.executorTranscript?.transcript?.at(-1)?.stage === "release-lock", "release sidecar executor transcript should release lock last");
    assert(realPlan.plan?.executorHandlerMap?.mode === "real-install-executor-handler-map", "release sidecar real install plan should expose executor handler map");
    assert(realPlan.plan?.executorHandlerMap?.missingHandlerStages?.length === 0, "release sidecar handler map should cover every transcript stage");
    assert(realPlan.plan?.executorHandlerMap?.handlers?.install?.handlerName === "runSilentInstallerHandler", "release sidecar install stages should map to silent installer handler");
    assert(realPlan.plan?.executorHandlerMap?.handlers?.["npm-install"]?.handlerName === "runNpmGlobalInstallHandler", "release sidecar npm stages should map to npm global install handler");
    assert(realPlan.plan?.executorDispatchPlan?.mode === "real-install-executor-dispatch-plan", "release sidecar real install plan should expose executor dispatch plan");
    assert(realPlan.plan?.executorDispatchPlan?.canDispatch === true && realPlan.plan?.executorDispatchPlan?.willExecute === true, "release sidecar executor dispatch map should be implemented before runtime authorization");
    assert(realPlan.plan?.executorDispatchPlan?.summary?.dispatchStageCount === realPlan.plan?.executorTranscript?.stageCount, "release sidecar executor dispatch should cover every transcript stage");
    const releaseDispatchRows = realPlan.plan?.executorDispatchPlan?.dispatchRows || [];
    assert(
      !releaseDispatchRows.some((row) => row.stage === "install") ||
        releaseDispatchRows.some((row) => row.stage === "install" && row.handlerName === "runSilentInstallerHandler"),
      "release sidecar dispatch should bind planned install stages to installer handler",
    );
    assert(realPlan.plan?.executorDispatchPlan?.dispatchRows?.some((row) => row.stage === "npm-install" && row.handlerName === "runNpmGlobalInstallHandler"), "release sidecar dispatch should bind npm stages to npm handler");
    assert(realPlan.plan?.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "release sidecar real install plan should expose executor handler registry");
    assert(realPlan.plan?.executorHandlerRegistry?.missingRegisteredStages?.length === 0, "release sidecar real install plan handler registry should cover every stage");
    assert(realPlan.plan?.executorRuntimePlan?.mode === "real-install-executor-runtime-plan", "release sidecar real install plan should expose executor runtime skeleton");
    assert(realPlan.plan?.executorRuntimePlan?.canDispatch === false && realPlan.plan?.executorRuntimePlan?.willExecute === false, "release sidecar executor runtime must stay non-dispatching without authorization");
    assert(realPlan.plan?.executorRuntimePlan?.summary?.dispatchStageCount === realPlan.plan?.executorDispatchPlan?.summary?.dispatchStageCount, "release sidecar executor runtime should cover every dispatch stage");
    assert(realPlan.plan?.commandExecutionBoundaryPlan?.mode === "real-command-execution-boundary-plan", "release sidecar real install plan should expose command execution boundary plan");
    assert(realPlan.plan?.commandExecutionBoundaryPlan?.summary?.rowCount >= 1, "release sidecar command boundary should include command handoff rows");
    assert(realPlan.plan?.commandExecutionBoundaryPlan?.summary?.installerRowCount >= 1 || realPlan.plan?.commandExecutionBoundaryPlan?.summary?.npmRowCount >= 1, "release sidecar command boundary should include installer or npm rows for current missing items");
    assert(realPlan.plan?.commandExecutionBoundaryPlan?.rows?.some((row) => row.stage === "verify" && row.allowlist?.policy === "post-install-verify-read-only"), "release sidecar command boundary should keep verify rows read-only");
    assert(realPlan.plan?.commandRunnerPreflightPlan?.mode === "guarded-real-command-runner-preflight-plan", "release sidecar real install plan should expose guarded command runner preflight plan");
    assert(realPlan.plan?.commandRunnerPreflightPlan?.summary?.rowCount === realPlan.plan?.commandExecutionBoundaryPlan?.summary?.rowCount, "release sidecar runner preflight should cover command boundary rows");
    assert(realPlan.plan?.commandRunnerPreflightPlan?.rows?.every((row) => row.willSpawn === false), "release sidecar runner preflight must not spawn commands");
    assert(realPlan.plan?.commandLogPreparationPlan?.mode === "guarded-real-command-log-preparation-plan", "release sidecar real install plan should expose command log preparation plan");
    assert(realPlan.plan?.commandLogPreparationPlan?.summary?.rowCount === realPlan.plan?.commandRunnerPreflightPlan?.summary?.rowCount, "release sidecar command log preparation should cover runner preflight rows");
    assert(realPlan.plan?.commandLogPreparationPlan?.runtimeGuarantees?.willMutateSystem === false, "release sidecar command log preparation must not mutate system");
    assert(realPlan.plan?.commandSpawnGatePlan?.mode === "guarded-real-command-spawn-gate-plan", "release sidecar real install plan should expose command spawn gate plan");
    assert(realPlan.plan?.commandSpawnGatePlan?.summary?.rowCount === realPlan.plan?.commandLogPreparationPlan?.summary?.rowCount, "release sidecar command spawn gate should cover command log preparation rows");
    assert(realPlan.plan?.commandSpawnGatePlan?.willSpawn === false, "release sidecar command spawn gate must not spawn commands");
    assert(realPlan.plan?.commandSpawnGatePlan?.runtimeGuarantees?.willMutateSystem === false, "release sidecar command spawn gate must not mutate system");
    const decisionStages = realPlan.plan?.runnerPlan?.items
      ?.flatMap((item) => item.attempts?.flatMap((attempt) => attempt.stages?.filter((stage) => ["install", "npm-install"].includes(stage.name)) || []) || []) || [];
    assert(decisionStages.length > 0, "release sidecar runner should include install/npm decision stages");
    assert(decisionStages.every((stage) => stage.decisionPlan?.mode === "real-install-stage-decision-plan"), "release sidecar install/npm runner stages should carry decision plans");
    assert(decisionStages.some((stage) => stage.decisionPlan.decisions.some((decision) => decision.action === "try-fallback-source")), "release sidecar runner decision plans should include fallback action");
    const codexStep = realPlan.plan?.steps?.find((step) => step.id === "codex");
    const codexDomestic = codexStep?.attempts?.find((attempt) => attempt.source === "domestic");
    const codexGlobal = codexStep?.attempts?.find((attempt) => attempt.source === "global");
    assert(codexDomestic?.commandPlan?.kind === "npm", "release sidecar should plan Codex domestic npm install command");
    assert(codexDomestic.commandPlan.args.includes("install") && codexDomestic.commandPlan.args.includes("-g"), "release sidecar Codex domestic command should use npm global install");
    assert(codexDomestic.commandPlan.args.includes("@openai/codex@0.137.0"), "release sidecar Codex domestic command should pin package version");
    assert(codexDomestic.commandPlan.args.includes("--registry=https://registry.npmmirror.com"), "release sidecar Codex domestic command should pin domestic registry");
    assert(codexDomestic.commandPlan.integrity === "sha512-1jUsCnzDBwv7Z4VFZajIlsz41fC18qg6d5qK4PEZhiUk0zJHS90/uGBA70aQPUJLTUZShvyKVAANjw6J/D9eYQ==", "release sidecar Codex domestic command should carry integrity metadata");
    assert(codexDomestic.commandPlan.exitCodePolicy?.kind === "npm", "release sidecar Codex domestic command should carry npm exit code policy");
    assert(codexDomestic.stagePlan.find((stage) => stage.name === "npm-install")?.exitCodePolicy?.kind === "npm", "release sidecar Codex domestic stage should carry npm exit code policy");
    assert(codexGlobal?.commandPlan?.kind === "npm", "release sidecar should plan Codex global npm install command");
    assert(codexGlobal.commandPlan.args.includes("@openai/codex@0.137.0"), "release sidecar Codex global command should pin package version");
    assert(codexGlobal.commandPlan.args.includes("--registry=https://registry.npmjs.org"), "release sidecar Codex global command should pin global registry");
    const installStages = realPlan.plan?.steps?.flatMap((step) => step.attempts?.flatMap((attempt) => attempt.stagePlan?.filter((stage) => stage.name === "install") || []) || []) || [];
    assert(installStages.every((stage) => ["msi", "exe"].includes(stage.exitCodePolicy?.kind)), "release sidecar install stages should carry MSI/EXE exit code policies when present");
    assert(installStages.filter((stage) => stage.exitCodePolicy?.kind === "msi").every((stage) => stage.exitCodePolicy.rebootSuccessCodes.includes(3010)), "release sidecar MSI policies should include reboot success code when MSI stages are present");

    const forbiddenRealInstall = await requestStatus(startup.baseUrl, "/api/env/install", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ ids: ["codex"], realInstall: true }),
    });
    assert(forbiddenRealInstall.status === 403, "release sidecar should reject explicit real install requests");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.mode === "real-install-blocked-snapshot", "release sidecar should return a real install blocked snapshot");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.reason === "user-authorization-missing", "release sidecar blocked snapshot should expose missing user authorization as the primary blocker");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.willExecute === false, "release sidecar blocked snapshot must stay non-executing");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.blockedStageCount === forbiddenRealInstall.payload.plan?.runnerPlan?.stageCount, "release sidecar blocked snapshot should report all stages blocked");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorStageAudit?.mode === "real-install-executor-stage-audit", "release sidecar blocked snapshot should preserve executor stage audit");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorStageAudit?.willExecute === false, "release sidecar blocked snapshot executor stage audit must stay non-executing");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorAuditFailedCheckCount === forbiddenRealInstall.payload.plan?.executorStageAudit?.summary?.failedCheckCount, "release sidecar blocked snapshot should summarize executor audit failures");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorTranscript?.mode === "real-install-executor-transcript", "release sidecar blocked snapshot should preserve executor transcript");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorTranscriptStageCount === forbiddenRealInstall.payload.plan?.executorTranscript?.stageCount, "release sidecar blocked snapshot should summarize executor transcript stages");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorHandlerMap?.mode === "real-install-executor-handler-map", "release sidecar blocked snapshot should preserve executor handler map");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorDispatchPlan?.mode === "real-install-executor-dispatch-plan", "release sidecar blocked snapshot should preserve executor dispatch plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorDispatchStageCount === forbiddenRealInstall.payload.plan?.executorDispatchPlan?.summary?.dispatchStageCount, "release sidecar blocked snapshot should summarize executor dispatch stages");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorDispatchMissingHandlerStageCount === 0, "release sidecar blocked snapshot should report no missing executor dispatch handlers");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "release sidecar blocked snapshot should preserve executor handler registry");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorHandlerRegistryMissingStageCount === 0, "release sidecar blocked snapshot should report no missing registered handler stages");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorRuntimePlan?.mode === "real-install-executor-runtime-plan", "release sidecar blocked snapshot should preserve executor runtime skeleton");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorRuntimeStageCount === forbiddenRealInstall.payload.plan?.executorRuntimePlan?.summary?.dispatchStageCount, "release sidecar blocked snapshot should summarize executor runtime stages");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.commandExecutionBoundaryPlan?.mode === "real-command-execution-boundary-plan", "release sidecar blocked snapshot should preserve command execution boundary plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandBoundaryRowCount === forbiddenRealInstall.payload.plan?.commandExecutionBoundaryPlan?.summary?.rowCount, "release sidecar blocked snapshot should summarize command boundary rows");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandBoundaryFailedGateCount === forbiddenRealInstall.payload.plan?.commandExecutionBoundaryPlan?.summary?.failedGateCount, "release sidecar blocked snapshot should summarize command boundary failures");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.commandRunnerPreflightPlan?.mode === "guarded-real-command-runner-preflight-plan", "release sidecar blocked snapshot should preserve guarded command runner preflight plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandRunnerPreflightRowCount === forbiddenRealInstall.payload.plan?.commandRunnerPreflightPlan?.summary?.rowCount, "release sidecar blocked snapshot should summarize guarded command runner preflight rows");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandRunnerPreflightBlockerCount === forbiddenRealInstall.payload.plan?.commandRunnerPreflightPlan?.summary?.blockerCount, "release sidecar blocked snapshot should summarize guarded command runner preflight blockers");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.commandLogPreparationPlan?.mode === "guarded-real-command-log-preparation-plan", "release sidecar blocked snapshot should preserve command log preparation plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandLogPreparationRowCount === forbiddenRealInstall.payload.plan?.commandLogPreparationPlan?.summary?.rowCount, "release sidecar blocked snapshot should summarize command log preparation rows");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandLogPreparationBlockerCount === forbiddenRealInstall.payload.plan?.commandLogPreparationPlan?.summary?.blockerCount, "release sidecar blocked snapshot should summarize command log preparation blockers");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.commandSpawnGatePlan?.mode === "guarded-real-command-spawn-gate-plan", "release sidecar blocked snapshot should preserve command spawn gate plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandSpawnGateRowCount === forbiddenRealInstall.payload.plan?.commandSpawnGatePlan?.summary?.rowCount, "release sidecar blocked snapshot should summarize command spawn gate rows");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandSpawnGateBlockerCount === forbiddenRealInstall.payload.plan?.commandSpawnGatePlan?.summary?.blockerCount, "release sidecar blocked snapshot should summarize command spawn gate blockers");
    assert(forbiddenRealInstall.payload.lockPlan?.mode === "real-install-run-lock-plan", "release sidecar rejected real install should return run lock plan");
    assert(forbiddenRealInstall.payload.job?.mode === "real-install-blocked", "release sidecar rejected real install should create blocked job snapshot");
    assert(forbiddenRealInstall.payload.job?.status === "failed", "release sidecar rejected real install should not create a running real install job");
    assert(forbiddenRealInstall.payload.job?.realInstallBlocked === true, "release sidecar blocked real-install job should mark realInstallBlocked");
    assert(forbiddenRealInstall.payload.job?.realInstallLockPlan?.willAcquire === false, "release sidecar blocked real-install job should keep lock non-acquiring");
    assert(forbiddenRealInstall.payload.job?.snapshotPath, "release sidecar blocked real-install job should expose snapshot path");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willDownload === false, "release sidecar blocked snapshot should guarantee no download");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willRunInstaller === false, "release sidecar blocked snapshot should guarantee no installer execution");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willRunNpmInstall === false, "release sidecar blocked snapshot should guarantee no npm install");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willRepairPath === false, "release sidecar blocked snapshot should guarantee no PATH repair");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willMutateSystem === false, "release sidecar blocked snapshot should guarantee no system mutation");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.authorizationTicket?.issued === false, "release sidecar blocked snapshot should preserve non-issued authorization ticket");
    const blockedInstallStages = forbiddenRealInstall.payload.blockedSnapshot?.items
      ?.flatMap((item) => item.attempts?.flatMap((attempt) => attempt.stages?.filter((stage) => stage.name === "install") || []) || []) || [];
    assert(blockedInstallStages.every((stage) => ["msi", "exe"].includes(stage.exitCodePolicy?.kind)), "release sidecar blocked snapshot should preserve installer exit code policies when install stages are present");
    const blockedNpmStages = forbiddenRealInstall.payload.blockedSnapshot?.items
      ?.flatMap((item) => item.attempts?.flatMap((attempt) => attempt.stages?.filter((stage) => stage.name === "npm-install") || []) || []) || [];
    assert(blockedNpmStages.every((stage) => stage.exitCodePolicy?.kind === "npm"), "release sidecar blocked snapshot should preserve npm exit code policies when npm stages are present");
    assert(blockedNpmStages.every((stage) => stage.decisionPlan?.mode === "real-install-stage-decision-plan"), "release sidecar blocked snapshot should preserve npm stage decision plans when npm stages are present");
    const blockedCodexStage = forbiddenRealInstall.payload.blockedSnapshot?.items
      ?.find((item) => item.itemId === "codex")
      ?.attempts?.[0]
      ?.stages?.find((stage) => stage.name === "npm-install");
    if (blockedCodexStage) {
      assert(blockedCodexStage.exitCodePolicy?.kind === "npm", "release sidecar blocked snapshot should preserve Codex npm exit code policy");
      assert(blockedCodexStage.decisionPlan?.mode === "real-install-stage-decision-plan", "release sidecar blocked snapshot should preserve Codex stage decision plan");
    } else {
      assert(forbiddenRealInstall.payload.plan?.summary?.installCount === 0, "release sidecar blocked snapshot may omit Codex npm stage only when the current environment has no install candidates");
    }

    const diagnostics = await requestJson(startup.baseUrl, "/api/diagnostics/export", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
    });
    assertDiagnosticsBundle(diagnostics);
    assert(diagnostics.installRuns.some((run) => run.runId === forbiddenRealInstall.payload.job.runId && run.realInstallBlocked === true), "release diagnostics should include blocked real-install run snapshot");

    console.log("PASS release sidecar health verified");
  } finally {
    child.kill();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
