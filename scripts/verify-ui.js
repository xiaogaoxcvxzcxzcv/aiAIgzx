const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const readBuffer = (file) => fs.readFileSync(path.join(root, file));

const files = {
  html: read("index.html"),
  distHtml: read("frontend/dist/index.html"),
  js: read("src/app/app.js"),
  distJs: read("frontend/dist/src/app/app.js"),
  css: read("src/styles/app.css"),
  distCss: read("frontend/dist/src/styles/app.css"),
  sidecar: read("sidecar-src/dev-sidecar.js"),
  manifest: read("env/manifest.json"),
};

const envIds = ["node", "npm", "git", "python", "claude", "codex", "webview2"];
const appFiles = [
  ["source html", files.html],
  ["desktop dist html", files.distHtml],
];
const jsFiles = [
  ["source js", files.js],
  ["desktop dist js", files.distJs],
];
const cssFiles = [
  ["source css", files.css],
  ["desktop dist css", files.distCss],
];

const checks = [];

function add(name, ok) {
  checks.push([name, Boolean(ok)]);
}

for (const [label, source, dist] of [
  ["HTML", "index.html", "frontend/dist/index.html"],
  ["app JS", "src/app/app.js", "frontend/dist/src/app/app.js"],
  ["app CSS", "src/styles/app.css", "frontend/dist/src/styles/app.css"],
]) {
  add(`${label}: source and desktop dist are byte-for-byte synchronized`, Buffer.compare(readBuffer(source), readBuffer(dist)) === 0);
}

for (const [label, html] of appFiles) {
  add(`${label}: first active view is env`, html.includes('<section class="view active" id="view-env"'));
  add(`${label}: environment headline is first-screen copy`, html.includes("先检测电脑环境，缺什么就一键安装"));
  add(`${label}: one-click install button exists`, html.includes('id="autoRepair"') && html.includes("一键安装"));
  add(`${label}: manual skip is only visible after env passes`, html.includes('id="skipToLogin" hidden') && html.includes("环境通过后登录"));
  add(`${label}: install progress panel exists`, ["installPanel", "installProgressBar", "installPercent", "installLog"].every((id) => html.includes(`id="${id}"`)));
  add(`${label}: install result list exists`, html.includes('id="installResultList"') && html.includes('class="install-result-list"'));
  add(`${label}: diagnostics and resume UI exists`, ["exportDiagnostics", "diagnosticsPath", "resumePanel", "resumeItems", "resumeInstall"].every((id) => html.includes(`id="${id}"`)));
  add(`${label}: login is modal not first screen`, html.includes('id="loginModal"') && html.includes("hidden") && !html.includes('<section class="view active" id="view-api"'));
  add(`${label}: env rows render from manifest container`, html.includes('id="checkPanel"') && html.includes('data-testid="env-check-panel"'));
  add(`${label}: env rows are not hard-coded`, !html.includes('data-check="node"') && !html.includes('data-check="webview2"'));
}

