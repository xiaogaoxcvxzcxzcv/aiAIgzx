const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const requiredFiles = [
  "main.go",
  "app.go",
  "wails.json",
  "frontend/dist/index.html",
  "frontend/dist/src/app/app.js",
  "frontend/dist/src/app/desktop-bridge.js",
  "frontend/dist/src/styles/app.css",
  "env/manifest.json",
  "sidecar-src/dev-sidecar.js",
  "sidecars/README.md",
  "START-P0-VM-SMOKE-HANDOFF.cmd",
  "COPY-P0-VM-SMOKE-TRANSFER.cmd",
  "COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd",
  "OPEN-VM-SMOKE-RETURN-INBOX.cmd",
  "RUN-LOCAL-REAL-INSTALL-SMOKE.cmd",
  "OPEN-CUSTOMER-REAL-USE-HANDOFF.cmd",
  "IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd",
  "OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd",
  "ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd",
  "scripts/build-desktop.js",
  "scripts/build-sidecar-sea.js",
  "scripts/verify-desktop-bootstrap.js",
  "scripts/verify-desktop-embedded-sidecar.js",
  "scripts/verify-desktop-env-check.js",
  "scripts/verify-desktop-install-dry-run.js",
  "scripts/verify-desktop-install-recovery.js",
  "scripts/verify-download-only-install.js",
  "scripts/verify-installer-execution-contract.js",
  "scripts/verify-npm-execution-contract.js",
  "scripts/verify-path-repair-contract.js",
  "scripts/verify-run-lock-contract.js",
  "scripts/verify-transaction-log-contract.js",
  "scripts/verify-real-executor-download-checksum-handler.js",
  "scripts/verify-real-executor-installer-npm-handler.js",
  "scripts/verify-real-executor-authorization-ticket.js",
  "scripts/verify-real-install-admission.js",
  "scripts/verify-real-run-lock-controlled.js",
  "scripts/verify-real-executor-runtime-run-lock-binding.js",
  "scripts/verify-real-executor-runtime-authorization-ticket-binding.js",
  "scripts/verify-real-executor-runtime-fresh-check-binding.js",
  "scripts/verify-real-executor-runtime-download-checksum-binding.js",
  "scripts/verify-real-executor-runtime-npm-integrity-binding.js",
  "scripts/verify-real-executor-runtime-post-install-verify-binding.js",
  "scripts/verify-bundled-npm-repair-real-install.js",
  "scripts/verify-real-executor-runtime-fallback-resume-binding.js",
  "scripts/verify-real-executor-persisted-resume-evidence.js",
  "scripts/verify-real-command-execution-boundary.js",
  "scripts/verify-guarded-real-command-runner-preflight.js",
  "scripts/verify-guarded-real-command-log-preparation.js",
  "scripts/verify-guarded-real-command-spawn-gate.js",
  "scripts/verify-guarded-real-command-process-seal.js",
  "scripts/verify-guarded-real-command-result-finalization.js",
  "scripts/verify-guarded-command-fixture-runner.js",
  "scripts/verify-guarded-real-command-runner-fail-closed.js",
  "scripts/verify-guarded-real-command-runner-controlled-result.js",
  "scripts/verify-guarded-real-command-runner-handler-integration.js",
  "scripts/verify-real-executor-flip-checklist.js",
  "scripts/verify-release-sidecar.js",
  "scripts/write-real-install-gap-report.js",
  "scripts/verify-real-install-gap-report.js",
  "scripts/write-p0-status-report.js",
  "scripts/verify-p0-status-report.js",
  "scripts/run-local-real-install-smoke.js",
  "scripts/verify-local-real-install-smoke-preview.js",
  "scripts/summarize-local-real-install-smoke.js",
  "scripts/verify-local-real-install-smoke-summary.js",
  "scripts/write-vm-real-install-smoke-template.js",
  "scripts/prepare-vm-real-install-smoke-package.js",
  "scripts/verify-vm-real-install-smoke-package.js",
  "scripts/pack-vm-real-install-smoke-package.js",
  "scripts/verify-vm-real-install-smoke-package-zip.js",
  "scripts/write-vm-real-install-smoke-handoff-report.js",
  "scripts/verify-vm-real-install-smoke-handoff-report.js",
  "scripts/stage-vm-real-install-smoke-transfer.js",
  "scripts/verify-vm-real-install-smoke-transfer.js",
  "scripts/copy-vm-real-install-smoke-transfer.js",
  "scripts/verify-vm-real-install-smoke-transfer-copier.js",
  "scripts/collect-vm-real-install-smoke-evidence.js",
  "scripts/collect-vm-real-install-smoke-evidence-guided.js",
  "scripts/verify-vm-real-install-smoke-evidence-collection.js",
  "scripts/verify-vm-real-install-smoke-evidence-collection-fixtures.js",
  "scripts/verify-vm-real-install-smoke-evidence-guided-collector.js",
  "scripts/verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js",
  "scripts/accept-vm-real-install-smoke-evidence.js",
  "scripts/verify-vm-real-install-smoke-evidence.js",
  "scripts/verify-vm-real-install-smoke-evidence-fixtures.js",
  "scripts/verify-vm-real-install-smoke-ready.js",
  "scripts/next-p0-vm-smoke-action.js",
  "scripts/verify-total-control-progress-contract.js",
  "scripts/verify-local-real-install-smoke-helper.js",
  "scripts/prepare-customer-real-use-handoff.js",
  "scripts/verify-customer-real-use-handoff.js",
  "scripts/summarize-desktop-diagnostics.js",
  "scripts/verify-desktop-diagnostics-summary.js",
  "scripts/analyze-latest-desktop-diagnostics.js",
  "scripts/verify-latest-desktop-diagnostics-analysis.js",
  "scripts/import-and-analyze-desktop-diagnostics.js",
  "scripts/verify-import-and-analyze-desktop-diagnostics.js",
  "docs/vm-real-install-smoke.md",
];

const releaseRequiredFiles = [
  "build/bin/AI-Toolbox.exe",
  "build/bin/env/manifest.json",
  "build/bin/sidecars/env-sidecar.exe",
  "sidecars/env-sidecar.exe",
];