for (const [label, js] of jsFiles) {
  add(`${label}: has global environment gate`, js.includes("function ensureEnvironmentReady(") && js.includes('return view === "env" || state.checked;'));
  add(`${label}: setView blocks non-env pages`, js.includes("function setView(view)") && js.includes("请先完成环境检测和一键安装"));
  add(`${label}: main views require login after env passes`, js.includes("function canEnterView(view)") && js.includes('return view === "env" || (state.checked && state.loggedIn);') && js.includes("openLogin(view)") && js.includes('view = "env";'));
  add(`${label}: API setup is gated`, js.includes("function openApiSettings") && js.includes("环境通过后再设置 API 线路"));
  add(`${label}: login open and completion are gated`, js.includes("function openLogin") && js.includes("function finishLogin") && js.includes("环境通过后再登录"));
  add(`${label}: saved/demo login cannot bypass gate`, js.includes('$("#savedLogin").addEventListener') && js.includes("function demoLogin()") && js.includes("finishLogin(remembered)") && js.includes("ensureEnvironmentReady"));
  add(`${label}: stored session is refused before env passes`, js.includes("function restoreSession()") && js.includes("state.loggedIn = false;") && js.includes("请先完成环境检测"));
  add(`${label}: env rows load from manifest`, js.includes("async function requestEnvManifest()") && js.includes('sidecarFetch("/api/env/manifest"') && js.includes("async function loadEnvironmentManifest()"));
  add(`${label}: manifest items render check rows`, js.includes("function renderEnvChecks") && js.includes("function createCheckRow") && js.includes("row.dataset.check = item.id") && js.includes("normalizeEnvItems"));
  add(`${label}: manifest fallback stays dev-only display list`, js.includes("desktopEnvFallback") && js.includes("renderEnvChecks(desktopEnvFallback)") && js.includes("state.envManifest = null"));
  add(`${label}: desktop manifest failure is explicit`, js.includes("envManifestLoadFailed") && js.includes("桌面环境服务未启动，无法读取环境清单") && js.includes('$("#globalStatus").textContent = "环境服务未启动"'));
  add(`${label}: manifest failure blocks manual check and install`, js.includes("function ensureEnvironmentManifestLoaded()") && js.includes("桌面环境服务未启动，无法检测或一键安装") && js.includes("if (!ensureEnvironmentManifestLoaded()) return;"));
  add(`${label}: env status copy is beginner friendly`, js.includes('passed: "已安装"') && js.includes('install: "未安装"') && js.includes('repair: "需修复"') && js.includes('failed: "安装失败"'));
  add(`${label}: env status avoids technical pass/install wording`, !js.includes('passed: "已通过"') && !js.includes('install: "需安装"') && !js.includes('skipped: "已跳过"'));
  add(`${label}: env check uses sidecar API`, js.includes('sidecarFetch("/api/env/check"'));
  add(`${label}: env check and install are guarded against reentry`, js.includes("envCheckRunning") && js.includes("envInstallRunning") && js.includes("if (state.envCheckRunning || state.envInstallRunning) return;") && js.includes("if (state.envInstallRunning || state.envCheckRunning) return;"));
  add(`${label}: first env screen auto-runs check`, js.includes("function scheduleInitialEnvironmentCheck()") && js.includes("envAutoCheckStarted") && js.includes("runCheck();") && js.includes("!state.envManifestLoadFailed"));
  add(`${label}: one-click install preflights before job API`, js.includes("async function requestEnvInstallPreflight") && js.includes('sidecarFetch("/api/env/install/preflight"') && js.includes("renderInstallPreflight(preflightPayload.preflight)") && js.indexOf("requestEnvInstallPreflight(ids)") < js.indexOf("requestEnvRepair(ids)"));
  add(`${label}: install result list renders preflight and job states`, js.includes("function renderInstallResultList") && js.includes('$("#installResultList")') && js.includes("renderInstallResultList(preflight.items || [])") && js.includes("renderInstallResultList(job.results || job.items || [])"));
  add(`${label}: resume run refreshes install result list`, js.includes("function renderResumeResultList") && js.includes("上次安装未完成，可继续修复") && js.includes("renderInstallResultList(repairItems)") && js.includes("renderResumeResultList(run, repairItems)"));
  add(`${label}: one-click install uses install job API`, js.includes('sidecarFetch("/api/env/install"') && js.includes("trackInstallJob"));
  add(`${label}: one-click install request defaults to guarded dry-run payload`, js.includes("function installRequestPayload(ids)") && js.includes('const mode = bootstrap.installMode || sidecar.installMode || "dry-run"') && js.includes('mode === "download-only" && bootstrap.downloadOnlyEnabled === true') && js.includes("body: JSON.stringify(installRequestPayload(ids))"));
  add(`${label}: one-click install adopts active sidecar job`, js.includes("function readActiveJobConflict") && js.includes("response.status === 409") && js.includes("payload?.activeJob") && js.includes("job: payload.activeJob"));
  add(`${label}: repeated install/resume keeps showing active progress`, js.includes("已有安装任务正在运行，继续显示当前安装进度") && js.includes("payload.conflict && payload.activeJob") && js.includes("await trackInstallJob(payload.job);"));
  add(`${label}: env pass decision uses sidecar summary`, js.includes("function isEnvSummaryReady(summary)") && js.includes("payload?.summary") && js.includes("payload.summary"));
  add(`${label}: local install fallback is explicitly dev-only`, js.includes("function canUseLocalInstallFallback()") && js.includes("devFallbackAllowed") && !js.includes("Boolean(state.desktopBootstrap && !sidecar?.enabled && !getSidecarBaseUrl())"));
  add(`${label}: desktop shell cannot finalize env without sidecar`, js.includes("function canFinalizeEnvironmentReady()") && js.includes('state.desktopBootstrap?.shell === "wails-webview2"') && js.includes("return Boolean(getSidecarBaseUrl());"));
  add(`${label}: install title prefers display name`, js.includes("job.currentItemName || job.currentItem") && js.includes("currentLabel"));
  add(`${label}: install log renders source labels`, js.includes("function sourceLabel(") && js.includes('"国内源"') && js.includes('"国外源"') && js.includes("event.source"));
  add(`${label}: install log renders verify result copy`, js.includes("function eventVerifyText") && js.includes("校验结果：") && js.includes("event.verifyResult"));
  add(`${label}: install log renders download-only events`, js.includes("function installEventText") && js.includes("安装包下载完成，哈希校验通过") && js.includes("国内源失败，正在自动切换备用源") && js.includes("event.summary?.mode === \"download-only\""));
  add(`${label}: install result list renders download-only cache states`, js.includes('downloaded_verified: "已下载校验"') && js.includes('download_skipped: "无需下载"') && js.includes("安装包已下载到缓存并通过哈希校验") && js.includes("国内源失败后已自动切换国外源"));
  add(`${label}: download-only cache does not unlock env gate`, js.includes('item.downloadOnly !== true') && js.includes('item.state !== "downloaded_verified"') && js.includes("terminalEnvStates.has(item.state)"));
  add(`${label}: env rows render verify result copy`, js.includes("function verifyResultText") && js.includes('verify.className = "check-verify"') && js.includes("result.verifyResult") && js.includes("verifyNode.hidden = !verifyText"));
  add(`${label}: verify copy is beginner friendly`, js.includes("预检已确认：电脑里已经有这一项") && js.includes("开发版校验通过：真实安装前还会再校验一次") && js.includes("开发版校验未通过，可继续修复") && js.includes("安装包已下载并通过哈希校验"));
  add(`${label}: old repair endpoint is not used`, !js.includes("/api/env/repair"));
  add(`${label}: install job polling exists`, js.includes("/api/env/jobs/${jobId}") && js.includes("while (job.status ==="));
  add(`${label}: install job polling cannot hang forever`, js.includes("AbortController") && js.includes("timeoutMs: 15000") && js.includes("const maxPollMs = 90 * 60 * 1000") && js.includes("const noProgressMs = 8 * 60 * 1000") && js.includes("lastProgressAt"));
  add(`${label}: completed install uses job completion check and triggers recheck`, js.includes("job.completionCheck?.results") && js.includes("安装完成，正在复检") && js.includes("const payload = await requestEnvCheck();"));
  add(`${label}: failed install refreshes resume entry`, js.includes("if (installFailed) {") && js.includes("await refreshLatestInstallRun();") && js.includes("安装未完成，可点击继续修复或重新检测"));
  add(`${label}: env row readiness syncs the gate`, js.includes("function requiredEnvRows()") && js.includes("function areRequiredEnvRowsReady()") && js.includes("function syncEnvironmentReadyFromRows") && js.includes("function markEnvironmentNotReady()") && js.includes("markEnvironmentNotReady();") && js.includes("return markEnvironmentReady({ toast });"));
  add(`${label}: row updates cannot leave 100 percent UI locked`, js.includes("function applyEnvResults(results)") && js.includes("syncEnvironmentReadyFromRows();") && js.includes("function mergeJobResults(results = [])") && js.includes("syncEnvironmentReadyFromRows();"));
  add(`${label}: env ready hides stale resume state`, js.includes("function renderLatestInstallRun(run)") && js.includes("if (areRequiredEnvRowsReady())") && js.includes("state.latestInstallRun = null;"));
  add(`${label}: env ready opens login without entering main views`, js.includes("function finishEnvironmentReady()") && js.includes("markEnvironmentReady({ toast: true })") && js.includes('state.pendingView = state.pendingView || "api"') && js.includes('setView("env");') && js.includes('openLogin(state.pendingView || "api")'));
  add(`${label}: resume panel prefers sidecar recovery availability`, (() => {
    const resumableStart = js.indexOf("function resumableItems(run)");
    const resumableBody = resumableStart >= 0 ? js.slice(resumableStart, js.indexOf("function renderLatestInstallRun(run)", resumableStart)) : "";
    return js.includes("function recoveryAvailabilityForRun(run)") &&
      js.includes("run?.recoveryAvailability || run?.recovery || null") &&
      js.includes("function recoveryTargetIds(run)") &&
      js.includes("recovery.available !== true") &&
      js.includes("run?.recoveryAvailability?.targetIds") &&
      js.includes("function itemsForRecoveryTargets(run, targetIds)") &&
      js.includes("itemsForRecoveryTargets(run, targetIds)") &&
      resumableBody.includes("const targetIds = recoveryTargetIds(run);") &&
      resumableBody.includes("if (targetIds) return itemsForRecoveryTargets(run, targetIds);") &&
      resumableBody.indexOf("const targetIds = recoveryTargetIds(run);") < resumableBody.indexOf("const repairStates = new Set(");
  })());
  add(`${label}: diagnostics export is wired`, js.includes("/api/diagnostics/export") && js.includes('$("#exportDiagnostics")?.addEventListener'));
  add(`${label}: resume repair is wired`, js.includes("/api/env/jobs/latest") && js.includes("/resume") && js.includes('$("#resumeInstall")?.addEventListener'));
  add(`${label}: launcher calls sidecar real tool launch API`, js.includes("async function requestToolLaunch(tool)") && js.includes('sidecarFetch("/api/tools/launch"') && js.includes("JSON.stringify({ toolId: tool.id })"));
  add(`${label}: launcher does not fake running state with timeout`, (() => {
    const start = js.indexOf("async function startLaunchableTool(tool)");
    const end = js.indexOf("function startTool(toolId)", start);
    const body = start >= 0 && end > start ? js.slice(start, end) : "";
    return body.includes("await requestToolLaunch(tool)") &&
      body.includes("state.runningTools[tool.id] = true") &&
      !body.includes("window.setTimeout");
  })());
}

for (const [label, css] of cssFiles) {
  add(`${label}: verify result row style exists`, css.includes(".check-verify") && css.includes(".check-verify.failed"));
  add(`${label}: install log verify tones exist`, css.includes(".install-log span.verify-ok") && css.includes(".install-log span.verify-failed"));
  add(`${label}: install result list styles exist`, css.includes(".install-result-list") && css.includes(".install-result-row.complete") && css.includes(".install-result-row.failed"));
}

add("source and desktop dist app js both have environment gate", files.js.includes("function ensureEnvironmentReady(") && files.distJs.includes("function ensureEnvironmentReady("));
add("manifest is environment-first real-install gated", files.manifest.includes('"realInstallEnabled": true') && files.manifest.includes('"sourceOrder"') && files.manifest.includes('"domestic"') && files.manifest.includes('"global"'));
for (const id of envIds) {
  add(`manifest defines env item ${id}`, files.manifest.includes(`"id": "${id}"`));
}
add("sidecar exposes manifest and check APIs", files.sidecar.includes("/api/env/manifest") && files.sidecar.includes("/api/env/check"));
add("sidecar check exposes summary readiness", files.sidecar.includes("function summarizeCheckResults") && files.sidecar.includes("summary.ready") && files.sidecar.includes("blockingIds"));
add("sidecar exposes install job APIs", files.sidecar.includes("/api/env/install") && files.sidecar.includes("/api/env/jobs/"));
add("sidecar exposes install capability contract", files.sidecar.includes("function buildInstallCapabilities") && files.sidecar.includes("/api/env/install/capabilities") && files.sidecar.includes('defaultMode: "dry-run"'));
add("sidecar rejects concurrent install jobs", files.sidecar.includes("function activeInstallJobSnapshot") && files.sidecar.includes("已有安装任务正在运行") && files.sidecar.includes("activeJob"));
add("sidecar install job stores completion check", files.sidecar.includes("completionCheck") && files.sidecar.includes('state: "completion-check"'));
add("sidecar expands install dependencies", files.sidecar.includes("function expandTargetIdsWithDependencies") && files.sidecar.includes("dependencyTargetIds") && files.sidecar.includes("expandedTargetIds"));
add("sidecar validates manifest dependencies", files.sidecar.includes("function validateManifestDependencies") && files.sidecar.includes("dependencyValidation"));
add("sidecar exposes resume and diagnostics APIs", files.sidecar.includes("/api/env/jobs/latest") && files.sidecar.includes("/resume") && files.sidecar.includes("/api/diagnostics/export"));
add("sidecar keeps real install blocked", files.sidecar.includes("realInstallEnabled") && files.sidecar.includes("validateManifestForRealInstall"));
add("sidecar exposes guarded tool launch API", files.sidecar.includes("/api/tools/launch") && files.sidecar.includes("function handleToolLaunch") && files.sidecar.includes("LAUNCHABLE_TOOL_SPECS"));
add("frontends do not call the old repair endpoint", !files.js.includes("/api/env/repair") && !files.distJs.includes("/api/env/repair"));
add("desktop bridge marks browser preview fallback as dev-only", read("src/app/desktop-bridge.js").includes("devFallbackAllowed: true") && read("frontend/dist/src/app/desktop-bridge.js").includes("devFallbackAllowed: true"));
add("desktop bridge waits for Wails bootstrap binding before fallback", read("src/app/desktop-bridge.js").includes("waitForWailsMethod") && read("frontend/dist/src/app/desktop-bridge.js").includes('invokeWailsWhenReady("GetDesktopBootstrap")'));
add("frontends refresh desktop sidecar config before manifest load", files.js.includes("async function waitForDesktopSidecarConfig") && files.js.includes("await waitForDesktopSidecarConfig();") && files.distJs.includes("async function waitForDesktopSidecarConfig") && files.distJs.includes("await waitForDesktopSidecarConfig();"));

const forbidden = [
  "WorkbenchShell",
  "WorkflowCanvas",
  "SoftwareLibrary",
  "CreateSoftware",
  "工作流画布",
  "创建软件",
];

for (const term of forbidden) {
  add(`does not include forbidden concept: ${term}`, !Object.values(files).some((content) => content.includes(term)));
}

const failed = checks.filter(([, ok]) => !ok);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (failed.length) {
  process.exitCode = 1;
}