function read(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function readBuffer(file) {
  return fs.readFileSync(path.join(root, file));
}

function exists(file) {
  return fs.existsSync(path.join(root, file));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

for (const file of requiredFiles) {
  assert(exists(file), `required desktop release input missing: ${file}`);
}

const mainGo = read("main.go");
const startP0VmSmokeHandoffCmd = read("START-P0-VM-SMOKE-HANDOFF.cmd");
const copyP0VmSmokeTransferCmd = read("COPY-P0-VM-SMOKE-TRANSFER.cmd");
const collectVmSmokeEvidenceGuidedCmd = read("COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd");
const openVmSmokeReturnInboxCmd = read("OPEN-VM-SMOKE-RETURN-INBOX.cmd");
const runLocalRealInstallSmokeCmd = read("RUN-LOCAL-REAL-INSTALL-SMOKE.cmd");
const openCustomerRealUseHandoffCmd = read("OPEN-CUSTOMER-REAL-USE-HANDOFF.cmd");
const importAndAnalyzeDesktopDiagnosticsCmd = read("IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd");
const openLatestDesktopDiagnosticsInboxCmd = read("OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd");
const analyzeLatestDesktopDiagnosticsCmd = read("ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd");
const appGo = read("app.go");
const wailsConfig = JSON.parse(read("wails.json"));
const manifest = JSON.parse(read("env/manifest.json"));
const sidecarSource = read("sidecar-src/dev-sidecar.js");
const sidecarReadme = read("sidecars/README.md");
const readme = read("README.md");
const readmeTxt = read("README.txt");
const desktopPlan = read("docs/desktop-development-plan.md");
const desktopPlanTxt = read("docs/desktop-development-plan.txt");
const envCheckerDoc = read("docs/modules/env-checker.md");
const aiWorkflowPrompt = read("docs/ai-workflow-prompt.md");
const buildDesktopScript = read("scripts/build-desktop.js");
const buildSidecarScript = read("scripts/build-sidecar-sea.js");
const verifyDesktopBootstrapScript = read("scripts/verify-desktop-bootstrap.js");
const verifyDesktopEmbeddedSidecarScript = read("scripts/verify-desktop-embedded-sidecar.js");
const verifyDesktopEnvCheckScript = read("scripts/verify-desktop-env-check.js");
const verifyDesktopInstallDryRunScript = read("scripts/verify-desktop-install-dry-run.js");
const verifyDesktopInstallRecoveryScript = read("scripts/verify-desktop-install-recovery.js");
const verifyDownloadOnlyInstallScript = read("scripts/verify-download-only-install.js");
const verifyInstallerExecutionContractScript = read("scripts/verify-installer-execution-contract.js");
const verifyNpmExecutionContractScript = read("scripts/verify-npm-execution-contract.js");
const verifyRealExecutorDownloadChecksumScript = read("scripts/verify-real-executor-download-checksum-handler.js");
const verifyRealExecutorInstallerNpmScript = read("scripts/verify-real-executor-installer-npm-handler.js");
const verifyRealExecutorAuthorizationTicketScript = read("scripts/verify-real-executor-authorization-ticket.js");
const verifyRealInstallAdmissionScript = read("scripts/verify-real-install-admission.js");
const verifyRealRunLockControlledScript = read("scripts/verify-real-run-lock-controlled.js");
const verifyRealExecutorRuntimeRunLockBindingScript = read("scripts/verify-real-executor-runtime-run-lock-binding.js");
const verifyRealExecutorRuntimeAuthorizationTicketBindingScript = read("scripts/verify-real-executor-runtime-authorization-ticket-binding.js");
const verifyRealExecutorRuntimeFreshCheckBindingScript = read("scripts/verify-real-executor-runtime-fresh-check-binding.js");
const verifyRealExecutorRuntimeDownloadChecksumBindingScript = read("scripts/verify-real-executor-runtime-download-checksum-binding.js");
const verifyRealExecutorRuntimeNpmIntegrityBindingScript = read("scripts/verify-real-executor-runtime-npm-integrity-binding.js");
const verifyRealExecutorRuntimePostInstallVerifyBindingScript = read("scripts/verify-real-executor-runtime-post-install-verify-binding.js");
const verifyBundledNpmRepairRealInstallScript = read("scripts/verify-bundled-npm-repair-real-install.js");
const verifyRealExecutorRuntimeFallbackResumeBindingScript = read("scripts/verify-real-executor-runtime-fallback-resume-binding.js");
const verifyRealExecutorPersistedResumeEvidenceScript = read("scripts/verify-real-executor-persisted-resume-evidence.js");
const verifyRealCommandExecutionBoundaryScript = read("scripts/verify-real-command-execution-boundary.js");
const verifyGuardedRealCommandRunnerPreflightScript = read("scripts/verify-guarded-real-command-runner-preflight.js");
const verifyGuardedRealCommandLogPreparationScript = read("scripts/verify-guarded-real-command-log-preparation.js");
const verifyGuardedRealCommandSpawnGateScript = read("scripts/verify-guarded-real-command-spawn-gate.js");
const verifyGuardedRealCommandProcessSealScript = read("scripts/verify-guarded-real-command-process-seal.js");
const verifyGuardedRealCommandResultFinalizationScript = read("scripts/verify-guarded-real-command-result-finalization.js");
const verifyGuardedCommandFixtureRunnerScript = read("scripts/verify-guarded-command-fixture-runner.js");
const verifyGuardedRealCommandRunnerFailClosedScript = read("scripts/verify-guarded-real-command-runner-fail-closed.js");
const verifyGuardedRealCommandRunnerControlledResultScript = read("scripts/verify-guarded-real-command-runner-controlled-result.js");
const verifyGuardedRealCommandRunnerHandlerIntegrationScript = read("scripts/verify-guarded-real-command-runner-handler-integration.js");
const verifyRealExecutorFlipChecklistScript = read("scripts/verify-real-executor-flip-checklist.js");
const verifyPathRepairContractScript = read("scripts/verify-path-repair-contract.js");
const verifyRunLockContractScript = read("scripts/verify-run-lock-contract.js");
const verifyTransactionLogContractScript = read("scripts/verify-transaction-log-contract.js");
const verifyReleaseSidecarScript = read("scripts/verify-release-sidecar.js");
const verifySidecarScript = read("scripts/verify-sidecar.js");
const writeRealInstallGapReportScript = read("scripts/write-real-install-gap-report.js");
const verifyRealInstallGapReportScript = read("scripts/verify-real-install-gap-report.js");
const writeP0StatusReportScript = read("scripts/write-p0-status-report.js");
const verifyP0StatusReportScript = read("scripts/verify-p0-status-report.js");
const runLocalRealInstallSmokeScript = read("scripts/run-local-real-install-smoke.js");
const verifyLocalRealInstallSmokePreviewScript = read("scripts/verify-local-real-install-smoke-preview.js");
const summarizeLocalRealInstallSmokeScript = read("scripts/summarize-local-real-install-smoke.js");
const verifyLocalRealInstallSmokeSummaryScript = read("scripts/verify-local-real-install-smoke-summary.js");
const writeVmRealInstallSmokeTemplateScript = read("scripts/write-vm-real-install-smoke-template.js");
const prepareVmRealInstallSmokePackageScript = read("scripts/prepare-vm-real-install-smoke-package.js");
const verifyVmRealInstallSmokePackageScript = read("scripts/verify-vm-real-install-smoke-package.js");
const packVmRealInstallSmokePackageScript = read("scripts/pack-vm-real-install-smoke-package.js");
const verifyVmRealInstallSmokePackageZipScript = read("scripts/verify-vm-real-install-smoke-package-zip.js");
const writeVmRealInstallSmokeHandoffReportScript = read("scripts/write-vm-real-install-smoke-handoff-report.js");
const verifyVmRealInstallSmokeHandoffReportScript = read("scripts/verify-vm-real-install-smoke-handoff-report.js");
const stageVmRealInstallSmokeTransferScript = read("scripts/stage-vm-real-install-smoke-transfer.js");
const verifyVmRealInstallSmokeTransferScript = read("scripts/verify-vm-real-install-smoke-transfer.js");
const copyVmRealInstallSmokeTransferScript = read("scripts/copy-vm-real-install-smoke-transfer.js");
const verifyVmRealInstallSmokeTransferCopierScript = read("scripts/verify-vm-real-install-smoke-transfer-copier.js");
const collectVmRealInstallSmokeEvidenceScript = read("scripts/collect-vm-real-install-smoke-evidence.js");
const collectVmRealInstallSmokeEvidenceGuidedScript = read("scripts/collect-vm-real-install-smoke-evidence-guided.js");
const verifyVmRealInstallSmokeEvidenceCollectionScript = read("scripts/verify-vm-real-install-smoke-evidence-collection.js");
const verifyVmRealInstallSmokeEvidenceCollectionFixturesScript = read("scripts/verify-vm-real-install-smoke-evidence-collection-fixtures.js");
const verifyVmRealInstallSmokeEvidenceGuidedCollectorScript = read("scripts/verify-vm-real-install-smoke-evidence-guided-collector.js");
const verifyVmRealInstallSmokeEvidenceGuidedCollectorFixturesScript = read("scripts/verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js");
const acceptVmRealInstallSmokeEvidenceScript = read("scripts/accept-vm-real-install-smoke-evidence.js");
const verifyVmRealInstallSmokeEvidenceScript = read("scripts/verify-vm-real-install-smoke-evidence.js");
const verifyVmRealInstallSmokeEvidenceFixturesScript = read("scripts/verify-vm-real-install-smoke-evidence-fixtures.js");
const verifyVmRealInstallSmokeReadyScript = read("scripts/verify-vm-real-install-smoke-ready.js");
const nextP0VmSmokeActionScript = read("scripts/next-p0-vm-smoke-action.js");
const verifyTotalControlProgressContractScript = read("scripts/verify-total-control-progress-contract.js");
const verifyLocalRealInstallSmokeHelperScript = read("scripts/verify-local-real-install-smoke-helper.js");
const prepareCustomerRealUseHandoffScript = read("scripts/prepare-customer-real-use-handoff.js");
const verifyCustomerRealUseHandoffScript = read("scripts/verify-customer-real-use-handoff.js");
const summarizeDesktopDiagnosticsScript = read("scripts/summarize-desktop-diagnostics.js");
const verifyDesktopDiagnosticsSummaryScript = read("scripts/verify-desktop-diagnostics-summary.js");
const analyzeLatestDesktopDiagnosticsScript = read("scripts/analyze-latest-desktop-diagnostics.js");
const verifyLatestDesktopDiagnosticsAnalysisScript = read("scripts/verify-latest-desktop-diagnostics-analysis.js");
const importAndAnalyzeDesktopDiagnosticsScript = read("scripts/import-and-analyze-desktop-diagnostics.js");
const verifyImportAndAnalyzeDesktopDiagnosticsScript = read("scripts/verify-import-and-analyze-desktop-diagnostics.js");
const vmRealInstallSmokeDoc = read("docs/vm-real-install-smoke.md");

assert(mainGo.includes("//go:embed all:frontend/dist"), "Wails main.go should embed frontend/dist");
assert(mainGo.includes("assetserver.Options{Assets: assets}"), "Wails main.go should serve embedded frontend assets");
assert(mainGo.includes("--smoke-bootstrap"), "Wails main.go should expose desktop bootstrap smoke mode");
assert(mainGo.includes("--smoke-keepalive-ms="), "Wails main.go should allow smoke sidecar keepalive for API checks");
assert(mainGo.includes("//go:embed env/manifest.json sidecars/env-sidecar.exe"), "Wails main.go should embed release manifest and sidecar for exe-only customer launches");
assert(wailsConfig.outputfilename === "AI-Toolbox", "wails output filename should remain AI-Toolbox");
assert(wailsConfig["frontend:dev:serverUrl"] === "http://127.0.0.1:18777/frontend/dist/index.html", "Wails dev URL should point at frontend/dist");

assert(appGo.includes('filepath.Join(".", "sidecars", "env-sidecar.exe")'), "desktop shell should look for sidecars/env-sidecar.exe");
assert(appGo.includes('filepath.Join(base, "sidecars", "env-sidecar.exe")'), "desktop shell should look for packaged sidecar beside the executable");
assert(appGo.includes("materializeEmbeddedReleaseSidecar"), "desktop shell should materialize embedded sidecar when external files are missing");
assert(appGo.includes('Mode:    "managed-embedded-env-sidecar"'), "desktop shell should expose embedded sidecar launch mode");
assert(appGo.includes('filepath.Join(appRuntimeDir(), "embedded-release"'), "embedded sidecar should be materialized under app runtime dir");
assert(appGo.includes("embeddedReleaseHash"), "embedded sidecar materialization should be content-hash isolated");
assert(appGo.includes('filepath.Join(".", "sidecar-src", "dev-sidecar.js")'), "desktop shell should support development sidecar script before release sidecar exists");
assert(appGo.includes('Mode:    "managed-env-sidecar"'), "release sidecar mode should be explicit");
assert(appGo.includes('Mode:    "managed-dev-node-sidecar"'), "development sidecar mode should be explicit");
assert(appGo.includes("func appRootForSidecar"), "desktop shell should resolve app root for release sidecar");
assert(appGo.includes('filepath.Base(sidecarDir) == "sidecars"'), "desktop shell should point sidecars/env-sidecar.exe back to app root");
assert(appGo.includes('"AI_TOOLBOX_APP_ROOT="+spec.AppRoot'), "desktop shell should inject app root into sidecar");
assert(appGo.includes('"AI_TOOLBOX_MANIFEST_PATH="+filepath.Join(spec.AppRoot, "env", "manifest.json")'), "desktop shell should inject explicit manifest path into sidecar");
assert(appGo.includes('json:"appRoot"'), "desktop shell should expose sidecar appRoot");
assert(appGo.includes('json:"manifestPath"'), "desktop shell should expose sidecar manifestPath");
assert(appGo.includes("waitForSidecarHealth(baseURL, config.HealthPath, a.token)"), "desktop shell should wait for sidecar health before exposing baseUrl");
assert(appGo.includes("health.OK && health.ManifestReady"), "desktop shell should require manifest-ready health before exposing baseUrl");

assert(manifest.realInstallEnabled === true, "release preflight should enable realInstallEnabled behind desktop one-click authorization");
assert(manifest.defaultSource === "domestic", "manifest should keep domestic source first");
assert(manifest.fallbackSource === "global", "manifest should keep global fallback source");
assert(Array.isArray(manifest.items) && manifest.items.length === 9, "manifest should define 9 environment/catalog items including optional desktop apps");
assert(manifest.items.filter((item) => item.required !== false).length === 7, "manifest should keep the 7 P0 environment items required");
for (const id of ["webview2", "git", "python", "node", "npm", "claude", "codex"]) {
  assert(manifest.items.some((item) => item.id === id), `manifest missing P0 item: ${id}`);
}
for (const id of ["claude-desktop", "codex-desktop"]) {
  const item = manifest.items.find((entry) => entry.id === id);
  assert(item?.required === false, `manifest ${id} should be optional/recommended`);
  assert(item?.install?.domestic?.type === "manual", `manifest ${id} should stay manual until a pinned installer contract exists`);
  assert(/^https:\/\//.test(item?.install?.domestic?.provenance?.referenceUrl || ""), `manifest ${id} should cite an official https source`);
}

assert(sidecarSource.includes("function buildRealInstallExecutionPlan"), "sidecar should expose a real install execution plan builder");
assert(sidecarSource.includes("LAUNCHABLE_TOOL_SPECS"), "sidecar should keep launcher commands on an explicit allowlist");
assert(sidecarSource.includes("function buildLaunchableToolTerminalInvocation"), "sidecar should plan real terminal tool launches");
assert(sidecarSource.includes("/api/tools/launch"), "sidecar should expose the guarded tool launch API");
assert(sidecarSource.includes("unsupported-tool"), "sidecar should reject non-whitelisted tool launch requests");
assert(sidecarSource.includes("function corsHeaders"), "sidecar should centralize CORS headers for desktop WebView fetches");
assert(sidecarSource.includes("access-control-allow-origin"), "sidecar should allow desktop WebView origins");
assert(sidecarSource.includes("access-control-allow-headers"), "sidecar should allow desktop WebView token headers");
assert(sidecarSource.includes('request.method === "OPTIONS"'), "sidecar should answer WebView CORS preflight before token auth");
assert(sidecarSource.includes("function verifyFileChecksum"), "sidecar should include sha256 verification primitive before real install");
assert(sidecarSource.includes("function installerCommandForOperation"), "sidecar should include installer command planning before real install");
assert(sidecarSource.includes("function npmInstallArgsForOperation"), "sidecar should include automatic npm install arg planning");
assert(sidecarSource.includes("args: npmInstallArgsForOperation(operation)"), "npm command planning should derive install args from package, version, and registry");
assert(sidecarSource.includes("packageSpec: npmPackageSpec(operation)"), "npm command planning should expose the pinned package spec");
assert(sidecarSource.includes("function buildRealInstallExecutionGate"), "sidecar should require execution gate before real install");
assert(sidecarSource.includes("function realInstallExecutionOptionsFromPayload"), "sidecar should parse real install authorization preview options");
assert(sidecarSource.includes("function buildRealInstallAuthorizationTicket"), "sidecar should build preview-only real install authorization tickets");
assert(sidecarSource.includes("REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN"), "sidecar should define the desktop one-click real install origin");
assert(sidecarSource.includes("REAL_INSTALL_AUTHORIZATION_TICKET_TTL_MS"), "sidecar should define real install authorization ticket TTL");
assert(sidecarSource.includes("function buildRealInstallAuthorizationTicketBinding"), "sidecar should bind real install authorization tickets to manifest/run/targets/source order");
assert(sidecarSource.includes("real-install-authorization-ticket"), "sidecar should expose canonical real install authorization ticket mode");
assert(sidecarSource.includes("authorization-ticket-missing"), "sidecar should block real install when the per-run authorization ticket is missing");
assert(sidecarSource.includes("desktop-one-click-origin-missing"), "sidecar should block real install outside the desktop one-click flow");
assert(sidecarSource.includes("authorization-run-id-missing"), "sidecar should block real install when ticket lacks runId binding");
assert(sidecarSource.includes("fresh-environment-check-missing"), "sidecar should block real install without a fresh environment check");
assert(sidecarSource.includes("authorization-ticket-expired"), "sidecar should block expired real install tickets");
assert(sidecarSource.includes("authorization-ticket-not-executable"), "sidecar should block preview-only non-executable tickets");
assert(sidecarSource.includes("function buildDownloadCachePlan"), "sidecar should include safe download cache planning before real install");
assert(sidecarSource.includes("function buildRealInstallRunnerPlan"), "sidecar should include non-executing real install runner planning");
assert(sidecarSource.includes("function buildRealInstallTransactionPlan"), "sidecar should include non-executing real install transaction planning");
assert(sidecarSource.includes("function buildRealInstallRunnerAudit"), "sidecar should include non-executing real install runner audit");
assert(sidecarSource.includes("function buildRealInstallExecutorStageAudit"), "sidecar should include non-executing real install executor stage audit");
assert(sidecarSource.includes("real-install-executor-stage-audit"), "sidecar should expose a canonical executor stage audit mode");
assert(sidecarSource.includes("function buildRealInstallExecutorTranscript"), "sidecar should include non-executing real executor transcript planning");
assert(sidecarSource.includes("real-install-executor-transcript"), "sidecar should expose a canonical real executor transcript mode");
assert(sidecarSource.includes("lock stage is first"), "executor transcript should preserve lock-first invariant");
assert(sidecarSource.includes("release-lock runs last"), "executor transcript should preserve release-lock-last invariant");
assert(sidecarSource.includes("function buildRealInstallExecutorHandlerMap"), "sidecar should include non-executing real executor handler mapping");
assert(sidecarSource.includes("function buildRealInstallExecutorDispatchPlan"), "sidecar should include non-executing real executor dispatch planning");
assert(sidecarSource.includes("function buildRealInstallExecutorRuntimePlan"), "sidecar should include real executor runtime skeleton planning");
assert(sidecarSource.includes("function buildRealInstallExecutorHandlerRegistry"), "sidecar should include real executor handler registry");
assert(sidecarSource.includes("function buildRealExecutorHandlerTransactionLogPlan"), "sidecar should include controlled handler transaction log planning");
assert(sidecarSource.includes("real-executor-handler-resume-hint"), "sidecar should write controlled handler resume hints");
assert(sidecarSource.includes("async function runRealInstallExecutorHandler"), "sidecar should include controlled real executor handler dispatcher");
assert(sidecarSource.includes("async function runRealInstallExecutorDispatchRuntime"), "sidecar should include fail-closed real executor runtime runner");
assert(sidecarSource.includes("real-install-executor-handler-map"), "sidecar should expose a canonical real executor handler map mode");
assert(sidecarSource.includes("real-install-executor-dispatch-plan"), "sidecar should expose a canonical real executor dispatch plan mode");
assert(sidecarSource.includes("real-install-executor-handler-registry"), "sidecar should expose a canonical real executor handler registry mode");
assert(sidecarSource.includes("real-install-executor-runtime-plan"), "sidecar should expose a canonical real executor runtime plan mode");
assert(sidecarSource.includes("runSilentInstallerHandler"), "executor dispatch plan should name the future silent installer handler");
assert(sidecarSource.includes("runNpmGlobalInstallHandler"), "executor dispatch plan should name the future npm global install handler");
assert(sidecarSource.includes("fixtureInstallerExecutionEnabled"), "installer handler should support explicit fixture-only execution");
assert(sidecarSource.includes("fixtureNpmExecutionEnabled"), "npm handler should support explicit fixture-only execution");
assert(sidecarSource.includes("real-installer-execution-blocked"), "installer handler should keep real installer execution blocked by default");
assert(sidecarSource.includes("real-npm-global-install-blocked"), "npm handler should keep real npm global install blocked by default");
assert(sidecarSource.includes("function guardedRealCommandBoundaryRowForStage"), "sidecar should translate handler stages into guarded real command rows");
assert(sidecarSource.includes("async function runGuardedRealCommandHandlerHandoff"), "sidecar should route handler real paths through guarded command runner handoff");
assert(sidecarSource.includes("controlled-handler-probe-completed"), "executor runtime should support controlled handler probes without mutation");
assert(sidecarSource.includes("fresh environment check must happen before any mutating stage"), "executor stage audit should require fresh env check before mutation");
assert(sidecarSource.includes("checksum must pass before MSI/EXE install"), "executor stage audit should preserve checksum-before-installer invariant");
assert(sidecarSource.includes("npm package version and integrity must be pinned before npm global install"), "executor stage audit should preserve npm pinning invariant");
assert(sidecarSource.includes("function buildRealInstallRunLockPlan"), "sidecar should include non-executing real install run lock planning");
assert(sidecarSource.includes("real-install-run-lock-plan"), "sidecar should expose a canonical real install run lock plan mode");
assert(sidecarSource.includes("async function acquireRealInstallRunLock"), "sidecar should include controlled real install run lock acquisition");
assert(sidecarSource.includes("async function releaseRealInstallRunLock"), "sidecar should include controlled real install run lock release");
assert(sidecarSource.includes("real-run-lock-already-held"), "sidecar should reject duplicate controlled real run locks");
assert(sidecarSource.includes("stale-real-run-lock-recovered"), "sidecar should recover stale controlled real run locks");
assert(sidecarSource.includes("controlledRealRunLockEnabled"), "sidecar should require explicit controlled real run lock enablement");
assert(sidecarSource.includes("runtime-authorization-ticket-evidence"), "sidecar should build runtime authorization ticket evidence after lock and fresh check");
assert(sidecarSource.includes("authorization-ticket-evidence-missing"), "sidecar should block guarded handoff without runtime authorization ticket evidence");
assert(sidecarSource.includes("authorization-ticket-run-id-mismatch") || sidecarSource.includes("authorization-run-id-mismatch"), "sidecar should reject runtime tickets bound to the wrong runId");
assert(sidecarSource.includes("authorization-ticket-target-mismatch"), "sidecar should reject runtime tickets bound to the wrong target set");
assert(sidecarSource.includes("authorization-ticket-source-order-mismatch"), "sidecar should reject runtime tickets bound to the wrong source order");
assert(sidecarSource.includes("runtime-npm-integrity-evidence"), "sidecar should build runtime npm integrity evidence after run lock and fresh check");
assert(sidecarSource.includes("npm-integrity-evidence-missing"), "sidecar should block npm handoff without runtime npm integrity evidence");
assert(sidecarSource.includes("npm-package-spec-not-pinned-in-args"), "sidecar should require npm package spec to appear in the guarded npm args");
assert(sidecarSource.includes("npm-registry-not-pinned-in-args"), "sidecar should require npm registry args to match the selected source registry");
assert(sidecarSource.includes("runtime-previous-mutation-evidence"), "sidecar should build runtime previous mutation evidence before post-install verify");
assert(sidecarSource.includes("previous-mutation-evidence-missing"), "sidecar should block verify handoff without runtime previous mutation evidence");
assert(sidecarSource.includes("runtime-fallback-resume-evidence"), "sidecar should build runtime fallback resume evidence after primary failure");
assert(sidecarSource.includes("fallback-resume-evidence-missing"), "sidecar should block fallback source handoff without runtime resume evidence");
assert(sidecarSource.includes("function buildRealInstallAdmission"), "sidecar should include real install admission planning");
assert(sidecarSource.includes("real-install-admission"), "sidecar should expose canonical real install admission mode");
assert(sidecarSource.includes("/api/env/install/admission"), "sidecar should expose a read-only real install admission endpoint");
assert(sidecarSource.includes("realInstallAdmission"), "blocked real-install jobs should persist admission snapshots");
assert(sidecarSource.includes('mode: "real-install-blocked"'), "sidecar should persist blocked real-install run snapshots when explicit real install is rejected");
assert(sidecarSource.includes("function buildFixtureRunLockPlan"), "sidecar should include fixture-only run lock planning");
assert(sidecarSource.includes("async function acquireFixtureRunLock"), "sidecar should include fixture-only run lock acquisition");
assert(sidecarSource.includes("async function releaseFixtureRunLock"), "sidecar should include fixture-only run lock release");
assert(sidecarSource.includes("const lock = await acquireFixtureRunLock"), "fixture install pipeline should acquire run lock before download");
assert(sidecarSource.includes("fixtureRunLock"), "install capabilities should expose fixture run lock contract");
assert(sidecarSource.includes("function buildRealInstallBlockedSnapshot"), "sidecar should include a non-executing real install blocked snapshot");
assert(sidecarSource.includes("real-install-blocked-snapshot"), "sidecar should expose a canonical blocked snapshot mode");
assert(sidecarSource.includes("function buildManifestReadinessMatrix"), "sidecar should include a real install manifest readiness matrix");
assert(sidecarSource.includes("readinessMatrix"), "manifest validation should expose the readiness matrix");
assert(sidecarSource.includes("function provenanceChecks"), "sidecar should require source provenance before real install");
assert(sidecarSource.includes("function buildInstallerSpawnExecutionPlan"), "sidecar should include fixture-only installer spawn planning");
assert(sidecarSource.includes("function runInstallerSpawnFixture"), "sidecar should include fixture-only installer spawn execution primitive");
assert(sidecarSource.includes("function runFixtureInstallPipeline"), "sidecar should include fixture-only install pipeline primitive");
assert(sidecarSource.includes("function runFixtureSourceAttemptSequence"), "sidecar should include fixture-only source fallback sequencing");
assert(sidecarSource.includes("function buildFixtureCommandVerifyPlan"), "sidecar should include fixture-only post-install command verify planning");
assert(sidecarSource.includes("async function runFixtureCommandVerify"), "sidecar should include fixture-only post-install command verify execution");
assert(sidecarSource.includes("function requestsDownloadOnly"), "sidecar should detect explicit download-only cache stage requests");
assert(sidecarSource.includes("async function runDownloadOnlyInstallJob"), "sidecar should include a download-only cache stage job runner");
assert(sidecarSource.includes('mode === "download-only"'), "sidecar should expose download-only mode without enabling real install");
assert(sidecarSource.includes("downloadOnlyOptionsFromPayload"), "sidecar should parse guarded download-only options");
assert(sidecarSource.includes("function buildInstallCapabilities"), "sidecar should expose a canonical install capability contract");
assert(sidecarSource.includes("function buildInstallerExecutionContract"), "sidecar should expose installer execution safety contract");
assert(sidecarSource.includes("function buildRealCommandExecutionBoundaryContract"), "sidecar should expose real command execution boundary contract");
assert(sidecarSource.includes("function buildRealCommandExecutionBoundaryPlan"), "sidecar should expose real command execution boundary planning");
assert(sidecarSource.includes("function buildGuardedRealCommandRunnerPreflight"), "sidecar should expose guarded real command runner preflight");
assert(sidecarSource.includes("function buildGuardedRealCommandRunnerPreflightPlan"), "sidecar should expose guarded real command runner preflight planning");
assert(sidecarSource.includes("function buildGuardedRealCommandLogPreparation"), "sidecar should expose guarded real command log preparation");
assert(sidecarSource.includes("function buildGuardedRealCommandLogPreparationPlan"), "sidecar should expose guarded real command log preparation planning");
assert(sidecarSource.includes("async function prepareGuardedRealCommandRunnerLogs"), "sidecar should include controlled command log placeholder preparation");
assert(sidecarSource.includes("function buildGuardedRealCommandSpawnGate"), "sidecar should expose guarded real command spawn gate");
assert(sidecarSource.includes("function buildGuardedRealCommandSpawnGatePlan"), "sidecar should expose guarded real command spawn gate planning");
assert(sidecarSource.includes("function buildGuardedRealCommandExecutionAudit"), "sidecar should expose guarded real command execution audit");
assert(sidecarSource.includes("guarded-real-command-execution-audit"), "sidecar should expose canonical execution audit mode");
assert(sidecarSource.includes("function buildRealExecutorFlipChecklist"), "sidecar should include real executor flip checklist builder");
assert(sidecarSource.includes("real-executor-flip-checklist"), "sidecar should expose canonical real executor flip checklist mode");
assert(sidecarSource.includes("/api/env/install/real-executor-checklist"), "sidecar should expose a read-only real executor checklist endpoint");
assert(sidecarSource.includes("developmentAuthorization"), "real executor checklist should separate development authorization");
assert(sidecarSource.includes("runAuthorization"), "real executor checklist should separate per-run authorization");
assert(sidecarSource.includes("command-spawn-gates-ready-except-executor"), "real executor checklist should require command spawn gates to be ready except executor");
assert(sidecarSource.includes("release-smoke-verified"), "real executor checklist should require release smoke evidence");
assert(sidecarSource.includes("desktop-smoke-verified"), "real executor checklist should require desktop smoke evidence");
assert(sidecarSource.includes("REQUIRED_REAL_EXECUTOR_RELEASE_SMOKE_SCRIPTS"), "real executor checklist should name required release smoke scripts");
assert(sidecarSource.includes("REQUIRED_REAL_EXECUTOR_DESKTOP_SMOKE_SCRIPTS"), "real executor checklist should name required desktop smoke scripts");
assert(sidecarSource.includes("function buildSmokeEvidenceGate"), "real executor checklist should validate structured smoke evidence");
assert(sidecarSource.includes("rawBoolean"), "real executor checklist should reject raw boolean smoke evidence");
assert(sidecarSource.includes("function guardedCommandResultDecision"), "sidecar should classify guarded command results");
assert(sidecarSource.includes("async function finalizeGuardedRealCommandRunnerLogs"), "sidecar should finalize guarded command result logs");
assert(sidecarSource.includes("function buildGuardedCommandFixtureRunnerPlan"), "sidecar should expose guarded fixture command runner planning");
assert(sidecarSource.includes("async function runGuardedCommandFixtureRunner"), "sidecar should expose guarded fixture command runner");
assert(sidecarSource.includes("function buildGuardedRealCommandRunnerPlan"), "sidecar should expose fail-closed guarded real command runner planning");
assert(sidecarSource.includes("async function runGuardedRealCommandRunner"), "sidecar should expose fail-closed guarded real command runner");
assert(sidecarSource.includes("async function runControlledGuardedRealCommandRunnerResult"), "sidecar should expose controlled guarded runner result finalization");
assert(sidecarSource.includes("function buildGuardedRealCommandRunnerSpawnPlan"), "sidecar should expose guarded real command spawn planning");
assert(sidecarSource.includes("function buildGuardedRealCommandRunnerEnvPlan"), "sidecar should expose guarded real command env planning");
assert(sidecarSource.includes("function buildGuardedRealCommandProcessSeal"), "sidecar should seal the real command process immediately before spawn");
assert(sidecarSource.includes("process-seal-command-mismatch"), "real command process seal should block command mismatches");
assert(sidecarSource.includes("process-seal-stdio-log-mismatch"), "real command process seal should block stdio log mismatches");
assert(sidecarSource.includes("process-seal-env-not-allowlisted"), "real command process seal should block unsafe env plans");
assert(sidecarSource.includes("async function runGuardedRealCommandProcess"), "sidecar should include future guarded real command process helper");
assert(sidecarSource.includes("if (plan.canRun === true)"), "real runner should gate process execution behind plan.canRun");
assert(sidecarSource.includes("function commandAllowlistDecision"), "sidecar should classify real command allowlist decisions");
assert(sidecarSource.includes("real-command-execution-boundary-contract"), "sidecar should expose canonical real command boundary contract mode");
assert(sidecarSource.includes("real-command-execution-boundary-plan"), "sidecar should expose canonical real command boundary plan mode");
assert(sidecarSource.includes("guarded-real-command-runner-preflight-plan"), "sidecar should expose canonical guarded command runner preflight plan mode");
assert(sidecarSource.includes("guarded-real-command-log-preparation-plan"), "sidecar should expose canonical guarded command log preparation plan mode");
assert(sidecarSource.includes("guarded-real-command-spawn-gate-plan"), "sidecar should expose canonical guarded command spawn gate plan mode");
assert(sidecarSource.includes("guarded-real-command-before-snapshot"), "sidecar should write controlled command before-snapshots");
assert(sidecarSource.includes("willWriteCommandLogPlaceholders"), "sidecar should distinguish placeholder log writes from real install logs");
assert(sidecarSource.includes("commandLogPreparationPlan"), "sidecar should attach command log preparation planning to real install plans");
assert(sidecarSource.includes("commandSpawnGatePlan"), "sidecar should attach command spawn gate planning to real install plans");
assert(sidecarSource.includes("command-log-placeholders-not-prepared"), "spawn gate should block when command logs are not prepared");
assert(sidecarSource.includes("run-lock-not-held"), "spawn gate should require a held run lock");
assert(sidecarSource.includes("admin-uac-not-approved"), "spawn gate should require explicit admin/UAC approval");
assert(sidecarSource.includes("checksum-not-passed"), "spawn gate should require checksum before installer spawn");
assert(sidecarSource.includes("guarded-real-command-after-snapshot"), "result finalization should write guarded command after snapshots");
assert(sidecarSource.includes("guarded-real-command-resume-hint"), "result finalization should write guarded command resume hints");
assert(sidecarSource.includes("command-result-finalization-disabled"), "result finalization should be explicitly disabled by default");
assert(sidecarSource.includes("guarded-command-fixture-runner-plan"), "fixture runner should expose canonical runner plan mode");
assert(sidecarSource.includes("fixture-command-runner-disabled"), "fixture runner should be disabled by default");
assert(sidecarSource.includes("fixture-command-runner-command-outside-root"), "fixture runner should reject commands outside fixture root");
assert(sidecarSource.includes("guarded-real-command-runner-plan"), "real runner should expose canonical fail-closed runner plan mode");
assert(sidecarSource.includes("guarded-real-command-spawn-plan"), "real runner should expose canonical future spawn plan mode");
assert(sidecarSource.includes('shell: false'), "real runner spawn plan should force shell false");
assert(sidecarSource.includes('windowsHide: true'), "real runner spawn plan should hide process windows");
assert(sidecarSource.includes("pipe-to-prepared-log"), "real runner spawn plan should bind stdout/stderr to prepared logs");
assert(sidecarSource.includes("finalizeAfterClose"), "real runner spawn plan should require finalization after process close");
assert(sidecarSource.includes("verifyMustPassBeforeNextItem"), "real runner spawn plan should keep verify as the next item gate");
assert(sidecarSource.includes("stop-and-require-new-authorization-ticket"), "real runner spawn plan should stop on user cancellation");
assert(sidecarSource.includes("desktop one-click authorization must be present before real spawn"), "execution audit should require desktop one-click authorization");
assert(sidecarSource.includes("run lock must be held before cache, installer, npm, PATH, or log mutation"), "execution audit should require run lock before mutation");
assert(sidecarSource.includes("checksum must pass before installer spawn"), "execution audit should require checksum before installer spawn");
assert(sidecarSource.includes("real-command-runner-disabled"), "real runner should be disabled by default");
assert(sidecarSource.includes("real-command-runner-spawn-gate-not-cleared"), "real runner should require cleared spawn gate");
assert(sidecarSource.includes("real-command-runner-allowlist:"), "real runner should repeat allowlist checks");
assert(sidecarSource.includes("command-log-preparation-disabled"), "guarded command runner preflight should keep real log preparation disabled");
assert(sidecarSource.includes("admin-uac-policy-known"), "command boundary should require admin/UAC policy before real execution");
assert(sidecarSource.includes("transaction-log-capture-ready"), "command boundary should require log capture before real execution");
assert(sidecarSource.includes("path-repair-handoff"), "command boundary should keep PATH repair as a separate handoff");
assert(sidecarSource.includes("completion-check-login-gate"), "command boundary should preserve completion check as login gate");
assert(sidecarSource.includes("function buildInstallerExitCodePolicy"), "sidecar should expose installer exit code policy planning");
assert(sidecarSource.includes("function classifyInstallerExitCode"), "sidecar should expose installer exit code classification");
assert(sidecarSource.includes("function decideRealInstallStageResult"), "sidecar should expose real install stage result decisions");
assert(sidecarSource.includes("function buildRealInstallStageDecisionPlan"), "sidecar should expose real install stage decision planning");
assert(sidecarSource.includes("installer exit code must be classified before verify, fallback, or resume decisions"), "installer execution contract should require exit code classification");
assert(sidecarSource.includes("continue-to-verify-and-record-reboot"), "sidecar should require reboot-success decisions to verify and record reboot");
assert(sidecarSource.includes("try-fallback-source"), "sidecar should require fallback decisions after classified source failures");
assert(sidecarSource.includes("stop-user-cancelled"), "sidecar should require user-cancelled installers to stop");
assert(sidecarSource.includes("function buildNpmExecutionContract"), "sidecar should expose npm execution safety contract");
assert(sidecarSource.includes("function buildFixtureNpmInstallPlan"), "sidecar should include fixture-only npm install planning");
assert(sidecarSource.includes("function runFixtureNpmInstallPipeline"), "sidecar should include fixture-only npm install pipeline");
assert(sidecarSource.includes("function buildPathRepairContract"), "sidecar should expose PATH repair safety contract");
assert(sidecarSource.includes("function buildFixturePathRepairPlan"), "sidecar should include fixture-only PATH repair planning");
assert(sidecarSource.includes("async function runFixturePathRepairPipeline"), "sidecar should include fixture-only PATH repair pipeline");
assert(sidecarSource.includes("function buildTransactionLogContract"), "sidecar should expose transaction logging safety contract");
assert(sidecarSource.includes("function buildFixtureTransactionLogPlan"), "sidecar should include fixture-only transaction logging planning");
assert(sidecarSource.includes("async function runFixtureTransactionLogPipeline"), "sidecar should include fixture-only transaction logging pipeline");
assert(sidecarSource.includes("/api/env/install/capabilities"), "sidecar should expose an install capabilities endpoint");
assert(sidecarSource.includes('defaultMode: "dry-run"'), "sidecar install capabilities should keep dry-run as default");
assert(sidecarSource.includes("real-executor-requires-desktop-one-click-runner"), "sidecar installer execution contract should require the desktop one-click runner");
assert(sidecarSource.includes("fixtureExecutor"), "sidecar installer execution contract should expose fixture-only executor");
assert(sidecarSource.includes("npmExecution"), "sidecar install capabilities should expose npm execution contract");
assert(sidecarSource.includes("pathRepair"), "sidecar install capabilities should expose PATH repair contract");
assert(sidecarSource.includes("transactionLogging"), "sidecar install capabilities should expose transaction logging contract");
assert(sidecarSource.includes("function isPathInside"), "sidecar should prevent download cache path traversal");
assert(sidecarSource.includes("/api/env/install/plan"), "sidecar should expose a non-executing real install plan API");
assert(sidecarSource.includes("function requestsRealInstall"), "sidecar should detect explicit real install requests");
assert(sidecarSource.includes("function createBlockedRealInstallJob"), "sidecar should block unauthorized real install requests before creating a running job");
assert(sidecarSource.includes("function statusForBlockedRealInstall"), "sidecar should return authorization-aware blocked real install status codes");
assert(sidecarSource.includes("real-install-blocked-before-execution"), "sidecar should reject unauthorized real install requests before execution");
assert(sidecarSource.includes("authorizationPreview"), "sidecar should expose preview-only real install authorization state");
assert(buildDesktopScript.includes("GOCACHE"), "desktop build script should isolate Go build cache");
assert(buildDesktopScript.includes("GOMODCACHE"), "desktop build script should isolate Go module cache");
assert(buildDesktopScript.includes("runtimeModulePath"), "desktop build script should keep runtime cache outside the main Go module scan");
assert(buildDesktopScript.includes("wails") && buildDesktopScript.includes("build"), "desktop build script should run wails build");
assert(buildDesktopScript.includes("build/bin/env/manifest.json"), "desktop build script should copy manifest into release layout");
assert(buildDesktopScript.includes("build/bin/sidecars/env-sidecar.exe"), "desktop build script should copy release sidecar beside desktop exe");
assert(buildSidecarScript.includes("--build-sea"), "release sidecar build script should use Node SEA without extra package installs");
assert(buildSidecarScript.includes("sidecars/env-sidecar.exe"), "release sidecar build script should generate sidecars/env-sidecar.exe");
assert(verifyDesktopBootstrapScript.includes("--smoke-bootstrap"), "desktop bootstrap verifier should use smoke mode");
assert(verifyDesktopBootstrapScript.includes('defaultView === "env"'), "desktop bootstrap verifier should require env as first view");
assert(verifyDesktopBootstrapScript.includes('mode === "managed-env-sidecar"'), "desktop bootstrap verifier should require release sidecar");
assert(verifyDesktopEnvCheckScript.includes("/api/env/check"), "desktop env check verifier should call env check API");
assert(verifyDesktopEnvCheckScript.includes("--smoke-keepalive-ms="), "desktop env check verifier should keep sidecar alive");
assert(verifyDesktopEnvCheckScript.includes("results.length === 9") && verifyDesktopEnvCheckScript.includes("requiredTotal === 7"), "desktop env check verifier should require all catalog items while keeping 7 required P0 items");
assert(verifyDesktopInstallDryRunScript.includes("/api/env/install/preflight"), "desktop install verifier should call preflight API");
assert(verifyDesktopInstallDryRunScript.includes("/api/env/install"), "desktop install verifier should create install dry-run job");
assert(verifyDesktopInstallDryRunScript.includes("/api/env/jobs/"), "desktop install verifier should poll install dry-run job");
assert(verifyDesktopInstallDryRunScript.includes('expandedTargetIds) === JSON.stringify(["node", "npm", "codex"])'), "desktop install verifier should require dependency expansion");
assert(verifyDesktopInstallDryRunScript.includes('source === "domestic"'), "desktop install verifier should require domestic source first");
assert(verifyDesktopInstallDryRunScript.includes("completionCheck?.manifestVersion === releaseManifest.version"), "desktop install verifier should require release manifest version in completion recheck");
assert(verifyDesktopInstallDryRunScript.includes("completionCheck?.results") && verifyDesktopInstallDryRunScript.includes("completionCheck.results.length === 9") && verifyDesktopInstallDryRunScript.includes("requiredTotal === 7"), "desktop install verifier should require all catalog completion recheck results while keeping 7 required P0 items");
assert(verifyDesktopInstallDryRunScript.includes('event.state === "completion-check"'), "desktop install verifier should require structured completion recheck event");
assert(verifyDesktopInstallDryRunScript.includes("verifyResult") && verifyDesktopInstallDryRunScript.includes('mode === "dry-run"'), "desktop install verifier should require structured item verify results");
assert(verifyDesktopInstallRecoveryScript.includes("simulateFailureIds"), "desktop recovery verifier should simulate a failed install item");
assert(verifyDesktopInstallRecoveryScript.includes("/resume"), "desktop recovery verifier should resume failed install runs");
assert(verifyDesktopInstallRecoveryScript.includes("AI_TOOLBOX_RUNTIME_DIR"), "desktop recovery verifier should use an isolated writable runtime dir");
assert(verifyDesktopInstallRecoveryScript.includes('resumeState === "retryable"'), "desktop recovery verifier should require retryable failures");
assert(verifyDesktopInstallRecoveryScript.includes('resumeState === "completed"'), "desktop recovery verifier should require completed repair runs");
assert(verifyDesktopInstallRecoveryScript.includes('realInstallEnabled === false'), "desktop recovery verifier should keep dry-run repair jobs non-real-install");
assert(verifyDesktopInstallRecoveryScript.includes("completionCheck?.manifestVersion === releaseManifest.version"), "desktop recovery verifier should require release manifest version in completion recheck");
assert(verifyDesktopInstallRecoveryScript.includes("completionCheck?.results") && verifyDesktopInstallRecoveryScript.includes("completionCheck.results.length === 9") && verifyDesktopInstallRecoveryScript.includes("requiredTotal === 7"), "desktop recovery verifier should require all catalog completion recheck results while keeping 7 required P0 items");
assert(verifyDesktopInstallRecoveryScript.includes('event.state === "completion-check"'), "desktop recovery verifier should require structured completion recheck event");
assert(verifyDesktopInstallRecoveryScript.includes("verifyResult") && verifyDesktopInstallRecoveryScript.includes("repairedItems"), "desktop recovery verifier should require structured verify results for repaired dependencies");
assert(verifyDownloadOnlyInstallScript.includes('mode: "download-only"'), "download-only verifier should call install API in download-only mode");
assert(verifyDownloadOnlyInstallScript.includes("downloadEnabled: true"), "download-only verifier should explicitly enable fixture downloads");
assert(verifyDownloadOnlyInstallScript.includes("external network disabled"), "download-only verifier should prove external URLs are blocked by default");
assert(verifyDownloadOnlyInstallScript.includes('selectedSource === "global"'), "download-only verifier should prove domestic checksum failure falls back to global");
assert(verifyDownloadOnlyInstallScript.includes("willRunInstaller === false"), "download-only verifier should prove installers are not run");
assert(verifyDownloadOnlyInstallScript.includes("willMutateSystem === false"), "download-only verifier should prove no system mutation");
assert(verifyInstallerExecutionContractScript.includes("buildInstallerExecutionContract"), "installer execution verifier should read execution contract");
assert(verifyInstallerExecutionContractScript.includes("runFixtureInstallPipeline"), "installer execution verifier should prove fixture install pipeline");
assert(verifyInstallerExecutionContractScript.includes("runFixtureSourceAttemptSequence"), "installer execution verifier should prove fallback fixture sequence");
assert(verifyInstallerExecutionContractScript.includes('["lock", "download", "checksum", "install", "verify"]'), "installer execution verifier should require lock before fixture install stages");
assert(verifyInstallerExecutionContractScript.includes("realExecutor.canRunInstaller === false"), "installer execution verifier should require real installer block");
assert(verifyInstallerExecutionContractScript.includes("spawn: command must be inside fixture root"), "installer execution verifier should require fixture boundary checks");
assert(verifyNpmExecutionContractScript.includes("buildNpmExecutionContract"), "npm execution verifier should read npm execution contract");
assert(verifyNpmExecutionContractScript.includes("runFixtureNpmInstallPipeline"), "npm execution verifier should prove fixture npm install pipeline");
assert(verifyNpmExecutionContractScript.includes("realNpm.canRunNpmInstall === false"), "npm execution verifier should require real npm install block");
assert(verifyNpmExecutionContractScript.includes("canUseRegistryNetwork === false"), "npm execution verifier should require real registry network block");
assert(verifyNpmExecutionContractScript.includes("fixture npm pipeline should not run by default"), "npm execution verifier should prove fixture npm disabled by default");
assert(verifyNpmExecutionContractScript.includes("spawn: command must be inside fixture root"), "npm execution verifier should require fixture root boundary checks");
assert(verifyNpmExecutionContractScript.includes("fixture-npm-install-verified"), "npm execution verifier should prove post-install command verification");
assert(verifyPathRepairContractScript.includes("buildPathRepairContract"), "PATH repair verifier should read PATH repair contract");
assert(verifyPathRepairContractScript.includes("runFixturePathRepairPipeline"), "PATH repair verifier should prove fixture PATH repair pipeline");
assert(verifyPathRepairContractScript.includes("realPathRepair.canWriteUserPath === false"), "PATH repair verifier should require real user PATH writes blocked");
assert(verifyPathRepairContractScript.includes("fixture PATH repair pipeline should not run by default"), "PATH repair verifier should prove fixture PATH repair disabled by default");
assert(verifyPathRepairContractScript.includes("required entry must be inside fixture root"), "PATH repair verifier should require fixture root boundary checks");
assert(verifyPathRepairContractScript.includes("fixture-path-repair-verified"), "PATH repair verifier should prove post-repair command resolution");
assert(verifyRunLockContractScript.includes("buildFixtureRunLockPlan"), "run lock verifier should read fixture lock plan");
assert(verifyRunLockContractScript.includes("acquireFixtureRunLock"), "run lock verifier should acquire fixture locks");
assert(verifyRunLockContractScript.includes("releaseFixtureRunLock"), "run lock verifier should release fixture locks");
assert(verifyRunLockContractScript.includes("run-lock-already-held"), "run lock verifier should reject duplicate lock acquisition");
assert(verifyRunLockContractScript.includes("stale-run-lock-recovered"), "run lock verifier should prove stale lock recovery");
assert(verifyTransactionLogContractScript.includes("buildTransactionLogContract"), "transaction logging verifier should read transaction logging contract");
assert(verifyTransactionLogContractScript.includes("runFixtureTransactionLogPipeline"), "transaction logging verifier should prove fixture transaction logging pipeline");
assert(verifyTransactionLogContractScript.includes("realTransactionLogging.canWriteInstallLogs"), "transaction logging verifier should cover guarded real install log capability");
assert(verifyTransactionLogContractScript.includes("fixture transaction logging pipeline should not run by default"), "transaction logging verifier should prove fixture transaction logging disabled by default");
assert(verifyTransactionLogContractScript.includes("transaction dir must be inside fixture root"), "transaction logging verifier should require fixture root boundary checks");
assert(verifyTransactionLogContractScript.includes("resume-hint.json"), "transaction logging verifier should prove retryable failure resume hints");
assert(verifyReleaseSidecarScript.includes("/health"), "release sidecar verifier should check health");
assert(verifyReleaseSidecarScript.includes("manifestReady"), "release sidecar verifier should require manifest-ready health");
assert(verifyReleaseSidecarScript.includes("/api/tools/launch"), "release sidecar verifier should check guarded tool launch rejection");
assert(verifyReleaseSidecarScript.includes("unsupported-tool"), "release sidecar verifier should prove unsupported tool launch is rejected");
assert(verifyReleaseSidecarScript.includes("requestCorsPreflight"), "release sidecar verifier should check desktop WebView CORS preflight");
assert(verifyReleaseSidecarScript.includes("x-ai-toolbox-token"), "release sidecar verifier should require CORS token-header allowance");
assert(verifyReleaseSidecarScript.includes("realInstallEnabled === true"), "release sidecar verifier should prove the manifest real install switch is enabled");
assert(verifyReleaseSidecarScript.includes("realInstall?.realInstallEnabled === true"), "release sidecar verifier should prove the manifest real install switch is enabled");
assert(verifyReleaseSidecarScript.includes("user-authorization-missing"), "release sidecar verifier should prove unauthorized real install is blocked");
assert(verifyReleaseSidecarScript.includes("/api/env/install/capabilities"), "release sidecar verifier should check install capabilities endpoint");
assert(verifyReleaseSidecarScript.includes("npmExecution?.realNpm?.canRunNpmInstall === false"), "release sidecar verifier should require real npm install blocked");
assert(verifyReleaseSidecarScript.includes("npmExecution?.fixtureNpm?.fixtureOnly === true"), "release sidecar verifier should require fixture-only npm execution contract");
assert(verifyReleaseSidecarScript.includes("pathRepair?.realPathRepair?.canWriteUserPath === false"), "release sidecar verifier should require real user PATH writes blocked");
assert(verifyReleaseSidecarScript.includes("pathRepair?.fixturePathRepair?.fixtureOnly === true"), "release sidecar verifier should require fixture-only PATH repair contract");
assert(verifyReleaseSidecarScript.includes("transactionLogging?.realTransactionLogging?.canWriteInstallLogs === true"), "release sidecar verifier should require guarded runtime install logs");
assert(verifyReleaseSidecarScript.includes("transactionLogging?.fixtureTransactionLogging?.fixtureOnly === true"), "release sidecar verifier should require fixture-only transaction logging contract");
assert(verifyReleaseSidecarScript.includes("/api/env/install/plan"), "release sidecar verifier should check non-executing install plan endpoint");
assert(verifyReleaseSidecarScript.includes("real-install-blocked-snapshot"), "release sidecar verifier should check real install blocked snapshot");
assert(verifyReleaseSidecarScript.includes("authorizationTicket?.issued === false"), "release sidecar verifier should check real install authorization ticket state");
assert(verifyReleaseSidecarScript.includes("willRunNpmInstall === false"), "release sidecar verifier should prove blocked snapshot prevents npm install");
assert(verifyReleaseSidecarScript.includes("exitCodePolicy?.kind === \"msi\""), "release sidecar verifier should require MSI exit code policy");
assert(verifyReleaseSidecarScript.includes("exitCodePolicy?.kind === \"npm\""), "release sidecar verifier should require npm exit code policy");
assert(verifyReleaseSidecarScript.includes("decisionPlan?.mode === \"real-install-stage-decision-plan\""), "release sidecar verifier should require stage decision plans");
assert(verifyReleaseSidecarScript.includes("@openai/codex@0.137.0"), "release sidecar verifier should require pinned Codex npm package version");
assert(verifyReleaseSidecarScript.includes("--registry=https://registry.npmmirror.com"), "release sidecar verifier should require pinned Codex domestic registry");
assert(verifyReleaseSidecarScript.includes("--registry=https://registry.npmjs.org"), "release sidecar verifier should require pinned Codex global registry");
assert(verifyReleaseSidecarScript.includes("sha512-1jUsCnzDBwv7Z4VFZajIlsz41fC18qg6d5qK4PEZhiUk0zJHS90/uGBA70aQPUJLTUZShvyKVAANjw6J/D9eYQ=="), "release sidecar verifier should require Codex npm integrity metadata");
assert(read("scripts/verify-real-install-readiness.js").includes("realInstallExecutionOptionsFromPayload"), "real install readiness verifier should cover authorization payload parsing");
assert(read("scripts/verify-real-install-readiness.js").includes("buildInstallCapabilities"), "real install readiness verifier should cover install capabilities");
assert(read("scripts/verify-real-install-readiness.js").includes("buildInstallerExecutionContract"), "real install readiness verifier should cover installer execution contract");
assert(read("scripts/verify-real-install-readiness.js").includes("decideRealInstallStageResult"), "real install readiness verifier should cover stage result decisions");
assert(read("scripts/verify-real-install-readiness.js").includes("buildRealInstallStageDecisionPlan"), "real install readiness verifier should cover stage decision planning");
assert(read("scripts/verify-real-install-readiness.js").includes("buildNpmExecutionContract"), "real install readiness verifier should cover npm execution contract");
assert(read("scripts/verify-real-install-readiness.js").includes("runFixtureNpmInstallPipeline"), "real install readiness verifier should cover fixture npm install pipeline");
assert(read("scripts/verify-real-install-readiness.js").includes("buildPathRepairContract"), "real install readiness verifier should cover PATH repair contract");
assert(read("scripts/verify-real-install-readiness.js").includes("runFixturePathRepairPipeline"), "real install readiness verifier should cover fixture PATH repair pipeline");
assert(read("scripts/verify-real-install-readiness.js").includes("buildTransactionLogContract"), "real install readiness verifier should cover transaction logging contract");
assert(read("scripts/verify-real-install-readiness.js").includes("runFixtureTransactionLogPipeline"), "real install readiness verifier should cover fixture transaction logging pipeline");
assert(read("scripts/verify-real-install-readiness.js").includes('defaultMode === "dry-run"'), "real install readiness verifier should keep dry-run as default capability");
assert(read("scripts/verify-real-install-readiness.js").includes("authorizedPreviewPlan"), "real install readiness verifier should cover authorized preview plans");
assert(read("scripts/verify-real-install-readiness.js").includes("buildRealInstallAuthorizationTicket"), "real install readiness verifier should cover authorization ticket planning");
assert(read("scripts/verify-real-install-readiness.js").includes("authorization-ticket-missing"), "real install readiness verifier should prove missing authorization ticket blocks real install");
assert(read("scripts/verify-real-install-readiness.js").includes("runFixtureSourceAttemptSequence"), "real install readiness verifier should cover fixture source fallback sequencing");
assert(read("scripts/verify-real-install-readiness.js").includes('selectedSource === "global"'), "real install readiness verifier should prove domestic failure falls back to global");
assert(read("scripts/verify-real-install-readiness.js").includes("runFixtureCommandVerify"), "real install readiness verifier should cover fixture post-install command verification");
assert(read("scripts/verify-real-install-readiness.js").includes("verify-command-output-mismatch"), "real install readiness verifier should fail fixture command verification on bad output");
assert(read("scripts/verify-real-install-readiness.js").includes("transactionPlan"), "real install readiness verifier should cover transaction safety planning");
assert(read("scripts/verify-real-install-readiness.js").includes("buildRealInstallBlockedSnapshot"), "real install readiness verifier should cover blocked snapshot builder");
assert(read("scripts/verify-real-install-readiness.js").includes("buildRealInstallExecutorDispatchPlan"), "real install readiness verifier should cover executor dispatch plan builder");
assert(read("scripts/verify-real-install-readiness.js").includes("buildRealInstallExecutorRuntimePlan"), "real install readiness verifier should cover executor runtime plan builder");
assert(read("scripts/verify-real-install-readiness.js").includes("buildRealInstallExecutorHandlerRegistry"), "real install readiness verifier should cover executor handler registry");
assert(read("scripts/verify-real-install-readiness.js").includes("runRealInstallExecutorHandler"), "real install readiness verifier should cover controlled handler dispatch");
assert(read("scripts/verify-real-install-readiness.js").includes("runRealInstallExecutorDispatchRuntime"), "real install readiness verifier should cover fail-closed runtime runner");
assert(verifyRealExecutorDownloadChecksumScript.includes("runRealInstallExecutorHandler"), "download/checksum handler verifier should call real executor handlers");
assert(verifyRealExecutorDownloadChecksumScript.includes("downloadInstallerToCacheHandler"), "download/checksum handler verifier should cover the download handler");
assert(verifyRealExecutorDownloadChecksumScript.includes("verifyCachedInstallerChecksumHandler"), "download/checksum handler verifier should cover the checksum handler");
assert(verifyRealExecutorDownloadChecksumScript.includes("handlerTransactionLoggingEnabled"), "download/checksum handler verifier should enable controlled handler transaction logging");
assert(verifyRealExecutorDownloadChecksumScript.includes("real-executor-handler-resume-hint"), "download/checksum handler verifier should assert resume hint output");
assert(verifyRealExecutorDownloadChecksumScript.includes("external network disabled"), "download/checksum handler verifier should prove external network stays blocked by default");
assert(verifyRealExecutorInstallerNpmScript.includes("runRealInstallExecutorHandler"), "installer/npm handler verifier should call real executor handlers");
assert(verifyRealExecutorInstallerNpmScript.includes("real-installer-execution-blocked"), "installer/npm handler verifier should prove installer default blocker");
assert(verifyRealExecutorInstallerNpmScript.includes("real-npm-global-install-blocked"), "installer/npm handler verifier should prove npm default blocker");
assert(verifyRealExecutorInstallerNpmScript.includes("fixture-installer-executed"), "installer/npm handler verifier should prove fixture installer execution");
assert(verifyRealExecutorInstallerNpmScript.includes("fixture-npm-install-verified"), "installer/npm handler verifier should prove fixture npm execution");
assert(verifyRealExecutorInstallerNpmScript.includes("spawn: command must be inside fixture root"), "installer/npm handler verifier should prove fixture command boundary");
assert(verifyRealExecutorInstallerNpmScript.includes("resumeHint"), "installer/npm handler verifier should assert resume hints");
assert(verifyRealExecutorAuthorizationTicketScript.includes("desktop-one-click-origin-missing"), "authorization ticket verifier should prove non-desktop origins are blocked");
assert(verifyRealExecutorAuthorizationTicketScript.includes("authorization-run-id-missing"), "authorization ticket verifier should prove missing runId blocks execution");
assert(verifyRealExecutorAuthorizationTicketScript.includes("fresh-environment-check-missing"), "authorization ticket verifier should prove missing fresh checks block execution");
assert(verifyRealExecutorAuthorizationTicketScript.includes("authorization-ticket-expired"), "authorization ticket verifier should prove expired tickets are blocked");
assert(verifyRealExecutorAuthorizationTicketScript.includes("authorization-ticket-not-executable"), "authorization ticket verifier should prove preview tickets stay non-executable");
assert(verifyRealExecutorAuthorizationTicketScript.includes("differentTargetTicket.ticketId !== ticket.ticketId"), "authorization ticket verifier should prove target binding changes ticket id");
assert(verifyRealExecutorAuthorizationTicketScript.includes("differentRunTicket.ticketId !== ticket.ticketId"), "authorization ticket verifier should prove runId binding changes ticket id");
assert(verifyRealExecutorAuthorizationTicketScript.includes("differentManifestTicket.ticketId !== ticket.ticketId"), "authorization ticket verifier should prove manifest binding changes ticket id");
assert(verifyRealInstallAdmissionScript.includes("buildRealInstallAdmission"), "real install admission verifier should call the admission builder");
assert(verifyRealInstallAdmissionScript.includes("/api/env/install/admission"), "real install admission verifier should cover the admission API endpoint");
assert(verifyRealInstallAdmissionScript.includes("blocked job snapshot should persist admission"), "real install admission verifier should assert blocked job admission persistence");
assert(verifyRealInstallAdmissionScript.includes("freshEnvironmentCheck.attached === true"), "real install admission verifier should assert fresh check evidence");
assert(verifyRealInstallAdmissionScript.includes("runLock.acquired === false"), "real install admission verifier should prove run lock is not acquired while blocked");
assert(verifyRealInstallAdmissionScript.includes("sourcePolicy.domesticFirst === true"), "real install admission verifier should preserve domestic-first source policy");
assert(verifyRealRunLockControlledScript.includes("acquireRealInstallRunLock"), "controlled real run lock verifier should acquire real run locks");
assert(verifyRealRunLockControlledScript.includes("releaseRealInstallRunLock"), "controlled real run lock verifier should release real run locks");
assert(verifyRealRunLockControlledScript.includes("real-run-lock-already-held"), "controlled real run lock verifier should reject duplicate acquisition");
assert(verifyRealRunLockControlledScript.includes("real-run-lock-owned-by-another-run"), "controlled real run lock verifier should reject wrong owner release");
assert(verifyRealRunLockControlledScript.includes("stale-real-run-lock-recovered"), "controlled real run lock verifier should prove stale recovery");
assert(verifyRealRunLockControlledScript.includes("runRealInstallExecutorHandler"), "controlled real run lock verifier should cover handler integration");
assert(verifyRealRunLockControlledScript.includes("willRunInstaller === false"), "controlled real run lock verifier should prove no installer execution");
assert(verifyRealRunLockControlledScript.includes("willRunNpmInstall === false"), "controlled real run lock verifier should prove no npm execution");
assert(verifyRealRunLockControlledScript.includes("willRepairPath === false"), "controlled real run lock verifier should prove no PATH repair");
assert(verifyRealExecutorRuntimeRunLockBindingScript.includes("runRealInstallExecutorDispatchRuntime"), "runtime run lock binding verifier should run the real executor runtime probe");
assert(verifyRealExecutorRuntimeRunLockBindingScript.includes("run-lock-not-held"), "runtime run lock binding verifier should prove command stages block without a held lock");
assert(verifyRealExecutorRuntimeRunLockBindingScript.includes("runtimeStateBefore?.runLockHeld === true"), "runtime run lock binding verifier should prove later stages receive held lock state");
assert(verifyRealExecutorRuntimeRunLockBindingScript.includes("real-run-lock-acquired"), "runtime run lock binding verifier should prove runtime acquires the lock first");
assert(verifyRealExecutorRuntimeRunLockBindingScript.includes("runtimeStateAfter?.runLockHeld === false"), "runtime run lock binding verifier should prove release-lock clears state");
assert(verifyRealExecutorRuntimeRunLockBindingScript.includes("willWriteRunLock === true"), "runtime run lock binding verifier should expose controlled lock write guarantee");
assert(verifyRealExecutorRuntimeRunLockBindingScript.includes("willRunInstaller === false"), "runtime run lock binding verifier should prove no installer execution");
assert(verifyRealExecutorRuntimeAuthorizationTicketBindingScript.includes("authorization-ticket-evidence-missing"), "runtime authorization ticket binding verifier should block payload-only authorization");
assert(verifyRealExecutorRuntimeAuthorizationTicketBindingScript.includes("runtime-authorization-ticket-evidence"), "runtime authorization ticket binding verifier should assert runtime ticket evidence");
assert(verifyRealExecutorRuntimeAuthorizationTicketBindingScript.includes("authorization-run-id-mismatch"), "runtime authorization ticket binding verifier should reject wrong run ids");
assert(verifyRealExecutorRuntimeAuthorizationTicketBindingScript.includes("authorization-ticket-target-mismatch"), "runtime authorization ticket binding verifier should reject wrong targets");
assert(verifyRealExecutorRuntimeAuthorizationTicketBindingScript.includes("desktop-one-click-origin-missing"), "runtime authorization ticket binding verifier should reject non-desktop origins");
assert(verifyRealExecutorRuntimeAuthorizationTicketBindingScript.includes("authorizationTicketExecutable: false"), "runtime authorization ticket binding verifier should prove payload executable flag is not required when evidence is valid");
assert(verifyRealExecutorRuntimeAuthorizationTicketBindingScript.includes("willRunInstaller === false"), "runtime authorization ticket binding verifier should prove no installer execution");
assert(verifyRealExecutorRuntimeFreshCheckBindingScript.includes("fresh-env-check-run-lock-required"), "runtime fresh check binding verifier should reject fresh check evidence without a held lock");
assert(verifyRealExecutorRuntimeFreshCheckBindingScript.includes("fresh-environment-check-missing"), "runtime fresh check binding verifier should prove command stages block without lock-after fresh check evidence");
assert(verifyRealExecutorRuntimeFreshCheckBindingScript.includes("fresh-env-check-evidence-attached"), "runtime fresh check binding verifier should attach controlled fresh check evidence");
assert(verifyRealExecutorRuntimeFreshCheckBindingScript.includes("freshEnvironmentCheckAfterRunLock === true"), "runtime fresh check binding verifier should prove fresh check happened after lock");
assert(verifyRealExecutorRuntimeFreshCheckBindingScript.includes("spawn gate should receive fresh-check runtime evidence"), "runtime fresh check binding verifier should prove guarded spawn gate consumes runtime evidence");
assert(verifyRealExecutorRuntimeFreshCheckBindingScript.includes("real-command-runner-disabled"), "runtime fresh check binding verifier should keep the non-destructive runner switch closed");
assert(verifyRealExecutorRuntimeFreshCheckBindingScript.includes("willRunInstaller === false"), "runtime fresh check binding verifier should prove no installer execution");
assert(verifyRealExecutorRuntimeDownloadChecksumBindingScript.includes("checksum-not-passed"), "runtime download/checksum binding verifier should block installer handoff without runtime checksum evidence");
assert(verifyRealExecutorRuntimeDownloadChecksumBindingScript.includes("downloaded-and-verified"), "runtime download/checksum binding verifier should prove runtime download verifies checksum");
assert(verifyRealExecutorRuntimeDownloadChecksumBindingScript.includes("downloadCached === true"), "runtime download/checksum binding verifier should record cached download evidence");
assert(verifyRealExecutorRuntimeDownloadChecksumBindingScript.includes("installer spawn gate should receive runtime checksum evidence"), "runtime download/checksum binding verifier should pass checksum evidence to installer gate");
assert(verifyRealExecutorRuntimeDownloadChecksumBindingScript.includes("real-command-runner-disabled"), "runtime download/checksum binding verifier should keep the non-destructive runner switch closed");
assert(verifyRealExecutorRuntimeDownloadChecksumBindingScript.includes("willRunInstaller === false"), "runtime download/checksum binding verifier should prove no installer execution");
assert(verifyRealExecutorRuntimeNpmIntegrityBindingScript.includes("npmIntegrityEvidenceReady: true"), "runtime npm integrity binding verifier should prove ready evidence gate");
assert(verifyRealExecutorRuntimeNpmIntegrityBindingScript.includes("npm-integrity-evidence-missing"), "runtime npm integrity binding verifier should block missing runtime npm evidence");
assert(verifyRealExecutorRuntimeNpmIntegrityBindingScript.includes("npm-package-version-not-pinned"), "runtime npm integrity binding verifier should reject unpinned npm packages");
assert(verifyRealExecutorRuntimeNpmIntegrityBindingScript.includes("npm-registry-not-pinned-in-args"), "runtime npm integrity binding verifier should reject missing or mismatched registry args");
assert(verifyRealExecutorRuntimeNpmIntegrityBindingScript.includes("npm-integrity-missing"), "runtime npm integrity binding verifier should reject missing npm integrity");
assert(verifyRealExecutorRuntimeNpmIntegrityBindingScript.includes("npm-package-spec-not-pinned-in-args"), "runtime npm integrity binding verifier should reject missing package args");
assert(verifyRealExecutorRuntimeNpmIntegrityBindingScript.includes("runtimeStateAfter?.npmIntegrityReady === true"), "runtime npm integrity binding verifier should record runtime npm evidence");
assert(verifyRealExecutorRuntimeNpmIntegrityBindingScript.includes("willRunNpmInstall === false"), "runtime npm integrity binding verifier should prove no npm execution");
assert(verifyRealExecutorRuntimePostInstallVerifyBindingScript.includes("previous-mutation-evidence-missing"), "runtime post-install verify binding verifier should block payload-only previous mutation");
assert(verifyRealExecutorRuntimePostInstallVerifyBindingScript.includes("runtime-previous-mutation-evidence"), "runtime post-install verify binding verifier should assert previous mutation evidence");
assert(verifyRealExecutorRuntimePostInstallVerifyBindingScript.includes("previousMutationEvidenceReady === true"), "runtime post-install verify binding verifier should prove verify gate consumes mutation evidence");
assert(verifyRealExecutorRuntimePostInstallVerifyBindingScript.includes("wrong item previous mutation evidence"), "runtime post-install verify binding verifier should reject wrong item evidence");
assert(verifyRealExecutorRuntimePostInstallVerifyBindingScript.includes("stale fresh previous mutation evidence"), "runtime post-install verify binding verifier should reject stale fresh-check evidence");
assert(verifyRealExecutorRuntimePostInstallVerifyBindingScript.includes("willRunInstaller === false"), "runtime post-install verify binding verifier should prove no installer execution");
assert(verifyBundledNpmRepairRealInstallScript.includes('id: "npm", name: "npm", state: "repair"'), "bundled npm repair verifier should reproduce broken npm with detected Node");
assert(verifyBundledNpmRepairRealInstallScript.includes("providerRepairRequired === true"), "bundled npm repair verifier should require Node provider repair");
assert(verifyBundledNpmRepairRealInstallScript.includes("Node should be marked as provider repair for bundled npm"), "bundled npm repair verifier should explain Node repairs npm");
assert(verifyBundledNpmRepairRealInstallScript.includes("verifyAfterPreviousMutationRequired === false"), "bundled npm repair verifier should exempt npm verify from self-mutation evidence");
assert(verifyBundledNpmRepairRealInstallScript.includes("previous-mutation-success-required"), "bundled npm repair verifier should guard against the customer npm verify blocker");
assert(verifyBundledNpmRepairRealInstallScript.includes("previous-mutation-evidence-missing"), "bundled npm repair verifier should guard against bundled verify evidence blockers");
assert(verifyBundledNpmRepairRealInstallScript.includes("real-command-runner-disabled"), "bundled npm repair verifier should remain non-spawning in local verification");
assert(read("scripts/verify-customer-job-retry-package.js").includes("package sidecar should accept controlled preview results for bundled npm plan"), "customer package verifier should prove packaged sidecar accepts controlled npm repair preview results");
assert(read("scripts/verify-customer-job-retry-package.js").includes("package sidecar should reject non-whitelisted tool launch requests"), "customer package verifier should prove packaged sidecar rejects unsupported tool launch requests");
assert(read("scripts/verify-customer-job-retry-package.js").includes("package npm ${sourceName} source should be bundled-with-node"), "customer package verifier should prove packaged manifest keeps npm bundled-with-node");
assert(read("scripts/verify-customer-job-retry-package.js").includes("served package manifest should keep npm domestic bundled-with-node"), "customer package verifier should prove served manifest keeps npm bundled-with-node");
assert(read("scripts/verify-customer-job-retry-package.js").includes("package sidecar should mark Node as provider repair for bundled npm"), "customer package verifier should prove packaged sidecar repairs npm through Node provider repair");
assert(read("scripts/verify-customer-job-retry-package.js").includes("package sidecar bundled npm verify should not require self-mutation evidence"), "customer package verifier should prevent packaged npm verify previous-mutation regression");
assert(openCustomerRealUseHandoffCmd.includes("prepare-customer-real-use-handoff.js"), "customer handoff opener should prepare the fixed latest handoff folder");
assert(openCustomerRealUseHandoffCmd.includes("verify-customer-real-use-handoff.js"), "customer handoff opener should verify the fixed latest handoff folder");
assert(openCustomerRealUseHandoffCmd.includes("customer-real-use-handoff-latest"), "customer handoff opener should open the fixed latest handoff folder");
assert(openCustomerRealUseHandoffCmd.includes("does not launch AI Code Hub"), "customer handoff opener should preserve non-launch safety");
assert(prepareCustomerRealUseHandoffScript.includes("customer-real-use-handoff-latest"), "customer handoff preparer should write the fixed latest handoff folder");
assert(!prepareCustomerRealUseHandoffScript.includes("rmSync(handoffDir"), "customer handoff preparer should not remove the whole handoff directory because Explorer/cmd can hold it open");
assert(prepareCustomerRealUseHandoffScript.includes("prepareHandoffDir"), "customer handoff preparer should refresh known files in place");
assert(prepareCustomerRealUseHandoffScript.includes("cannot replace handoff file"), "customer handoff preparer should explain file-lock replacement failures");
assert(prepareCustomerRealUseHandoffScript.includes("stale extracted handoff directory"), "customer handoff preparer should remove stale extracted package directories from handoff");
assert(prepareCustomerRealUseHandoffScript.includes("CURRENT-PACKAGE.json"), "customer handoff preparer should write machine-readable current package metadata");
assert(prepareCustomerRealUseHandoffScript.includes("NEXT-ACTION.txt"), "customer handoff preparer should write a short next-action file");
assert(prepareCustomerRealUseHandoffScript.includes("README-CUSTOMER-TEST.md"), "customer handoff preparer should write customer test instructions");
assert(prepareCustomerRealUseHandoffScript.includes("下一步-只测这个包.txt"), "customer handoff preparer should write a Chinese one-package checklist");
assert(prepareCustomerRealUseHandoffScript.includes("READ-ME-FIRST-ZH-CN.txt"), "customer handoff preparer should write an ASCII-named Chinese checklist alias");
assert(prepareCustomerRealUseHandoffScript.includes("writeUtf8BomText"), "customer handoff preparer should write the Chinese checklist with UTF-8 BOM for Windows users");
assert(prepareCustomerRealUseHandoffScript.includes("VERIFY-THIS-PACKAGE-SHA256.cmd"), "customer handoff preparer should write a double-click package hash verifier");
assert(prepareCustomerRealUseHandoffScript.includes("Get-FileHash -Algorithm SHA256"), "customer handoff preparer should use Windows SHA256 hash verification");
assert(prepareCustomerRealUseHandoffScript.includes("COLLECT-DESKTOP-DIAGNOSTICS.cmd"), "customer handoff preparer should document diagnostics collection");
assert(prepareCustomerRealUseHandoffScript.includes("IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd"), "customer handoff preparer should document drag/drop import and analysis");
assert(prepareCustomerRealUseHandoffScript.includes("OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd"), "customer handoff preparer should document the diagnostics inbox opener");
assert(prepareCustomerRealUseHandoffScript.includes("ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd"), "customer handoff preparer should document project-side diagnostics analysis");
assert(prepareCustomerRealUseHandoffScript.includes("Do not use any package outside this handoff folder"), "customer handoff preparer should forbid stale packages");
assert(prepareCustomerRealUseHandoffScript.includes("不要从 runtime、桌面、聊天记录或旧文件夹里找其他包"), "customer handoff preparer should warn Chinese testers not to use stale packages");
assert(verifyCustomerRealUseHandoffScript.includes("exactly one customer zip"), "customer handoff verifier should reject ambiguous handoff zips");
assert(verifyCustomerRealUseHandoffScript.includes("byte-for-byte copied"), "customer handoff verifier should prove the handoff zip matches the latest runtime package");
assert(verifyCustomerRealUseHandoffScript.includes("Do not use older runtime packages"), "customer handoff verifier should require stale-package warning");
assert(verifyCustomerRealUseHandoffScript.includes("double-click package hash verifier"), "customer handoff verifier should require the package hash verifier");
assert(verifyCustomerRealUseHandoffScript.includes("Get-FileHash -Algorithm SHA256"), "customer handoff verifier should require Windows SHA256 hash verification");
assert(verifyCustomerRealUseHandoffScript.includes("must not launch the app"), "customer handoff verifier should ensure hash verification is non-launching");
assert(verifyCustomerRealUseHandoffScript.includes("must extract the zip on the test machine"), "customer handoff verifier should reject stale extracted package directories");
assert(verifyCustomerRealUseHandoffScript.includes("Chinese one-package test checklist"), "customer handoff verifier should require the Chinese one-package checklist");
assert(verifyCustomerRealUseHandoffScript.includes("ASCII-named Chinese checklist"), "customer handoff verifier should require the ASCII-named Chinese checklist alias");
assert(verifyCustomerRealUseHandoffScript.includes("match the Chinese-named checklist exactly"), "customer handoff verifier should prevent the two Chinese checklists from drifting");
assert(verifyCustomerRealUseHandoffScript.includes("0xEF, 0xBB, 0xBF"), "customer handoff verifier should require UTF-8 BOM for the Chinese checklist");
assert(verifyCustomerRealUseHandoffScript.includes("不要从 runtime、桌面、聊天记录或旧文件夹里找其他包"), "customer handoff verifier should require the Chinese stale-package warning");
assert(verifyCustomerRealUseHandoffScript.includes("COLLECT-DESKTOP-DIAGNOSTICS.cmd"), "customer handoff verifier should require diagnostics instructions");
assert(verifyCustomerRealUseHandoffScript.includes("IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd"), "customer handoff verifier should require drag/drop diagnostics import instructions");
assert(verifyCustomerRealUseHandoffScript.includes("OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd"), "customer handoff verifier should require diagnostics inbox opener instructions");
assert(verifyCustomerRealUseHandoffScript.includes("ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd"), "customer handoff verifier should require project-side diagnostics analysis instructions");
assert(summarizeDesktopDiagnosticsScript.includes("AI-CODE-HUB-DIAGNOSTICS-SUMMARY.json"), "desktop diagnostics summarizer should write machine-readable summary");
assert(summarizeDesktopDiagnosticsScript.includes("diagnostics-bundle-incomplete"), "desktop diagnostics summarizer should flag incomplete bundles");
assert(summarizeDesktopDiagnosticsScript.includes("stale-customer-package"), "desktop diagnostics summarizer should flag stale packages");
assert(summarizeDesktopDiagnosticsScript.includes("customer-real-use-handoff-latest"), "desktop diagnostics summarizer should point stale package retests to the latest handoff");
assert(summarizeDesktopDiagnosticsScript.includes("install-runs"), "desktop diagnostics summarizer should inspect install run snapshots");
assert(summarizeDesktopDiagnosticsScript.includes("command-logs"), "desktop diagnostics summarizer should inspect command logs");
assert(summarizeDesktopDiagnosticsScript.includes("handler-transactions"), "desktop diagnostics summarizer should inspect handler transactions");
assert(verifyDesktopDiagnosticsSummaryScript.includes("desktop-diagnostics-20260609-142225"), "desktop diagnostics summary verifier should cover the old customer diagnostics fixture");
assert(verifyDesktopDiagnosticsSummaryScript.includes("20260609-140647"), "desktop diagnostics summary verifier should prove stale package detection");
assert(verifyDesktopDiagnosticsSummaryScript.includes("complete local diagnostics should be structurally complete"), "desktop diagnostics summary verifier should cover complete bundle evidence");
assert(importAndAnalyzeDesktopDiagnosticsCmd.includes("import-and-analyze-desktop-diagnostics.js"), "import diagnostics cmd should call the import-and-analyze script");
assert(importAndAnalyzeDesktopDiagnosticsCmd.includes("Drag a desktop-diagnostics-* folder"), "import diagnostics cmd should document drag/drop usage");
assert(importAndAnalyzeDesktopDiagnosticsCmd.includes("does not launch AI Code Hub"), "import diagnostics cmd should preserve non-launch safety");
assert(!importAndAnalyzeDesktopDiagnosticsCmd.includes("AI-Toolbox.exe"), "import diagnostics cmd must not launch the desktop app");
assert(!importAndAnalyzeDesktopDiagnosticsCmd.includes("--execute"), "import diagnostics cmd must not run real install");
assert(openLatestDesktopDiagnosticsInboxCmd.includes("latest-desktop-diagnostics-inbox"), "latest diagnostics inbox opener should use the fixed inbox");
assert(openLatestDesktopDiagnosticsInboxCmd.includes("ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd"), "latest diagnostics inbox opener should point to the analyzer next step");
assert(openLatestDesktopDiagnosticsInboxCmd.includes("start"), "latest diagnostics inbox opener should open Explorer");
assert(!openLatestDesktopDiagnosticsInboxCmd.includes("AI-Toolbox.exe"), "latest diagnostics inbox opener must not launch the desktop app");
assert(!openLatestDesktopDiagnosticsInboxCmd.includes("--execute"), "latest diagnostics inbox opener must not run real install");
assert(analyzeLatestDesktopDiagnosticsCmd.includes("analyze-latest-desktop-diagnostics.js"), "latest diagnostics cmd should call the project-side analyzer");
assert(analyzeLatestDesktopDiagnosticsCmd.includes("%*"), "latest diagnostics cmd should forward explicit path arguments");
assert(analyzeLatestDesktopDiagnosticsCmd.includes("latest-desktop-diagnostics-analysis"), "latest diagnostics cmd should point to fixed analysis output");
assert(analyzeLatestDesktopDiagnosticsCmd.includes("OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd"), "latest diagnostics cmd should point operators to the inbox opener");
assert(analyzeLatestDesktopDiagnosticsCmd.includes("parent folder path"), "latest diagnostics cmd should document explicit parent folder support");
assert(!analyzeLatestDesktopDiagnosticsCmd.includes("AI-Toolbox.exe"), "latest diagnostics cmd must not launch the desktop app");
assert(!analyzeLatestDesktopDiagnosticsCmd.includes("--execute"), "latest diagnostics cmd must not run real install");
assert(analyzeLatestDesktopDiagnosticsScript.includes("latest-desktop-diagnostics-inbox"), "latest diagnostics analyzer should define a fixed inbox");
assert(analyzeLatestDesktopDiagnosticsScript.includes("qqqqqqqqqq"), "latest diagnostics analyzer should scan returned diagnostics folders");
assert(analyzeLatestDesktopDiagnosticsScript.includes("summarizeDiagnostics"), "latest diagnostics analyzer should reuse strict diagnostics summarization");
assert(analyzeLatestDesktopDiagnosticsScript.includes("LATEST-DESKTOP-DIAGNOSTICS-SUMMARY.json"), "latest diagnostics analyzer should write fixed JSON summary");
assert(analyzeLatestDesktopDiagnosticsScript.includes("NEXT-ACTION-ZH-CN.txt"), "latest diagnostics analyzer should write Chinese next-action guidance");
assert(analyzeLatestDesktopDiagnosticsScript.includes("writeChineseNextAction"), "latest diagnostics analyzer should generate Chinese diagnostics guidance");
assert(analyzeLatestDesktopDiagnosticsScript.includes("priority: 1") && analyzeLatestDesktopDiagnosticsScript.includes("priority: 2") && analyzeLatestDesktopDiagnosticsScript.includes("priority: 3"), "latest diagnostics analyzer should prefer inbox/returned diagnostics before runtime diagnostics");
assert(analyzeLatestDesktopDiagnosticsScript.includes("scanDiagnosticsTree"), "latest diagnostics analyzer should scan explicit parent folders for diagnostics bundles");
assert(importAndAnalyzeDesktopDiagnosticsScript.includes("latest-desktop-diagnostics-inbox"), "import diagnostics script should copy into the fixed inbox");
assert(importAndAnalyzeDesktopDiagnosticsScript.includes("discoverDiagnosticsCandidates"), "import diagnostics script should reuse analyzer discovery");
assert(importAndAnalyzeDesktopDiagnosticsScript.includes("destination escaped diagnostics inbox"), "import diagnostics script should guard inbox destination boundary");
assert(importAndAnalyzeDesktopDiagnosticsScript.includes("analyze-latest-desktop-diagnostics.js"), "import diagnostics script should analyze immediately after import");
assert(verifyLatestDesktopDiagnosticsAnalysisScript.includes("not treat local smoke runtime roots as diagnostics bundles"), "latest diagnostics analyzer verifier should prevent selecting smoke runtime roots");
assert(verifyLatestDesktopDiagnosticsAnalysisScript.includes("prefer inbox over newer qqqqqqqqq diagnostics"), "latest diagnostics analyzer verifier should prove source priority beats mtime");
assert(verifyLatestDesktopDiagnosticsAnalysisScript.includes("accept an explicit parent folder"), "latest diagnostics analyzer verifier should prove explicit parent folder support");
assert(verifyLatestDesktopDiagnosticsAnalysisScript.includes("SelectedDiagnostics="), "latest diagnostics analyzer verifier should require source metadata");
assert(verifyLatestDesktopDiagnosticsAnalysisScript.includes("NEXT-ACTION-ZH-CN.txt"), "latest diagnostics analyzer verifier should require Chinese next-action output");
assert(verifyImportAndAnalyzeDesktopDiagnosticsScript.includes("import and analyze should succeed for an explicit parent folder"), "import diagnostics verifier should prove parent-folder import");
assert(verifyImportAndAnalyzeDesktopDiagnosticsScript.includes("latest summary should point at imported diagnostics"), "import diagnostics verifier should prove analyzer uses imported diagnostics");
assert(verifyImportAndAnalyzeDesktopDiagnosticsScript.includes("Chinese next-action file should be readable after import"), "import diagnostics verifier should prove Chinese next-action output after import");
assert(verifyRealExecutorRuntimeFallbackResumeBindingScript.includes("fallback-resume-evidence-missing"), "runtime fallback resume binding verifier should block payload-only fallback evidence");
assert(verifyRealExecutorRuntimeFallbackResumeBindingScript.includes("runtime-fallback-resume-evidence"), "runtime fallback resume binding verifier should assert runtime fallback evidence");
assert(verifyRealExecutorRuntimeFallbackResumeBindingScript.includes("wrong item fallback evidence"), "runtime fallback resume binding verifier should reject wrong item evidence");
assert(verifyRealExecutorRuntimeFallbackResumeBindingScript.includes("stale fallback evidence"), "runtime fallback resume binding verifier should reject stale fresh-check evidence");
assert(verifyRealExecutorRuntimeFallbackResumeBindingScript.includes("try-fallback-source"), "runtime fallback resume binding verifier should preserve fallback action");
assert(verifyRealExecutorRuntimeFallbackResumeBindingScript.includes("willRunInstaller === false"), "runtime fallback resume binding verifier should prove no installer execution");
assert(sidecarSource.includes("function buildRuntimeFallbackResumeEvidenceFromResumeHint"), "sidecar should rebuild fallback resume evidence from persisted resume hints");
assert(sidecarSource.includes("async function restoreRuntimeFallbackResumeEvidenceFromResumeHint"), "sidecar should restore persisted fallback resume evidence from disk");
assert(sidecarSource.includes("fallback-resume-hint-file-outside-root"), "persisted resume hint restore should enforce root boundary");
assert(sidecarSource.includes("fallback-resume-hint-item-mismatch"), "persisted resume hint restore should reject wrong items");
assert(sidecarSource.includes("fallback-resume-hint-stale-fresh-check"), "persisted resume hint restore should reject stale fresh-check evidence");
assert(sidecarSource.includes("fallback-resume-hint-run-lock-not-held"), "persisted resume hint restore should require a held run lock");
assert(sidecarSource.includes("restorePersistedFallbackResumeEvidenceForStage"), "fallback stages should attempt persisted resume recovery before spawn gate checks");
assert(sidecarSource.includes("sourcePriority: spawnGate.sourcePriority"), "guarded command resume hints should persist source priority for fallback recovery");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("restoreRuntimeFallbackResumeEvidenceFromResumeHint"), "persisted resume evidence verifier should call restore helper");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("guarded-real-command-resume-hint"), "persisted resume evidence verifier should cover guarded command resume hints");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("real-executor-handler-resume-hint"), "persisted resume evidence verifier should cover handler transaction resume hints");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("fallback-resume-hint-file-outside-root"), "persisted resume evidence verifier should reject outside-root hints");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("fallback-resume-hint-item-mismatch"), "persisted resume evidence verifier should reject wrong item hints");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("fallback-resume-hint-stale-fresh-check"), "persisted resume evidence verifier should reject stale fresh-check hints");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("fallback-resume-hint-run-lock-not-held"), "persisted resume evidence verifier should reject missing run lock");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("runtimeStateBefore?.fallbackResumeReady === true"), "persisted resume evidence verifier should prove dispatch restores evidence before fallback handler");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("willRunInstaller === false"), "persisted resume evidence verifier should prove no installer execution");
assert(verifyRealExecutorPersistedResumeEvidenceScript.includes("willMutateSystem === false"), "persisted resume evidence verifier should prove no system mutation");
assert(verifyRealCommandExecutionBoundaryScript.includes("buildRealCommandExecutionBoundaryContract"), "command boundary verifier should read the boundary contract");
assert(verifyRealCommandExecutionBoundaryScript.includes("buildRealCommandExecutionBoundaryPlan"), "command boundary verifier should build the boundary plan");
assert(verifyRealCommandExecutionBoundaryScript.includes("admin-uac-policy-known"), "command boundary verifier should require admin/UAC policy");
assert(verifyRealCommandExecutionBoundaryScript.includes("pathRepairHandoffReady === false"), "command boundary verifier should keep PATH repair handoff blocked for mutation rows");
assert(verifyRealCommandExecutionBoundaryScript.includes("post-install-verify-read-only"), "command boundary verifier should prove verify rows are read-only");
assert(verifyRealCommandExecutionBoundaryScript.includes("commandBoundaryFailedGateCount"), "command boundary verifier should assert blocked snapshot summaries");
assert(verifyGuardedRealCommandRunnerPreflightScript.includes("buildGuardedRealCommandRunnerPreflightPlan"), "guarded runner preflight verifier should build the preflight plan");
assert(verifyGuardedRealCommandRunnerPreflightScript.includes("command-log-preparation-disabled"), "guarded runner preflight verifier should prove log preparation remains disabled");
assert(verifyGuardedRealCommandRunnerPreflightScript.includes("noBackgroundElevation === true"), "guarded runner preflight verifier should block background elevation");
assert(verifyGuardedRealCommandRunnerPreflightScript.includes("userCancellationExitCode === 1602"), "guarded runner preflight verifier should preserve user cancellation handling");
assert(verifyGuardedRealCommandRunnerPreflightScript.includes("preflight must not create log files"), "guarded runner preflight verifier should prove no log files are created");
assert(verifyGuardedRealCommandRunnerPreflightScript.includes("commandRunnerPreflightBlockerCount"), "guarded runner preflight verifier should assert blocked snapshot summaries");
assert(verifyGuardedRealCommandLogPreparationScript.includes("buildGuardedRealCommandLogPreparationPlan"), "guarded command log preparation verifier should build the preparation plan");
assert(verifyGuardedRealCommandLogPreparationScript.includes("prepareGuardedRealCommandRunnerLogs"), "guarded command log preparation verifier should call the controlled preparation function");
assert(verifyGuardedRealCommandLogPreparationScript.includes("enabled command log preparation must not spawn"), "guarded command log preparation verifier should prove no command spawn");
assert(verifyGuardedRealCommandLogPreparationScript.includes("after snapshot must not be created before command completion"), "guarded command log preparation verifier should prevent early after snapshots");
assert(verifyGuardedRealCommandLogPreparationScript.includes("resume hint must not be created before retryable failure"), "guarded command log preparation verifier should prevent early resume hints");
assert(verifyGuardedRealCommandLogPreparationScript.includes("commandLogPreparationBlockerCount"), "guarded command log preparation verifier should assert blocked snapshot summaries");
assert(verifyGuardedRealCommandSpawnGateScript.includes("buildGuardedRealCommandSpawnGatePlan"), "guarded command spawn gate verifier should build the spawn gate plan");
assert(verifyGuardedRealCommandSpawnGateScript.includes("command-log-placeholders-not-prepared"), "guarded command spawn gate verifier should require prepared logs");
assert(verifyGuardedRealCommandSpawnGateScript.includes("run-lock-not-held"), "guarded command spawn gate verifier should require run lock");
assert(verifyGuardedRealCommandSpawnGateScript.includes("admin-uac-not-approved"), "guarded command spawn gate verifier should require admin/UAC approval");
assert(verifyGuardedRealCommandSpawnGateScript.includes("checksum-not-passed"), "guarded command spawn gate verifier should require checksum before installer spawn");
assert(verifyGuardedRealCommandSpawnGateScript.includes("prepared spawn gate must still not spawn"), "guarded command spawn gate verifier should prove no spawn even after logs are ready");
assert(verifyGuardedRealCommandSpawnGateScript.includes("guarded-real-command-execution-audit"), "guarded command spawn gate verifier should assert execution audit");
assert(verifyGuardedRealCommandSpawnGateScript.includes("readyExceptExecutor === true"), "guarded command spawn gate verifier should prove audit is ready except executor");
assert(verifyGuardedRealCommandSpawnGateScript.includes("commandSpawnGateBlockerCount"), "guarded command spawn gate verifier should assert blocked snapshot summaries");
assert(verifyGuardedRealCommandResultFinalizationScript.includes("finalizeGuardedRealCommandRunnerLogs"), "guarded command result finalization verifier should call the finalizer");
assert(verifyGuardedRealCommandResultFinalizationScript.includes("command-result-finalization-disabled"), "guarded command result finalization verifier should prove finalization is disabled by default");
assert(verifyGuardedRealCommandResultFinalizationScript.includes("guarded-real-command-after-snapshot"), "guarded command result finalization verifier should assert after snapshots");
assert(verifyGuardedRealCommandResultFinalizationScript.includes("guarded-real-command-resume-hint"), "guarded command result finalization verifier should assert resume hints");
assert(verifyGuardedRealCommandResultFinalizationScript.includes("try-fallback-source"), "guarded command result finalization verifier should cover fallback decision");
assert(verifyGuardedRealCommandResultFinalizationScript.includes("must not spawn or mutate"), "guarded command result finalization verifier should prove no spawn/mutation");
assert(verifyGuardedCommandFixtureRunnerScript.includes("runGuardedCommandFixtureRunner"), "guarded fixture runner verifier should call the runner");
assert(verifyGuardedCommandFixtureRunnerScript.includes("fixture-command-runner-disabled"), "guarded fixture runner verifier should prove default disabled state");
assert(verifyGuardedCommandFixtureRunnerScript.includes("stream stdout log"), "guarded fixture runner verifier should prove stdout streaming");
assert(verifyGuardedCommandFixtureRunnerScript.includes("stream stderr log"), "guarded fixture runner verifier should prove stderr streaming");
assert(verifyGuardedCommandFixtureRunnerScript.includes("fixture-command-runner-command-outside-root"), "guarded fixture runner verifier should prove fixture root boundary");
assert(verifyGuardedCommandFixtureRunnerScript.includes("willRunInstaller === false"), "guarded fixture runner verifier should prove no real installer execution");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("runGuardedRealCommandRunner"), "guarded real runner verifier should call the fail-closed runner");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("executionAudit"), "guarded real runner verifier should assert execution audit");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("real-command-runner-disabled"), "guarded real runner verifier should prove default disabled state");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("executorImplemented === true"), "guarded real runner verifier should prove executor is implemented");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("real-command-runner-allowlist:"), "guarded real runner verifier should prove repeated allowlist checks");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("must not finalize after snapshot"), "guarded real runner verifier should prove no after snapshot is written");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("must not write resume hint"), "guarded real runner verifier should prove no resume hint is written");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("shell false"), "guarded real runner verifier should assert shell false");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("spawn-started"), "guarded real runner verifier should prove no spawn events are written");
assert(verifyGuardedRealCommandRunnerFailClosedScript.includes("process helper unreachable"), "guarded real runner verifier should prove process helper remains unreachable while blocked");
assert(verifyGuardedRealCommandProcessSealScript.includes("buildGuardedRealCommandProcessSeal"), "guarded process seal verifier should call the seal builder");
assert(verifyGuardedRealCommandProcessSealScript.includes("process-seal-command-mismatch"), "guarded process seal verifier should reject command mismatch");
assert(verifyGuardedRealCommandProcessSealScript.includes("process-seal-shell-enabled"), "guarded process seal verifier should reject shell execution");
assert(verifyGuardedRealCommandProcessSealScript.includes("process-seal-env-not-allowlisted"), "guarded process seal verifier should reject unsafe env plans");
assert(verifyGuardedRealCommandProcessSealScript.includes("processResult.willSpawn !== true"), "guarded process seal verifier should prove no-spawn runner branch exists");
assert(verifyGuardedRealCommandProcessSealScript.includes('state: "spawn-error"'), "guarded process seal verifier should prove spawn errors are logged");
assert(verifyGuardedRealCommandRunnerControlledResultScript.includes("controlledGuardedCommandRunnerResult"), "guarded controlled runner result verifier should inject controlled results");
assert(verifyGuardedRealCommandRunnerControlledResultScript.includes("guarded-runner-completed"), "guarded controlled runner result verifier should prove handler success status");
assert(verifyGuardedRealCommandRunnerControlledResultScript.includes("continue-to-verify"), "guarded controlled runner result verifier should prove success hands off to verify");
assert(verifyGuardedRealCommandRunnerControlledResultScript.includes("try-fallback-source"), "guarded controlled runner result verifier should prove failure hands off to fallback");
assert(verifyGuardedRealCommandRunnerControlledResultScript.includes("guarded-real-command-resume-hint"), "guarded controlled runner result verifier should assert resume hints");
assert(verifyGuardedRealCommandRunnerControlledResultScript.includes("willRunInstaller === false"), "guarded controlled runner result verifier should prove no real installer execution");
assert(verifyGuardedRealCommandRunnerControlledResultScript.includes("willRunNpmInstall === false"), "guarded controlled runner result verifier should prove no real npm execution");
assert(verifyGuardedRealCommandRunnerHandlerIntegrationScript.includes("guarded-real-command-handler-handoff"), "guarded handler integration verifier should assert handler handoff mode");
assert(verifyGuardedRealCommandRunnerHandlerIntegrationScript.includes("runRealInstallExecutorHandler"), "guarded handler integration verifier should invoke executor handlers");
assert(verifyGuardedRealCommandRunnerHandlerIntegrationScript.includes("realCommandRunnerEnabled: true"), "guarded handler integration verifier should explicitly enable runner handoff");
assert(verifyGuardedRealCommandRunnerHandlerIntegrationScript.includes("spawnGateClearedExceptExecutor === true"), "guarded handler integration verifier should prove final gates clear except executor");
assert(verifyGuardedRealCommandRunnerHandlerIntegrationScript.includes("guarded-real-command-spawn-plan"), "guarded handler integration verifier should assert runner spawn plan handoff");
assert(verifyGuardedRealCommandRunnerHandlerIntegrationScript.includes("must not write after snapshot"), "guarded handler integration verifier should prove no after snapshot is written");
assert(verifyGuardedRealCommandRunnerHandlerIntegrationScript.includes("must not run npm"), "guarded handler integration verifier should prove no npm mutation");
assert(verifyRealExecutorFlipChecklistScript.includes("buildRealExecutorFlipChecklist"), "real executor flip checklist verifier should call the checklist builder");
assert(verifyRealExecutorFlipChecklistScript.includes("/api/env/install/real-executor-checklist"), "real executor flip checklist verifier should cover the API endpoint");
assert(verifyRealExecutorFlipChecklistScript.includes("ready-to-enable-real-execution"), "real executor flip checklist verifier should prove switches are enabled behind gates");
assert(verifyRealExecutorFlipChecklistScript.includes("developmentAuthorization.authorized === true"), "real executor flip checklist verifier should record user development authorization");
assert(verifyRealExecutorFlipChecklistScript.includes("runAuthorization.issued === true"), "real executor flip checklist verifier should require per-run ticket evidence");
assert(verifyRealExecutorFlipChecklistScript.includes("command-spawn-gates-ready-except-executor"), "real executor flip checklist verifier should assert guarded spawn readiness");
assert(verifyRealExecutorFlipChecklistScript.includes("bare releaseSmokeVerified boolean should not satisfy smoke evidence gate"), "real executor flip checklist verifier should reject bare release smoke booleans");
assert(verifyRealExecutorFlipChecklistScript.includes("partial release smoke script evidence should not satisfy smoke gate"), "real executor flip checklist verifier should reject partial smoke evidence");
assert(verifyRealExecutorFlipChecklistScript.includes("preparedChecklist.smokeEvidence?.release?.satisfied === true"), "real executor flip checklist verifier should accept complete structured smoke evidence");
assert(verifyRealExecutorFlipChecklistScript.includes("capabilities should expose flip checklist"), "real executor flip checklist verifier should cover capabilities exposure");
assert(verifyRealExecutorFlipChecklistScript.includes("real install plan should expose flip checklist"), "real executor flip checklist verifier should cover plan exposure");
assert(read("scripts/verify-real-executor-runtime-skeleton.js").includes("real-install-executor-runtime-result"), "runtime skeleton verifier should cover runtime runner result");
assert(read("scripts/verify-real-install-readiness.js").includes("runSilentInstallerHandler"), "real install readiness verifier should assert installer handler mapping");
assert(read("scripts/verify-real-install-readiness.js").includes("runNpmGlobalInstallHandler"), "real install readiness verifier should assert npm handler mapping");
assert(read("scripts/verify-real-install-readiness.js").includes("blocked snapshot should guarantee no system mutation"), "real install readiness verifier should assert blocked snapshot system safety");
assert(read("scripts/verify-real-install-readiness.js").includes("buildInstallerExitCodePolicy"), "real install readiness verifier should cover installer exit code policy builder");
assert(read("scripts/verify-real-install-readiness.js").includes("classifyInstallerExitCode"), "real install readiness verifier should cover installer exit code classifier");
assert(read("scripts/verify-real-install-readiness.js").includes("exit code 3010 should be success requiring reboot and verify"), "real install readiness verifier should assert reboot-success classification");
assert(read("scripts/verify-real-install-readiness.js").includes("exit code 1619 should trigger fallback source"), "real install readiness verifier should assert fallback-triggering exit code");
assert(read("scripts/verify-real-install-readiness.js").includes("@openai/codex@1.2.3"), "real install readiness verifier should cover generated npm install args without explicit args");
assert(read("scripts/verify-real-install-readiness.js").includes("npm install command should pin registry source"), "real install readiness verifier should assert generated npm registry pinning");
assert(read("scripts/verify-real-install-readiness.js").includes("npm command plan should carry package integrity metadata"), "real install readiness verifier should assert npm integrity propagation");
assert(verifySidecarScript.includes("authorizationPreview"), "sidecar verifier should cover preview-only authorization API payloads");
assert(verifySidecarScript.includes("authorizationTicket?.issued === true"), "sidecar verifier should cover issued preview authorization tickets");
assert(verifySidecarScript.includes("authorization-ticket-missing"), "sidecar verifier should require missing authorization ticket blocker");
assert(verifySidecarScript.includes("/api/env/install/capabilities"), "sidecar verifier should cover install capabilities API");
assert(verifySidecarScript.includes("downloadOnly?.enabled === false"), "sidecar verifier should require download-only disabled by default");
assert(verifySidecarScript.includes("installerExecution?.realExecutor?.canRunInstaller === false"), "sidecar verifier should require real installer execution blocked");
assert(verifySidecarScript.includes("installerExecution?.fixtureExecutor?.fixtureOnly === true"), "sidecar verifier should require fixture-only installer execution contract");
assert(verifySidecarScript.includes("npmExecution?.realNpm?.canRunNpmInstall === false"), "sidecar verifier should require real npm install blocked");
assert(verifySidecarScript.includes("npmExecution?.fixtureNpm?.fixtureOnly === true"), "sidecar verifier should require fixture-only npm execution contract");
assert(verifySidecarScript.includes("pathRepair?.realPathRepair?.canWriteUserPath === false"), "sidecar verifier should require real user PATH writes blocked");
assert(verifySidecarScript.includes("pathRepair?.fixturePathRepair?.fixtureOnly === true"), "sidecar verifier should require fixture-only PATH repair contract");
assert(verifySidecarScript.includes("transactionLogging?.realTransactionLogging?.canWriteInstallLogs === true"), "sidecar verifier should require guarded real install log writes");
assert(verifySidecarScript.includes("transactionLogging?.fixtureTransactionLogging?.fixtureOnly === true"), "sidecar verifier should require fixture-only transaction logging contract");
assert(verifySidecarScript.includes("transactionPlan"), "sidecar verifier should cover transaction safety plan API payloads");
assert(verifySidecarScript.includes("real-install-blocked-snapshot"), "sidecar verifier should cover blocked snapshot API payloads");
assert(verifySidecarScript.includes("blocked snapshot should guarantee no npm install"), "sidecar verifier should prove blocked snapshot prevents npm install");
assert(verifySidecarScript.includes("exitCodePolicy?.kind === \"msi\""), "sidecar verifier should require MSI exit code policy in API payloads");
assert(verifySidecarScript.includes("exitCodePolicy?.kind === \"npm\""), "sidecar verifier should require npm exit code policy in API payloads");
assert(verifySidecarScript.includes("@openai/codex@0.137.0"), "sidecar verifier should require pinned Codex npm package version in install plan API");
assert(verifySidecarScript.includes("--registry=https://registry.npmmirror.com"), "sidecar verifier should require Codex domestic npm registry in install plan API");
assert(verifySidecarScript.includes("--registry=https://registry.npmjs.org"), "sidecar verifier should require Codex global npm registry in install plan API");
assert(verifySidecarScript.includes("codex domestic API command should carry integrity metadata"), "sidecar verifier should require Codex npm integrity in install plan API");
assert(writeRealInstallGapReportScript.includes("validateManifestForRealInstall"), "real install gap report should use the canonical readiness validation");
assert(writeRealInstallGapReportScript.includes("readinessMatrix"), "real install gap report should read the readiness matrix");
assert(writeRealInstallGapReportScript.includes("real-install-gap.md"), "real install gap report should write a Markdown summary");
assert(writeRealInstallGapReportScript.includes("manifestPathForCheck"), "real install gap report should map missing checks to manifest paths");
assert(writeRealInstallGapReportScript.includes("expectedValueForCheck"), "real install gap report should describe expected values for missing checks");
assert(writeRealInstallGapReportScript.includes("workstreamsForActionItems"), "real install gap report should group action items into workstreams");
assert(writeRealInstallGapReportScript.includes("actionItems"), "real install gap report should emit flat action items");
assert(writeRealInstallGapReportScript.includes("clean Windows VM"), "real install gap report should point to VM smoke after manifest gaps are closed");
assert(verifyRealInstallGapReportScript.includes("actionItems.length === missingChecks.length"), "gap report verifier should require one action item per missing check");
assert(verifyRealInstallGapReportScript.includes("missingCheckCount === 0"), "gap report verifier should require all manifest-data gaps to be closed");
assert(verifyRealInstallGapReportScript.includes("| webview2 | ready | none |"), "gap report verifier should require WebView2 to be ready");
assert(writeP0StatusReportScript.includes("blocked-by-vm-real-install-smoke"), "P0 status report should expose the VM real install smoke blocker");
assert(writeP0StatusReportScript.includes("vm-real-install-smoke-required"), "P0 status report should preserve the final VM smoke gate");
assert(writeP0StatusReportScript.includes("vm-real-install-smoke.json"), "P0 status report should read VM real install smoke evidence");
assert(writeP0StatusReportScript.includes("2026.06-p0-vm-real-install-smoke.v1"), "P0 status report should require VM smoke evidence schema");
assert(writeP0StatusReportScript.includes("release-exe-sha256-mismatch"), "P0 status report should bind VM smoke evidence to release exe hash");
assert(writeP0StatusReportScript.includes("readVmSmokePackageZipSha256"), "P0 status report should read the current VM smoke package zip hash");
assert(writeP0StatusReportScript.includes("package-zip-sha256-mismatch"), "P0 status report should bind VM smoke evidence to the current package zip hash");
assert(writeP0StatusReportScript.includes("expectedPackageZipSha256"), "P0 status report should expose the expected package zip hash for debugging");
assert(writeP0StatusReportScript.includes("loginUnlockedAfterCompletion"), "P0 status report should require login unlock evidence after completion");
assert(writeP0StatusReportScript.includes("operator-confirmation-required"), "P0 status report should require explicit VM operator confirmation");
assert(writeP0StatusReportScript.includes("replace(/^\\uFEFF/, \"\")"), "P0 status report should tolerate UTF-8 BOM in returned VM evidence");
assert(writeP0StatusReportScript.includes("manifest-real-install-data"), "P0 status report should include manifest data readiness");
assert(writeP0StatusReportScript.includes("final-flip-checklist"), "P0 status report should include the final executor checklist state");
assert(runLocalRealInstallSmokeScript.includes("assertDiagnosticsBundle"), "local real install smoke should verify complete diagnostics bundle shape");
assert(runLocalRealInstallSmokeScript.includes("exportAndVerifyDiagnostics"), "local real install smoke should centralize diagnostics export verification");
assert(runLocalRealInstallSmokeScript.includes("local-smoke-diagnostics-response-${label}.json"), "local real install smoke should write label-specific diagnostics response artifacts");
assert(runLocalRealInstallSmokeScript.includes('exportAndVerifyDiagnostics(baseUrl, runtimeRoot, "preflight")'), "local real install smoke preflight should export and verify diagnostics");
assert(runLocalRealInstallSmokeScript.includes("--preview-missing-targets="), "local real install smoke should support preflight-only missing-target preview");
assert(runLocalRealInstallSmokeScript.includes("cannot be combined with --execute"), "local real install smoke should fail closed when preview missing targets are combined with execute");
assert(runLocalRealInstallSmokeScript.includes("local-smoke-preview-results.json"), "local real install smoke should write preview result evidence");
assert(runLocalRealInstallSmokeScript.includes("previewResultsControlled === true"), "local real install smoke should prove controlled preview results");
assert(runLocalRealInstallSmokeScript.includes("uniqueRunStamp"), "local real install smoke should use a unique runtime directory stamp");
assert(runLocalRealInstallSmokeScript.includes("process.pid"), "local real install smoke should include process id in runtime directory names");
assert(runLocalRealInstallSmokeScript.includes("diagnosticsBundleDir"), "local real install smoke should print the diagnostics bundle directory");
for (const artifactName of ["SUMMARY.txt", "runtime-artifacts.json", "install-runs", "real-run-locks", "command-logs", "handler-transactions", "app.log"]) {
  assert(runLocalRealInstallSmokeScript.includes(artifactName), `local real install smoke should verify diagnostics artifact ${artifactName}`);
}
assert(verifyLocalRealInstallSmokePreviewScript.includes("--preview-missing-targets=git"), "local smoke preview verifier should run a forced missing Git plan");
assert(verifyLocalRealInstallSmokePreviewScript.includes("preview missing targets must fail when combined with --execute"), "local smoke preview verifier should prove execute+preview fails closed");
assert(verifyLocalRealInstallSmokePreviewScript.includes("preview run must not execute"), "local smoke preview verifier should prove no execution");
assert(verifyLocalRealInstallSmokePreviewScript.includes("plan install queue should include git"), "local smoke preview verifier should prove the install queue is exercised");
assert(verifyLocalRealInstallSmokePreviewScript.includes("preview diagnostics should include"), "local smoke preview verifier should prove diagnostics remain complete");
assert(summarizeLocalRealInstallSmokeScript.includes("all-installed-no-targets"), "local smoke summarizer should classify all-installed no-target evidence");
assert(summarizeLocalRealInstallSmokeScript.includes("execute-skipped-no-targets"), "local smoke summarizer should classify execute no-target skips");
assert(summarizeLocalRealInstallSmokeScript.includes("realInstallMutationProven"), "local smoke summarizer should expose whether mutation install evidence is proven");
assert(summarizeLocalRealInstallSmokeScript.includes("doesNotReplaceVmSmoke"), "local smoke summarizer should distinguish local evidence from VM smoke evidence");
assert(summarizeLocalRealInstallSmokeScript.includes("LOCAL-REAL-INSTALL-SMOKE-SUMMARY.json"), "local smoke summarizer should write machine-readable summary");
assert(verifyLocalRealInstallSmokeSummaryScript.includes("all-installed fixture must not prove real install mutation"), "local smoke summary verifier should prevent no-target evidence from proving mutation");
assert(verifyLocalRealInstallSmokeSummaryScript.includes("execute skipped fixture must not prove mutation"), "local smoke summary verifier should prevent execute no-target skips from proving mutation");
assert(verifyLocalRealInstallSmokeSummaryScript.includes("completed fixture with mutation artifacts should prove local mutation evidence"), "local smoke summary verifier should prove completed mutation evidence");
assert(verifyLocalRealInstallSmokeSummaryScript.includes("completed local mutation evidence still must not replace clean VM/customer smoke"), "local smoke summary verifier should keep VM/customer smoke as final P0 evidence");
assert(verifyLocalRealInstallSmokeSummaryScript.includes("failed fixture should be executed-failed-diagnosable"), "local smoke summary verifier should cover diagnosable failures");
assert(writeVmRealInstallSmokeTemplateScript.includes("vm-real-install-smoke.template.json"), "VM smoke template writer should write a template path, not final evidence by default");
assert(writeVmRealInstallSmokeTemplateScript.includes("createHash"), "VM smoke template writer should prefill release SHA-256 values");
assert(writeVmRealInstallSmokeTemplateScript.includes("verified: false"), "VM smoke template writer should not mark generated templates as verified");
assert(writeVmRealInstallSmokeTemplateScript.includes("operatorConfirmedAllEvidenceChecked: false"), "VM smoke template writer should require explicit operator confirmation");
assert(writeVmRealInstallSmokeTemplateScript.includes("zipSha256: \"\""), "VM smoke template writer should leave package zip hash empty until VM extraction");
assert(writeVmRealInstallSmokeTemplateScript.includes("build/bin/AI-Toolbox.exe"), "VM smoke template writer should hash the release executable");
assert(writeVmRealInstallSmokeTemplateScript.includes("build/bin/env/manifest.json"), "VM smoke template writer should hash the release manifest");
assert(writeVmRealInstallSmokeTemplateScript.includes("build/bin/sidecars/env-sidecar.exe"), "VM smoke template writer should hash the release sidecar");
assert(prepareVmRealInstallSmokePackageScript.includes("runtime\", \"vm-real-install-smoke-package"), "VM smoke package script should default to a runtime output directory");
assert(prepareVmRealInstallSmokePackageScript.includes("release/AI-Toolbox.exe"), "VM smoke package script should document launching the packaged release executable");
assert(prepareVmRealInstallSmokePackageScript.includes("SHA256SUMS.txt"), "VM smoke package script should write SHA256SUMS.txt");
assert(prepareVmRealInstallSmokePackageScript.includes("PACKAGE-MANIFEST.json"), "VM smoke package script should write a machine-readable package manifest");
assert(prepareVmRealInstallSmokePackageScript.includes("README-VM-SMOKE.md"), "VM smoke package script should write operator instructions");
assert(prepareVmRealInstallSmokePackageScript.includes("EVIDENCE-CHECKLIST.md"), "VM smoke package script should write the evidence checklist");
assert(prepareVmRealInstallSmokePackageScript.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "VM smoke package script should write the VM evidence helper");
assert(prepareVmRealInstallSmokePackageScript.includes("TEST-VM-SMOKE-EVIDENCE.ps1"), "VM smoke package script should write the VM evidence self-check helper");
assert(prepareVmRealInstallSmokePackageScript.includes("PACKAGE-ZIP-SHA256.txt"), "VM smoke package script should bind evidence to the verified package zip hash proof");
assert(prepareVmRealInstallSmokePackageScript.includes("$Evidence.package.zipSha256 = $PackageZipSha256"), "VM smoke evidence helper should write package.zipSha256");
assert(prepareVmRealInstallSmokePackageScript.includes("ConfirmAllEvidenceChecked"), "VM smoke evidence helper should require explicit checklist confirmation");
assert(prepareVmRealInstallSmokePackageScript.includes("ConfirmGateEvidenceChecked"), "VM smoke evidence helper should require gate evidence confirmation");
assert(prepareVmRealInstallSmokePackageScript.includes("ConfirmFlowEvidenceChecked"), "VM smoke evidence helper should require flow evidence confirmation");
assert(prepareVmRealInstallSmokePackageScript.includes("ConfirmItemEvidenceChecked"), "VM smoke evidence helper should require item evidence confirmation");
assert(prepareVmRealInstallSmokePackageScript.includes("ConfirmArtifactsCollected"), "VM smoke evidence helper should require artifact collection confirmation");
assert(prepareVmRealInstallSmokePackageScript.includes("UTF8Encoding($false)"), "VM smoke evidence helper should write UTF-8 without BOM");
assert(prepareVmRealInstallSmokePackageScript.includes("write-vm-real-install-smoke-template.js"), "VM smoke package script should include the generated evidence template");
assert(prepareVmRealInstallSmokePackageScript.includes("accept-vm-real-install-smoke-evidence.js"), "VM smoke package script should document evidence import after VM run");
assert(prepareVmRealInstallSmokePackageScript.includes("Do not run this smoke on the developer host"), "VM smoke package script should preserve host safety warning");
assert(verifyVmRealInstallSmokePackageScript.includes("SHA256SUMS.txt"), "VM smoke package verifier should check SHA256SUMS.txt");
assert(verifyVmRealInstallSmokePackageScript.includes("PACKAGE-MANIFEST.json"), "VM smoke package verifier should check PACKAGE-MANIFEST.json");
assert(verifyVmRealInstallSmokePackageScript.includes("EVIDENCE-CHECKLIST.md"), "VM smoke package verifier should check EVIDENCE-CHECKLIST.md");
assert(verifyVmRealInstallSmokePackageScript.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "VM smoke package verifier should check the VM evidence helper");
assert(verifyVmRealInstallSmokePackageScript.includes("TEST-VM-SMOKE-EVIDENCE.ps1"), "VM smoke package verifier should check the VM evidence self-check helper");
assert(verifyVmRealInstallSmokePackageScript.includes("operatorConfirmedAllEvidenceChecked"), "VM smoke package verifier should require the operator confirmation field");
assert(verifyVmRealInstallSmokePackageScript.includes("package.zipSha256"), "VM smoke package verifier should require package zip evidence binding");
assert(verifyVmRealInstallSmokePackageScript.includes("Missing package zip hash proof"), "VM smoke package verifier should require evidence writer to demand package zip proof");
assert(verifyVmRealInstallSmokePackageScript.includes("ConfirmGateEvidenceChecked"), "VM smoke package verifier should require gate confirmation checks");
assert(verifyVmRealInstallSmokePackageScript.includes("ConfirmFlowEvidenceChecked"), "VM smoke package verifier should require flow confirmation checks");
assert(verifyVmRealInstallSmokePackageScript.includes("ConfirmItemEvidenceChecked"), "VM smoke package verifier should require item confirmation checks");
assert(verifyVmRealInstallSmokePackageScript.includes("ConfirmArtifactsCollected"), "VM smoke package verifier should require artifact confirmation checks");
assert(verifyVmRealInstallSmokePackageScript.includes("vm-real-install-smoke.template.json"), "VM smoke package verifier should check the evidence template");
assert(verifyVmRealInstallSmokePackageScript.includes("gates.authorizationTicketIssued"), "VM smoke package verifier should ensure the checklist covers gate evidence");
assert(verifyVmRealInstallSmokePackageScript.includes("flow.loginUnlockedAfterCompletion"), "VM smoke package verifier should ensure the checklist covers login unlock evidence");
assert(verifyVmRealInstallSmokePackageScript.includes("evidence.verified === false"), "VM smoke package verifier should reject pre-verified templates");
assert(verifyVmRealInstallSmokePackageScript.includes("packageHash === sourceHash"), "VM smoke package verifier should compare package files to current release files");
assert(verifyVmRealInstallSmokePackageScript.includes("collect-vm-real-install-smoke-evidence.js"), "VM smoke package verifier should require evidence collection instructions");
assert(verifyVmRealInstallSmokePackageScript.includes("Do not run this smoke on the developer host."), "VM smoke package verifier should require the host safety warning");
assert(packVmRealInstallSmokePackageScript.includes("prepare-vm-real-install-smoke-package.js"), "VM smoke zip packer should regenerate the package before zipping");
assert(packVmRealInstallSmokePackageScript.includes("verify-vm-real-install-smoke-package.js"), "VM smoke zip packer should verify the package before zipping");
assert(packVmRealInstallSmokePackageScript.includes("Compress-Archive"), "VM smoke zip packer should use PowerShell Compress-Archive");
assert(packVmRealInstallSmokePackageScript.includes("Compress-Archive -Path"), "VM smoke zip packer should expand package contents when zipping");
assert(packVmRealInstallSmokePackageScript.includes("vm-real-install-smoke-package.zip"), "VM smoke zip packer should write the default zip under runtime");
assert(packVmRealInstallSmokePackageScript.includes("zipLockPath"), "VM smoke zip packer should serialize concurrent writes with a lock");
assert(packVmRealInstallSmokePackageScript.includes("acquireZipLock"), "VM smoke zip packer should acquire a lock before writing the zip");
assert(packVmRealInstallSmokePackageScript.includes("releaseZipLock"), "VM smoke zip packer should release the zip lock after writing");
assert(packVmRealInstallSmokePackageScript.includes("zipTempPath"), "VM smoke zip packer should write to a temporary zip first");
assert(packVmRealInstallSmokePackageScript.includes("replaceFileWithRetry"), "VM smoke zip packer should retry atomic replacement when the final zip is briefly busy");
assert(packVmRealInstallSmokePackageScript.includes("zipSha256Path"), "VM smoke zip packer should write a zip SHA-256 sidecar");
assert(packVmRealInstallSmokePackageScript.includes("createHash"), "VM smoke zip packer should hash the generated zip");
assert(packVmRealInstallSmokePackageScript.includes("VERIFY-AND-EXTRACT-VM-SMOKE.ps1"), "VM smoke zip packer should write the VM helper script");
assert(packVmRealInstallSmokePackageScript.includes("PACKAGE-ZIP-SHA256.txt"), "VM smoke helper should write the verified package zip hash proof after extraction");
assert(packVmRealInstallSmokePackageScript.includes("Get-FileHash"), "VM smoke helper should verify the copied zip hash");
assert(packVmRealInstallSmokePackageScript.includes("SHA256SUMS.txt"), "VM smoke helper should verify extracted package file hashes");
assert(packVmRealInstallSmokePackageScript.includes("Package file SHA256 mismatch"), "VM smoke helper should reject extracted package hash mismatches");
assert(packVmRealInstallSmokePackageScript.includes("Unsafe SHA256SUMS path"), "VM smoke helper should reject unsafe SHA256SUMS paths");
assert(packVmRealInstallSmokePackageScript.includes("Run this in the clean VM only"), "VM smoke helper should tell operators to run the app manually in the VM");
assert(packVmRealInstallSmokePackageScript.includes("function psSingleQuoted"), "VM smoke zip packer should quote PowerShell paths safely");
assert(verifyVmRealInstallSmokePackageZipScript.includes("Expand-Archive"), "VM smoke zip verifier should extract the zip");
assert(verifyVmRealInstallSmokePackageZipScript.includes("vm-real-install-smoke-package-unzip-check"), "VM smoke zip verifier should extract to an isolated runtime check directory");
assert(verifyVmRealInstallSmokePackageZipScript.includes("verify-vm-real-install-smoke-package.js"), "VM smoke zip verifier should reuse the package verifier on extracted contents");
assert(verifyVmRealInstallSmokePackageZipScript.includes("zipSha256Path"), "VM smoke zip verifier should require the zip SHA-256 sidecar");
assert(verifyVmRealInstallSmokePackageZipScript.includes("zip sha256 mismatch"), "VM smoke zip verifier should reject hash mismatches");
assert(verifyVmRealInstallSmokePackageZipScript.includes("PACKAGE-ZIP-SHA256.txt"), "VM smoke zip verifier should require package zip hash proof support");
assert(verifyVmRealInstallSmokePackageZipScript.includes("VERIFY-AND-EXTRACT-VM-SMOKE.ps1"), "VM smoke zip verifier should require the VM helper script");
assert(verifyVmRealInstallSmokePackageZipScript.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "VM smoke zip verifier should require the evidence helper in the package");
assert(verifyVmRealInstallSmokePackageZipScript.includes("TEST-VM-SMOKE-EVIDENCE.ps1"), "VM smoke zip verifier should require the evidence self-check in the package");
assert(verifyVmRealInstallSmokePackageZipScript.includes("!helper.includes(\"Start-Process\")"), "VM smoke zip verifier should ensure helper does not launch the app");
assert(verifyVmRealInstallSmokePackageZipScript.includes("function psSingleQuoted"), "VM smoke zip verifier should quote PowerShell paths safely");
assert(writeVmRealInstallSmokeHandoffReportScript.includes("pack-vm-real-install-smoke-package.js"), "VM smoke handoff report should regenerate the package");
assert(writeVmRealInstallSmokeHandoffReportScript.includes("verify-vm-real-install-smoke-package-zip.js"), "VM smoke handoff report should verify the zip");
assert(writeVmRealInstallSmokeHandoffReportScript.includes("verify-p0-status-report.js"), "VM smoke handoff report should verify P0 status");
assert(writeVmRealInstallSmokeHandoffReportScript.includes("vm-real-install-smoke-handoff.md"), "VM smoke handoff report should write a Markdown handoff");
assert(writeVmRealInstallSmokeHandoffReportScript.includes("copyToVm"), "VM smoke handoff report should list files to copy into the VM");
assert(writeVmRealInstallSmokeHandoffReportScript.includes("P0 remains blocked until valid VM evidence is accepted"), "VM smoke handoff report should preserve final blocker warning");
assert(writeVmRealInstallSmokeHandoffReportScript.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "VM smoke handoff report should tell operators to generate evidence with the VM helper");
assert(writeVmRealInstallSmokeHandoffReportScript.includes("verify-vm-real-install-smoke-handoff-report.js"), "VM smoke handoff writer should verify the handoff after writing");
assert(verifyVmRealInstallSmokeHandoffReportScript.includes("handoff zip sha256 is stale"), "VM smoke handoff verifier should reject stale zip hash");
assert(verifyVmRealInstallSmokeHandoffReportScript.includes("handoff P0 status mismatch"), "VM smoke handoff verifier should compare P0 status");
assert(verifyVmRealInstallSmokeHandoffReportScript.includes("handoff release file list mismatch"), "VM smoke handoff verifier should compare release file list");
assert(verifyVmRealInstallSmokeHandoffReportScript.includes("P0 remains blocked until valid VM evidence is accepted."), "VM smoke handoff verifier should require final blocker warning");
assert(verifyVmRealInstallSmokeHandoffReportScript.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "VM smoke handoff verifier should require the VM evidence helper step");
assert(stageVmRealInstallSmokeTransferScript.includes("vm-real-install-smoke-transfer"), "VM smoke transfer script should stage a dedicated transfer folder");
assert(stageVmRealInstallSmokeTransferScript.includes("write-vm-real-install-smoke-handoff-report.js"), "VM smoke transfer script should regenerate the package and handoff first");
assert(stageVmRealInstallSmokeTransferScript.includes("README-TRANSFER.md"), "VM smoke transfer script should write transfer instructions");
assert(stageVmRealInstallSmokeTransferScript.includes("NEXT-ACTION.txt"), "VM smoke transfer script should write a short next-action file");
assert(stageVmRealInstallSmokeTransferScript.includes("START-HERE-VM-SMOKE.ps1"), "VM smoke transfer script should write a fast-start VM helper");
assert(stageVmRealInstallSmokeTransferScript.includes("START-HERE-VM-SMOKE.cmd"), "VM smoke transfer script should write a double-click VM helper");
assert(stageVmRealInstallSmokeTransferScript.includes("FINISH-HERE-VM-SMOKE.ps1"), "VM smoke transfer script should write a finish VM helper");
assert(stageVmRealInstallSmokeTransferScript.includes("FINISH-HERE-VM-SMOKE.cmd"), "VM smoke transfer script should write a double-click finish VM helper");
assert(stageVmRealInstallSmokeTransferScript.includes("FINISH-HERE-VM-SMOKE-GUIDED.ps1"), "VM smoke transfer script should write a guided finish PowerShell helper");
assert(stageVmRealInstallSmokeTransferScript.includes("FINISH-HERE-VM-SMOKE-GUIDED.cmd"), "VM smoke transfer script should write a guided finish cmd helper");
assert(stageVmRealInstallSmokeTransferScript.includes("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1"), "VM smoke transfer script should write an evidence artifact finder PowerShell helper");
assert(stageVmRealInstallSmokeTransferScript.includes("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd"), "VM smoke transfer script should write an evidence artifact finder cmd helper");
assert(stageVmRealInstallSmokeTransferScript.includes("FOUND-VM-SMOKE-EVIDENCE-ARTIFACTS.json"), "VM smoke transfer script should save artifact finder output");
assert(stageVmRealInstallSmokeTransferScript.includes("Read-ArtifactFindings"), "VM smoke guided finish helper should read artifact finder output");
assert(stageVmRealInstallSmokeTransferScript.includes("Ensure-ArtifactFindings"), "VM smoke guided finish helper should auto-run the artifact finder when needed");
assert(stageVmRealInstallSmokeTransferScript.includes("& $ArtifactFinder"), "VM smoke guided finish helper should invoke the read-only artifact finder");
assert(stageVmRealInstallSmokeTransferScript.includes("First-FindingPath"), "VM smoke guided finish helper should select artifact defaults");
assert(stageVmRealInstallSmokeTransferScript.includes("Read-RunIdFromInstallSnapshot"), "VM smoke guided finish helper should read runId from install snapshot defaults");
assert(stageVmRealInstallSmokeTransferScript.includes("$RunIdDefault"), "VM smoke guided finish helper should default the runId prompt from the install snapshot");
assert(stageVmRealInstallSmokeTransferScript.includes("$DiagnosticsDefault"), "VM smoke guided finish helper should default diagnostics path from finder output");
assert(stageVmRealInstallSmokeTransferScript.includes("$InstallRunDefault"), "VM smoke guided finish helper should default install snapshot path from finder output");
assert(stageVmRealInstallSmokeTransferScript.includes("$CommandLogDefault"), "VM smoke guided finish helper should default command log root from finder output");
assert(stageVmRealInstallSmokeTransferScript.includes("%APPDATA%\\\\AI工具箱") || stageVmRealInstallSmokeTransferScript.includes("$env:APPDATA"), "VM smoke transfer script should scan the Windows runtime app data folder");
assert(stageVmRealInstallSmokeTransferScript.includes("install-runs") && stageVmRealInstallSmokeTransferScript.includes("command-logs"), "VM smoke transfer script should help locate install snapshots and command logs");
assert(stageVmRealInstallSmokeTransferScript.includes("Type YES to confirm"), "VM smoke transfer script should require explicit guided confirmations");
assert(stageVmRealInstallSmokeTransferScript.includes("Do not run the real smoke on the developer host."), "VM smoke transfer script should preserve host safety warning");
assert(stageVmRealInstallSmokeTransferScript.includes("-LaunchApp") && stageVmRealInstallSmokeTransferScript.includes("-ConfirmCleanVm"), "VM smoke fast-start helper should require explicit clean-VM launch confirmation");
assert(stageVmRealInstallSmokeTransferScript.includes("PACKAGE-ZIP-SHA256.txt"), "VM smoke transfer script should document package zip hash proof");
assert(stageVmRealInstallSmokeTransferScript.includes("collect-vm-real-install-smoke-evidence.js"), "VM smoke transfer script should document evidence collection after VM return");
assert(verifyVmRealInstallSmokeTransferScript.includes("transfer file is stale"), "VM smoke transfer verifier should reject stale copied files");
assert(verifyVmRealInstallSmokeTransferScript.includes("transfer zip hash mismatch"), "VM smoke transfer verifier should reject copied zip hash mismatch");
assert(verifyVmRealInstallSmokeTransferScript.includes("START-HERE-VM-SMOKE.ps1"), "VM smoke transfer verifier should require the fast-start helper");
assert(verifyVmRealInstallSmokeTransferScript.includes("NEXT-ACTION.txt"), "VM smoke transfer verifier should require the short next-action file");
assert(verifyVmRealInstallSmokeTransferScript.includes("START-HERE-VM-SMOKE.cmd"), "VM smoke transfer verifier should require the double-click helper");
assert(verifyVmRealInstallSmokeTransferScript.includes("FINISH-HERE-VM-SMOKE.ps1"), "VM smoke transfer verifier should require the finish helper");
assert(verifyVmRealInstallSmokeTransferScript.includes("FINISH-HERE-VM-SMOKE.cmd"), "VM smoke transfer verifier should require the double-click finish helper");
assert(verifyVmRealInstallSmokeTransferScript.includes("FINISH-HERE-VM-SMOKE-GUIDED.ps1"), "VM smoke transfer verifier should require the guided finish PowerShell helper");
assert(verifyVmRealInstallSmokeTransferScript.includes("FINISH-HERE-VM-SMOKE-GUIDED.cmd"), "VM smoke transfer verifier should require the guided finish cmd helper");
assert(verifyVmRealInstallSmokeTransferScript.includes("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1"), "VM smoke transfer verifier should require the evidence finder PowerShell helper");
assert(verifyVmRealInstallSmokeTransferScript.includes("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd"), "VM smoke transfer verifier should require the evidence finder cmd helper");
assert(verifyVmRealInstallSmokeTransferScript.includes("guided FINISH helper should read artifact finder defaults"), "VM smoke transfer verifier should enforce guided finish defaults from finder output");
assert(verifyVmRealInstallSmokeTransferScript.includes("guided FINISH helper should auto-run the artifact finder when needed"), "VM smoke transfer verifier should enforce automatic finder execution from guided finish");
assert(verifyVmRealInstallSmokeTransferScript.includes("guided FINISH helper should read runId from the install snapshot"), "VM smoke transfer verifier should enforce guided runId defaults from install snapshot");
assert(verifyVmRealInstallSmokeTransferScript.includes("artifact finder must not launch the app"), "VM smoke transfer verifier should ensure the evidence finder does not launch the app");
assert(verifyVmRealInstallSmokeTransferScript.includes("artifact finder must not download anything"), "VM smoke transfer verifier should ensure the evidence finder does not download");
assert(verifyVmRealInstallSmokeTransferScript.includes("if \\\"%~1\\\"==\\\"\\\""), "VM smoke transfer verifier should require finish cmd fail-closed usage mode");
assert(verifyVmRealInstallSmokeTransferScript.includes("Type YES to confirm"), "VM smoke transfer verifier should require guided confirmation prompts");
assert(verifyVmRealInstallSmokeTransferScript.includes("collect-vm-real-install-smoke-evidence.js"), "VM smoke transfer verifier should require evidence collection instructions");
assert(collectVmRealInstallSmokeEvidenceScript.includes("vm-real-install-smoke-transfer"), "VM smoke evidence collector should default to the returned transfer folder");
assert(collectVmRealInstallSmokeEvidenceScript.includes("function evidenceCandidatesFromDirectory"), "VM smoke evidence collector should accept a returned transfer folder argument");
assert(collectVmRealInstallSmokeEvidenceScript.includes("fs.statSync(resolved).isDirectory()"), "VM smoke evidence collector should detect directory arguments");
assert(collectVmRealInstallSmokeEvidenceScript.includes("defaultTransferRootEvidencePath"), "VM smoke evidence collector should prefer the transfer-root evidence copied by FINISH-HERE");
assert(collectVmRealInstallSmokeEvidenceScript.includes("accept-vm-real-install-smoke-evidence.js"), "VM smoke evidence collector should reuse the strict accept script");
assert(collectVmRealInstallSmokeEvidenceScript.includes("package.zipSha256"), "VM smoke evidence collector should require package zip binding");
assert(collectVmRealInstallSmokeEvidenceScript.includes("operatorConfirmedAllEvidenceChecked"), "VM smoke evidence collector should require operator confirmation");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("readline/promises"), "VM smoke guided evidence collector should prompt for returned evidence path");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("collect-vm-real-install-smoke-evidence.js"), "VM smoke guided evidence collector should delegate to the strict collector");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("defaultTransferDir"), "VM smoke guided evidence collector should default to the transfer folder");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("cleanInputPath"), "VM smoke guided evidence collector should normalize pasted paths");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("commonSearchRoots"), "VM smoke guided evidence collector should scan common returned-evidence locations");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("pushOneLevelReturnCandidates"), "VM smoke guided evidence collector should scan one level below common returned-evidence locations");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("discoveredEvidenceSources"), "VM smoke guided evidence collector should discover returned evidence before prompting");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("defaultSource = discovered[0]?.source || defaultTransferDir"), "VM smoke guided evidence collector should default to the first discovered returned evidence");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("function resolveSourceAnswer"), "VM smoke guided evidence collector should support Enter, number, or path answers");
assert(collectVmRealInstallSmokeEvidenceGuidedScript.includes("discovered[index - 1]"), "VM smoke guided evidence collector should allow candidate-number selection");
assert(collectVmSmokeEvidenceGuidedCmd.includes("collect-vm-real-install-smoke-evidence-guided.js"), "guided VM smoke evidence collector cmd should call the guided Node collector");
assert(collectVmSmokeEvidenceGuidedCmd.includes("pause"), "guided VM smoke evidence collector cmd should keep the console open");
assert(openVmSmokeReturnInboxCmd.includes("vm-real-install-smoke-return-inbox"), "VM smoke return inbox opener should use the fixed return inbox");
assert(openVmSmokeReturnInboxCmd.includes("COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd"), "VM smoke return inbox opener should print the guided collection next step");
assert(openVmSmokeReturnInboxCmd.includes("start"), "VM smoke return inbox opener should open Explorer");
assert(openVmSmokeReturnInboxCmd.includes("pause"), "VM smoke return inbox opener should keep the console open");
assert(!openVmSmokeReturnInboxCmd.includes("AI-Toolbox.exe"), "VM smoke return inbox opener must not launch the desktop app");
assert(runLocalRealInstallSmokeCmd.includes("run-local-real-install-smoke.js --execute"), "local real smoke helper should call the controlled smoke script");
assert(runLocalRealInstallSmokeCmd.includes("Press Ctrl+C to cancel"), "local real smoke helper should expose a cancellation point");
assert(runLocalRealInstallSmokeCmd.includes("runtime\\local-real-install-smoke-*"), "local real smoke helper should point to runtime diagnostics");
assert(runLocalRealInstallSmokeCmd.includes("Possible mutations include"), "local real smoke helper should warn about mutation scope");
assert(!runLocalRealInstallSmokeCmd.includes("npm install -g"), "local real smoke helper must not run manual npm install commands");
assert(!runLocalRealInstallSmokeCmd.includes("setx"), "local real smoke helper must not modify PATH directly");
assert(!runLocalRealInstallSmokeCmd.includes("reg add"), "local real smoke helper must not modify registry directly");
assert(verifyLocalRealInstallSmokeHelperScript.includes("RUN-LOCAL-REAL-INSTALL-SMOKE.cmd"), "local real smoke helper verifier should inspect the helper");
assert(verifyLocalRealInstallSmokeHelperScript.includes("run-local-real-install-smoke.js --execute"), "local real smoke helper verifier should require controlled script execution");
assert(verifyLocalRealInstallSmokeHelperScript.includes("helper must not run manual npm install commands"), "local real smoke helper verifier should forbid manual npm mutation");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorScript.includes("guided collector should delegate to the strict collector"), "VM smoke guided collector verifier should enforce strict collector delegation");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorScript.includes("guided collector must not launch the desktop app"), "VM smoke guided collector verifier should preserve non-launch safety");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorScript.includes("guided collector should define a fixed project-side return inbox"), "VM smoke guided collector verifier should require the fixed return inbox");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorScript.includes("guided collector fixture verifier should test candidate-number selection"), "VM smoke guided collector verifier should require fixture coverage");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorFixturesScript.includes("resolveSourceAnswer"), "VM smoke guided collector fixture verifier should test source answer resolution");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorFixturesScript.includes("return inbox should accept returned transfer folders"), "VM smoke guided collector fixture verifier should test return inbox transfer folders");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorFixturesScript.includes("common search roots should include the fixed return inbox"), "VM smoke guided collector fixture verifier should test return inbox discovery");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorFixturesScript.includes("candidate number 2 should select the second discovered source"), "VM smoke guided collector fixture verifier should test candidate-number selection");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorFixturesScript.includes("one-level scan should include nested returned transfer folders"), "VM smoke guided collector fixture verifier should test one-level transfer discovery");
assert(verifyVmRealInstallSmokeEvidenceGuidedCollectorFixturesScript.includes("out-of-range candidate numbers should fail clearly"), "VM smoke guided collector fixture verifier should test out-of-range candidate rejection");
assert(verifyVmRealInstallSmokeEvidenceCollectionScript.includes("collect-vm-real-install-smoke-evidence.js"), "VM smoke evidence collection verifier should check the collector script");
assert(verifyVmRealInstallSmokeEvidenceCollectionScript.includes("returned transfer folder"), "VM smoke evidence collection verifier should require directory collection messaging");
assert(verifyVmRealInstallSmokeEvidenceCollectionScript.includes("collector must not launch the desktop app"), "VM smoke evidence collection verifier should preserve non-launch safety");
assert(verifyVmRealInstallSmokeEvidenceCollectionFixturesScript.includes("collect-vm-real-install-smoke-evidence.js"), "VM smoke evidence collection fixture verifier should run the collector");
assert(verifyVmRealInstallSmokeEvidenceCollectionFixturesScript.includes("returnedTransferDir"), "VM smoke evidence collection fixture verifier should cover returned transfer folders");
assert(verifyVmRealInstallSmokeEvidenceCollectionFixturesScript.includes("p0-complete"), "VM smoke evidence collection fixture verifier should prove collect can complete P0 in preview");
assert(verifyVmRealInstallSmokeEvidenceCollectionFixturesScript.includes("expectFailure"), "VM smoke evidence collection fixture verifier should cover missing evidence rejection");
assert(verifyVmRealInstallSmokeEvidenceCollectionFixturesScript.includes("removeDefaultEvidenceIfFixture"), "VM smoke evidence collection fixture verifier should clean up fixture evidence");
assert(acceptVmRealInstallSmokeEvidenceScript.includes("accept-vm-real-install-smoke-evidence.js <path-to-filled-vm-real-install-smoke.json>"), "VM smoke evidence accept script should document usage");
assert(acceptVmRealInstallSmokeEvidenceScript.includes("sourceEvidence.verified === true"), "VM smoke evidence accept script should require verified VM evidence");
assert(acceptVmRealInstallSmokeEvidenceScript.includes("replace(/^\\uFEFF/, \"\")"), "VM smoke evidence accept script should tolerate UTF-8 BOM");
assert(acceptVmRealInstallSmokeEvidenceScript.includes("AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH"), "VM smoke evidence accept script should preview-validate an external evidence file");
assert(acceptVmRealInstallSmokeEvidenceScript.includes("source evidence did not complete P0 in preview validation"), "VM smoke evidence accept script should require preview P0 completion before copying");
assert(acceptVmRealInstallSmokeEvidenceScript.includes("verify-vm-real-install-smoke-evidence.js"), "VM smoke evidence accept script should run final VM evidence verification");
assert(!acceptVmRealInstallSmokeEvidenceScript.includes('runNodeScript("verify-p0-status-report.js")'), "VM smoke evidence accept script should not run the no-evidence P0 blocker verifier after accepting valid evidence");
assert(verifyP0StatusReportScript.includes("write-p0-status-report.js"), "P0 status verifier should run the writer");
assert(verifyP0StatusReportScript.includes("blocked-by-vm-real-install-smoke"), "P0 status verifier should prove the final VM smoke blocker");
assert(verifyP0StatusReportScript.includes("completeCount === 9"), "P0 status verifier should prove code-level P0 requirements are complete");
assert(verifyP0StatusReportScript.includes("vm-smoke-evidence-file-missing"), "P0 status verifier should prove missing VM evidence is explicit");
assert(verifyVmRealInstallSmokeEvidenceScript.includes("AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH"), "VM smoke evidence verifier should support explicit evidence path");
assert(verifyVmRealInstallSmokeEvidenceScript.includes("p0-complete"), "VM smoke evidence verifier should prove valid evidence completes P0");
assert(verifyVmRealInstallSmokeEvidenceFixturesScript.includes("valid fixture evidence should complete P0 in preview"), "VM smoke evidence fixture verifier should prove valid fixture evidence completes P0 in preview");
assert(verifyVmRealInstallSmokeEvidenceFixturesScript.includes("operator-confirmation-required"), "VM smoke evidence fixture verifier should reject missing operator confirmation");
assert(verifyVmRealInstallSmokeEvidenceFixturesScript.includes("package-zip-sha256-mismatch"), "VM smoke evidence fixture verifier should reject stale package zip evidence");
assert(verifyVmRealInstallSmokeEvidenceFixturesScript.includes("verify-p0-status-report.js"), "VM smoke evidence fixture verifier should restore the default P0 status report after fixture checks");
assert(verifyVmRealInstallSmokeReadyScript.includes("Order matters"), "VM smoke ready verifier should document sequential ordering");
assert(verifyVmRealInstallSmokeReadyScript.includes("verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js"), "VM smoke ready verifier should run guided collector fixtures");
assert(verifyVmRealInstallSmokeReadyScript.includes("verify-vm-real-install-smoke-evidence-collection-fixtures.js"), "VM smoke ready verifier should run collection fixtures first");
assert(verifyVmRealInstallSmokeReadyScript.includes("stage-vm-real-install-smoke-transfer.js"), "VM smoke ready verifier should regenerate final transfer after fixture checks");
assert(verifyVmRealInstallSmokeReadyScript.includes("blocked-by-vm-real-install-smoke"), "VM smoke ready verifier should leave P0 blocked until real VM evidence");
assert(nextP0VmSmokeActionScript.includes("verify-vm-real-install-smoke-ready.js"), "P0 next-action script should verify readiness before printing VM steps");
assert(nextP0VmSmokeActionScript.includes("runtime") && nextP0VmSmokeActionScript.includes("vm-real-install-smoke-transfer"), "P0 next-action script should point to the transfer folder");
assert(nextP0VmSmokeActionScript.includes("START-HERE-VM-SMOKE.cmd"), "P0 next-action script should name the VM start helper");
assert(nextP0VmSmokeActionScript.includes("FINISH-HERE-VM-SMOKE.ps1"), "P0 next-action script should name the VM finish helper");
assert(nextP0VmSmokeActionScript.includes("FINISH-HERE-VM-SMOKE-GUIDED.cmd"), "P0 next-action script should prefer the guided VM finish helper");
assert(nextP0VmSmokeActionScript.includes("FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd"), "P0 next-action script should name the VM evidence artifact finder");
assert(nextP0VmSmokeActionScript.includes("auto-runs the read-only artifact finder"), "P0 next-action script should explain guided finish auto-runs the finder");
assert(nextP0VmSmokeActionScript.includes("collect-vm-real-install-smoke-evidence.js"), "P0 next-action script should print the returned-evidence collection command");
assert(nextP0VmSmokeActionScript.includes("collect-vm-real-install-smoke-evidence-guided.js"), "P0 next-action script should print the guided returned-evidence collection command");
assert(nextP0VmSmokeActionScript.includes("scans common returned-evidence locations"), "P0 next-action script should explain guided collection auto-discovers returned evidence");
assert(nextP0VmSmokeActionScript.includes("OPEN-VM-SMOKE-RETURN-INBOX.cmd"), "P0 next-action script should name the return inbox opener");
assert(nextP0VmSmokeActionScript.includes("vm-real-install-smoke-return-inbox"), "P0 next-action script should point to the fixed return inbox");
assert(nextP0VmSmokeActionScript.includes("candidate number"), "P0 next-action script should explain guided collection candidate-number selection");
assert(nextP0VmSmokeActionScript.includes("P0 will remain 9/10"), "P0 next-action script should preserve the real VM evidence blocker");
assert(startP0VmSmokeHandoffCmd.includes("next-p0-vm-smoke-action.js"), "VM smoke handoff starter cmd should call the next-action script");
assert(startP0VmSmokeHandoffCmd.includes("does not launch AI-Toolbox.exe"), "VM smoke handoff starter cmd should preserve non-launch safety");
assert(startP0VmSmokeHandoffCmd.includes("does not run installation"), "VM smoke handoff starter cmd should preserve non-install safety");
assert(startP0VmSmokeHandoffCmd.includes("pause"), "VM smoke handoff starter cmd should keep the console open");
assert(copyVmRealInstallSmokeTransferScript.includes("verify-vm-real-install-smoke-ready.js"), "VM smoke transfer copier should refresh readiness before copying");
assert(copyVmRealInstallSmokeTransferScript.includes("verify-vm-real-install-smoke-transfer.js"), "VM smoke transfer copier should verify the copied folder");
assert(copyVmRealInstallSmokeTransferScript.includes("destination must be outside the project folder"), "VM smoke transfer copier should reject in-project destinations");
assert(copyVmRealInstallSmokeTransferScript.includes("assertNoReturnedEvidenceWouldBeOverwritten"), "VM smoke transfer copier should guard returned evidence from overwrite");
assert(copyVmRealInstallSmokeTransferScript.includes("COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd"), "VM smoke transfer copier should tell operators to collect evidence before overwrite");
assert(copyP0VmSmokeTransferCmd.includes("copy-vm-real-install-smoke-transfer.js"), "VM smoke transfer copier cmd should call the Node copier");
assert(copyP0VmSmokeTransferCmd.includes("does not launch AI-Toolbox.exe"), "VM smoke transfer copier cmd should preserve non-launch safety");
assert(copyP0VmSmokeTransferCmd.includes("does not run installation"), "VM smoke transfer copier cmd should preserve non-install safety");
assert(verifyVmRealInstallSmokeTransferCopierScript.includes("PASS VM real install smoke transfer copier verified"), "VM smoke transfer copier verifier should prove the copier flow");
assert(verifyVmRealInstallSmokeTransferCopierScript.includes("copier should reject overwriting returned VM evidence"), "VM smoke transfer copier verifier should prove evidence overwrite protection");
assert(verifyTotalControlProgressContractScript.includes("禁止把“只看代码、写状态、原地等用户、原地等 Git、原地等 VM”当作默认工作方式"), "total-control progress contract verifier should reject status-loop work");
assert(verifyTotalControlProgressContractScript.includes("用户临时要求“只看代码”“不要改某个参考目录”时，只在该次临时任务内生效"), "total-control progress contract verifier should reject persistent look-only work");
assert(verifyTotalControlProgressContractScript.includes("明确本轮对话派发数量：0 个、1 个、2 到 4 个"), "total-control progress contract verifier should require explicit helper conversation count");
assert(verifyTotalControlProgressContractScript.includes("不能只说“需要 VM”"), "total-control progress contract verifier should enforce VM handoff progress");
assert(verifyTotalControlProgressContractScript.includes("Do not create parent-directory helper conversations"), "total-control progress contract verifier should enforce saved-project scoping");
assert(vmRealInstallSmokeDoc.includes("Do not run this smoke on the developer host."), "VM smoke doc should preserve developer-host safety rule");
assert(vmRealInstallSmokeDoc.includes("runtime/p0-status/vm-real-install-smoke.json"), "VM smoke doc should name the evidence file");
assert(vmRealInstallSmokeDoc.includes("runtime/p0-status/vm-real-install-smoke.template.json"), "VM smoke doc should name the generated template file");
assert(vmRealInstallSmokeDoc.includes("node scripts/write-vm-real-install-smoke-template.js"), "VM smoke doc should tell operators to generate the SHA-prefilled evidence template");
assert(vmRealInstallSmokeDoc.includes("node scripts/prepare-vm-real-install-smoke-package.js"), "VM smoke doc should tell operators to prepare the VM smoke package");
assert(vmRealInstallSmokeDoc.includes("node scripts/verify-vm-real-install-smoke-package.js"), "VM smoke doc should tell operators to verify the VM smoke package");
assert(vmRealInstallSmokeDoc.includes("node scripts/pack-vm-real-install-smoke-package.js"), "VM smoke doc should tell operators to pack the VM smoke zip");
assert(vmRealInstallSmokeDoc.includes("node scripts/verify-vm-real-install-smoke-package-zip.js"), "VM smoke doc should tell operators to verify the VM smoke zip");
assert(vmRealInstallSmokeDoc.includes("node scripts/write-vm-real-install-smoke-handoff-report.js"), "VM smoke doc should tell operators to write the VM handoff report");
assert(vmRealInstallSmokeDoc.includes("node scripts/verify-vm-real-install-smoke-handoff-report.js"), "VM smoke doc should tell operators to verify the VM handoff report");
assert(vmRealInstallSmokeDoc.includes("node scripts/verify-vm-real-install-smoke-ready.js"), "VM smoke doc should tell operators to run the ready verifier");
assert(vmRealInstallSmokeDoc.includes("START-P0-VM-SMOKE-HANDOFF.cmd"), "VM smoke doc should document the project-root handoff starter");
assert(vmRealInstallSmokeDoc.includes("COPY-P0-VM-SMOKE-TRANSFER.cmd"), "VM smoke doc should document the project-root transfer copier");
assert(vmRealInstallSmokeDoc.includes("OPEN-VM-SMOKE-RETURN-INBOX.cmd"), "VM smoke doc should document the project-side return inbox opener");
assert(vmRealInstallSmokeDoc.includes("runtime/vm-real-install-smoke-return-inbox"), "VM smoke doc should document the project-side return inbox");
assert(vmRealInstallSmokeDoc.includes("runtime/vm-real-install-smoke-handoff.md"), "VM smoke doc should name the VM handoff report");
assert(vmRealInstallSmokeDoc.includes("node scripts/collect-vm-real-install-smoke-evidence.js"), "VM smoke doc should tell operators how to collect returned transfer evidence");
assert(vmRealInstallSmokeDoc.includes("node scripts\\collect-vm-real-install-smoke-evidence-guided.js") || vmRealInstallSmokeDoc.includes("node scripts/collect-vm-real-install-smoke-evidence-guided.js"), "VM smoke doc should tell operators how to use guided evidence collection");
assert(vmRealInstallSmokeDoc.includes("runtime/vm-real-install-smoke-package"), "VM smoke doc should name the prepared package directory");
assert(vmRealInstallSmokeDoc.includes("runtime/vm-real-install-smoke-package.zip"), "VM smoke doc should name the prepared package zip");
assert(vmRealInstallSmokeDoc.includes("runtime/vm-real-install-smoke-package.zip.sha256"), "VM smoke doc should name the prepared package zip hash");
assert(vmRealInstallSmokeDoc.includes("VERIFY-AND-EXTRACT-VM-SMOKE.ps1"), "VM smoke doc should name the VM helper script");
assert(vmRealInstallSmokeDoc.includes("WRITE-VM-SMOKE-EVIDENCE.ps1"), "VM smoke doc should name the VM evidence helper script");
assert(vmRealInstallSmokeDoc.includes("PACKAGE-ZIP-SHA256.txt"), "VM smoke doc should document the package zip hash proof file");
assert(vmRealInstallSmokeDoc.includes("package.zipSha256"), "VM smoke doc should document the package zip evidence field");
assert(vmRealInstallSmokeDoc.includes("2026.06-p0-vm-real-install-smoke.v1"), "VM smoke doc should include the evidence schema");
assert(sidecarReadme.includes("sidecars/env-sidecar.exe"), "sidecar README should document release sidecar path");
assert(sidecarReadme.includes("AI_TOOLBOX_SIDECAR_TOKEN"), "sidecar README should document token env");
assert(sidecarReadme.includes("AI_TOOLBOX_RUNTIME_DIR"), "sidecar README should document runtime env");
assert(sidecarReadme.includes("AI_TOOLBOX_APP_ROOT"), "sidecar README should document app root env");
assert(sidecarReadme.includes("AI_TOOLBOX_MANIFEST_PATH"), "sidecar README should document manifest path env");
assert(
  sidecarReadme.includes("ok: true") && sidecarReadme.includes("manifestReady: true"),
  "sidecar README should require manifest-ready health before release baseUrl exposure",
);
assert(readme.includes("node sidecar-src/dev-sidecar.js"), "README should point development at dev sidecar");
assert(readme.includes("/api/env/install/plan"), "README should document the guarded real install plan API");
assert(readme.includes("普通 API/本地验证仍为 `willExecute: false`"), "README should document non-destructive local real install verification");
assert(readme.includes("桌面一键授权"), "README should document desktop one-click authorization as the real execution entry");
assert(readme.includes("干净 Windows VM"), "README should document the clean Windows VM smoke as the remaining P0 gate");
for (const [label, doc] of [
  ["README", readme],
  ["README.txt", readmeTxt],
  ["desktop development plan", desktopPlan],
  ["desktop development plan txt", desktopPlanTxt],
  ["env checker module doc", envCheckerDoc],
]) {
  assert(doc.includes("provenance.referenceUrl"), `${label} should require source provenance referenceUrl before real install`);
  assert(doc.includes("provenance.verifiedAt"), `${label} should require source provenance verifiedAt before real install`);
  assert(doc.includes("provenance.verificationMethod"), `${label} should require source provenance verificationMethod before real install`);
}
assert(readme.includes("realInstall: true") && readme.includes("403"), "README should document explicit real install rejection");
assert(desktopPlan.includes("sidecars/env-sidecar.exe"), "desktop development plan should describe release sidecar");
assert(desktopPlan.includes("env/manifest.json"), "desktop development plan should describe manifest packaging");
assert(desktopPlan.includes("/api/env/install/plan"), "desktop development plan should document the guarded real install plan API");
assert(desktopPlan.includes("真实安装只能来自桌面环境页的一键授权 payload"), "desktop development plan should document the desktop one-click real install boundary");
assert(desktopPlan.includes("runtime/vm-real-install-smoke-transfer"), "desktop development plan should document the VM transfer folder as the next action");
assert(aiWorkflowPrompt.includes("第一核心不是登录、API 线路、余额"), "AI workflow prompt should demote login/API/balance from the core route");
assert(aiWorkflowPrompt.includes("环境检测 + 一键自动安装"), "AI workflow prompt should lock the environment detection and one-click install route");
assert(aiWorkflowPrompt.includes("realInstallEnabled"), "AI workflow prompt should mention the real install gate");
assert(aiWorkflowPrompt.includes("不要让多个智能体同时修改同一个文件"), "AI workflow prompt should define subagent collaboration boundaries");
assert(
  desktopPlan.includes("ok: true") && desktopPlan.includes("manifestReady: true"),
  "desktop development plan should require manifest-ready health before baseUrl exposure",
);

const missingReleaseFiles = releaseRequiredFiles.filter((file) => !exists(file));

console.log("PASS desktop release layout inputs verified");
if (missingReleaseFiles.length) {
  console.log(`INFO release artifact not built yet: ${missingReleaseFiles.join(", ")}`);
} else {
  const releaseManifestText = read("build/bin/env/manifest.json");
  assert(
    releaseManifestText === read("env/manifest.json"),
    "release manifest must stay byte-for-byte synchronized with env/manifest.json",
  );
  const releaseManifest = JSON.parse(releaseManifestText);
  const releaseSources = releaseManifest.items.flatMap((item) => Object.values(item.install || {}));
  assert(
    releaseSources.every((source) => (
      source.provenance &&
      Object.prototype.hasOwnProperty.call(source.provenance, "referenceUrl") &&
      Object.prototype.hasOwnProperty.call(source.provenance, "verifiedAt") &&
      Object.prototype.hasOwnProperty.call(source.provenance, "verificationMethod")
    )),
    "release manifest should include provenance placeholders for every install source",
  );
  assert(
    Buffer.compare(readBuffer("sidecars/env-sidecar.exe"), readBuffer("build/bin/sidecars/env-sidecar.exe")) === 0,
    "release sidecar must stay byte-for-byte synchronized with sidecars/env-sidecar.exe",
  );
  console.log("PASS release artifacts exist: build/bin/AI-Toolbox.exe, build/bin/env/manifest.json, build/bin/sidecars/env-sidecar.exe");
  console.log("PASS release manifest is synchronized with env/manifest.json");
  console.log("PASS release sidecar is synchronized with sidecars/env-sidecar.exe");
}
