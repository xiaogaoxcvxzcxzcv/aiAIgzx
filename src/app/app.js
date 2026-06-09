const storageKeys = {
  session: "ai-code-hub-session",
  rememberedAccount: "ai-code-hub-remembered-account",
  registeredAccounts: "ai-code-hub-registered-accounts",
};

const productName = "AI时代工具箱";

const defaultAccount = {
  name: "wtaszx",
  maskedName: "wtaszx",
  balance: "$8.2505",
  used: "$6.7495",
  requests: "80",
  plan: "标准线路包",
};

const state = {
  checked: false,
  loggedIn: false,
  activeLines: {},
  runningTools: {},
  launchingTools: {},
  pendingView: "api",
  authMode: "login",
  user: null,
  desktopBootstrap: null,
  envManifest: null,
  envItems: [],
  envManifestLoadFailed: false,
  latestInstallRun: null,
  envAutoCheckStarted: false,
  envCheckRunning: false,
  envInstallRunning: false,
};

const pageTitles = {
  env: "环境检测",
  launcher: "启动工具",
  api: "API 线路",
  account: "账户中心",
  update: "版本更新",
};

const envStatusText = {
  pending: "待检测",
  checking: "检测中",
  passed: "已安装",
  repair: "需修复",
  install: "未安装",
  manual: "需要处理",
  failed: "安装失败",
  repairing: "安装中",
  installing: "安装中",
  queued: "等待安装",
  downloading: "准备下载",
  downloaded_verified: "已下载校验",
  download_skipped: "无需下载",
  download_failed: "下载失败",
  verifying: "校验中",
  installed_verified: "已安装",
  skipped: "已安装",
};

const desktopEnvFallback = [
  { id: "webview2", name: "WebView2 Runtime", order: 10, purpose: "Windows 桌面壳渲染前端界面", state: "passed", detail: "桌面壳已预留 WebView2 运行环境检测" },
  { id: "git", name: "Git", order: 20, purpose: "项目下载、版本记录和命令行协作", state: "install", detail: "未检测到 Git，准备使用国内源优先安装" },
  { id: "python", name: "Python", order: 30, purpose: "本地脚本、诊断工具和部分自动化能力", state: "install", detail: "未检测到 Python，准备加入安装队列" },
  { id: "node", name: "Node.js", order: 40, purpose: "运行 npm、Claude Code 和 Codex 所需基础环境", state: "install", detail: "未检测到 Node.js，后续由一键安装队列处理" },
  { id: "npm", name: "npm", order: 50, purpose: "安装 Claude Code、Codex 等命令行工具", state: "install", detail: "未检测到 npm，将在 Node.js 完成后校验" },
  { id: "claude", name: "Claude Code", order: 60, purpose: "Claude 命令行工具", state: "install", detail: "未检测到 Claude Code，将在 npm 就绪后安装" },
  { id: "codex", name: "Codex", order: 70, purpose: "Codex 命令行工具", state: "install", detail: "未检测到 Codex，将在 npm 就绪后安装" },
];

const envMarkText = {
  webview2: "WV",
  git: "G",
  python: "PY",
  node: "N",
  npm: "P",
  claude: "C",
  codex: "X",
};

const toolStatusText = {
  running: "运行中",
  noApiRequired: "无需 API",
  apiReady: "API 已设置",
  apiUnset: "需要设置 API",
  unavailable: "暂未设置",
};

const terminalEnvStates = new Set(["passed", "installed_verified", "skipped"]);

const tools = [
  {
    id: "claude",
    name: "Claude",
    subtitle: "官方 Claude Code",
    avatar: {
      icon: "src/assets/icons/claude-anthropic.svg",
      className: "claude-icon",
    },
    apiTarget: "claude",
    requiresApi: true,
    available: true,
    lineScope: "claude",
    testIds: {
      start: "start-claude",
    },
  },
  {
    id: "codex",
    name: "Codex",
    subtitle: "官方 Codex CLI",
    avatar: {
      icon: "src/assets/icons/codex-openai.svg",
      className: "codex-icon",
    },
    apiTarget: "codex",
    requiresApi: true,
    available: true,
    lineScope: "codex",
  },
];

const apiLines = [
  {
    id: "official",
    scope: "claude",
    name: "官渠 CC 满血",
    description: "官方稳定线路，适合第一次使用。",
    avatar: { text: "AI", tone: "brand" },
    status: { text: "推荐", tone: "hot" },
    models: ["Haiku", "Sonnet", "Opus"],
    meta: [
      { label: "延迟", value: "82ms" },
      { label: "余额", value: "$8.25" },
    ],
    actionText: "启用预设",
    enabledText: "已启用",
    selectable: true,
    testId: "enable-claude-line",
  },
  {
    id: "turbo",
    scope: "claude",
    name: "Turbo 特价线路",
    description: "成本更低，适合轻量日常使用。",
    avatar: { text: "TB", tone: "brand" },
    status: { text: "省钱", tone: "soft" },
    models: ["Haiku", "Sonnet", "Opus"],
    meta: [
      { label: "延迟", value: "118ms" },
      { label: "余额", value: "$5.10" },
    ],
    actionText: "启用预设",
    enabledText: "已启用",
    selectable: true,
  },
  {
    id: "opus",
    scope: "claude",
    name: "官渠 Opus-4.8",
    description: "更强模型优先，适合复杂任务和长上下文。",
    avatar: { text: "AI", tone: "brand" },
    status: { text: "推荐", tone: "hot" },
    models: ["Haiku", "Sonnet", "Opus"],
    meta: [
      { label: "延迟", value: "96ms" },
      { label: "余额", value: "$8.25" },
    ],
    actionText: "启用预设",
    enabledText: "已启用",
    selectable: true,
  },
  {
    id: "custom",
    scope: "claude",
    name: "gpt5.5 自建线路",
    description: "自建线路示例，适合熟悉 API 的用户。",
    avatar: { text: "G5", tone: "dark" },
    status: { text: "已保存", tone: "saved" },
    meta: [
      { label: "Base URL", value: "168xiaog.xiaoai168.cn", mono: true },
    ],
    actionText: "使用这条",
    enabledText: "已启用",
    selectable: true,
  },
];

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

function getLine(lineId) {
  return apiLines.find((line) => line.id === lineId);
}

function getLineName(lineId) {
  return getLine(lineId)?.name || "Claude 线路";
}

function getActiveLine(scope = "claude") {
  return state.activeLines[scope] || "";
}

function setActiveLine(scope, lineId) {
  state.activeLines[scope] = lineId;
}

function isToolRunning(tool) {
  return Boolean(state.runningTools[tool.id]);
}

function isToolLaunching(tool) {
  return Boolean(state.launchingTools[tool.id]);
}

function getToolLine(tool) {
  return tool.lineScope ? state.activeLines[tool.lineScope] : "";
}

function findTool(toolId) {
  return tools.find((tool) => tool.id === toolId);
}

function normalizeEnvItems(items = [], { useItemState = false } = {}) {
  return [...items]
    .filter((item) => item?.id)
    .map((item, index) => {
      const order = Number(item.order);
      return {
        id: String(item.id),
        name: item.name || item.id,
        purpose: item.purpose || item.detail || "等待环境检测",
        detail: item.purpose || item.detail || "等待环境检测",
        order: Number.isFinite(order) ? order : index + 1000,
        required: item.required !== false,
        state: useItemState ? item.state || "pending" : "pending",
        verifyResult: item.verifyResult || null,
      };
    })
    .sort((a, b) => a.order - b.order);
}

function envMarkForItem(item) {
  if (envMarkText[item.id]) return envMarkText[item.id];
  const compact = String(item.name || item.id).replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase();
  return compact || "?";
}

function createCheckRow(item) {
  const row = document.createElement("article");
  row.className = "check-row";
  row.dataset.check = item.id;

  const mark = document.createElement("div");
  mark.className = "check-mark";
  mark.textContent = envMarkForItem(item);
  row.appendChild(mark);

  const copy = document.createElement("div");
  copy.className = "check-copy";
  const title = document.createElement("strong");
  title.textContent = item.name;
  const detail = document.createElement("span");
  detail.className = "check-detail";
  detail.textContent = item.detail;
  const verify = document.createElement("span");
  verify.className = "check-verify";
  verify.hidden = true;
  copy.append(title, detail, verify);
  row.appendChild(copy);

  const status = document.createElement("em");
  status.textContent = envStatusText.pending;
  row.appendChild(status);

  setCheckRowState(row, item.state || "pending", item.detail, item.verifyResult);
  return row;
}

function refreshReadyScore() {
  const rows = $$("[data-check]");
  const passedCount = rows.filter((item) => terminalEnvStates.has(item.querySelector("em").className)).length;
  const percent = rows.length ? Math.round((passedCount / rows.length) * 100) : 0;
  const score = $("#readyScore");
  const ring = $(".score-ring");
  if (score) score.textContent = `${percent}%`;
  if (ring) ring.style.background = `conic-gradient(var(--green) ${rows.length ? (passedCount / rows.length) * 360 : 0}deg, #ecebea 0deg)`;
}

function requiredEnvRows() {
  const itemById = new Map((state.envItems || []).map((item) => [item.id, item]));
  return $$("[data-check]").filter((row) => {
    const item = itemById.get(row.dataset.check);
    return item?.required !== false;
  });
}

function areRequiredEnvRowsReady() {
  const rows = requiredEnvRows();
  return rows.length > 0 && rows.every((row) => terminalEnvStates.has(row.querySelector("em").className));
}

function updateEnvironmentReadyUi() {
  $("#runCheck").textContent = "检测通过";
  $("#globalStatus").textContent = "环境已就绪";
  $("#globalStatus").className = "state-chip good";
  $("#skipToLogin").hidden = false;
  $("#autoRepair").hidden = true;
}

function markEnvironmentReady({ toast = false } = {}) {
  if (!canFinalizeEnvironmentReady()) {
    state.checked = false;
    $("#skipToLogin").hidden = true;
    $("#globalStatus").textContent = "环境服务未启动";
    $("#globalStatus").className = "state-chip";
    if (toast) showToast("桌面环境服务未启动，无法确认环境通过");
    return false;
  }
  state.checked = true;
  updateEnvironmentReadyUi();
  if (toast) showToast("环境已检测通过，后续页面已开放");
  return true;
}

function markEnvironmentNotReady() {
  state.checked = false;
  $("#skipToLogin").hidden = true;
}

function syncEnvironmentReadyFromRows({ toast = false } = {}) {
  if (!areRequiredEnvRowsReady()) {
    markEnvironmentNotReady();
    return false;
  }
  return markEnvironmentReady({ toast });
}

function renderEnvChecks(items = state.envItems, options = {}) {
  const panel = $("#checkPanel");
  if (!panel) return;
  const normalized = normalizeEnvItems(items, options);
  state.envItems = normalized;
  panel.textContent = "";
  normalized.forEach((item) => {
    panel.appendChild(createCheckRow(item));
  });
  refreshReadyScore();
  syncEnvironmentReadyFromRows();
}

function getToolState(tool) {
  const isRunning = isToolRunning(tool);
  const isLaunching = isToolLaunching(tool);
  const apiReady = Boolean(getToolLine(tool));

  if (isRunning) {
    return {
      cardState: "running",
      statusTone: "good",
      statusText: toolStatusText.running,
      actionText: `${tool.name} 运行中`,
      actionDisabled: true,
      apiTarget: tool.apiTarget,
    };
  }

  if (isLaunching) {
    return {
      cardState: "active",
      statusTone: "running",
      statusText: "启动中",
      actionText: "启动中...",
      actionDisabled: true,
      apiTarget: tool.apiTarget,
    };
  }

  if (!tool.requiresApi) {
    return {
      cardState: "",
      statusTone: "good static",
      statusText: toolStatusText.noApiRequired,
      actionText: `启动 ${tool.name}`,
      actionDisabled: !tool.available,
      apiTarget: "",
    };
  }

  if (apiReady) {
    return {
      cardState: "active",
      statusTone: "good",
      statusText: toolStatusText.apiReady,
      actionText: `启动 ${tool.name}`,
      actionDisabled: false,
      apiTarget: tool.apiTarget,
    };
  }

  return {
    cardState: "",
    statusTone: tool.available ? "" : "muted",
    statusText: tool.available ? toolStatusText.apiUnset : toolStatusText.unavailable,
    actionText: `启动 ${tool.name}`,
    actionDisabled: !tool.available,
    apiTarget: tool.apiTarget,
  };
}

function renderToolCard(tool) {
  const view = getToolState(tool);
  const startTestId = tool.testIds?.start ? ` data-testid="${tool.testIds.start}"` : "";
  const statusElement = tool.requiresApi
    ? `<button class="tool-state ${view.statusTone}" data-api-target="${view.apiTarget}">${view.statusText}</button>`
    : `<span class="tool-state ${view.statusTone}">${view.statusText}</span>`;

  return `
    <article class="tool-card ${view.cardState}" data-tool-card data-tool="${tool.id}">
      <div class="tool-icon ${tool.avatar.className}" aria-hidden="true">
        <img src="${tool.avatar.icon}" alt="" />
      </div>
      <h3>${tool.name}</h3>
      <p>${tool.subtitle}</p>
      ${statusElement}
      <button class="action-button full" data-tool-start="${tool.id}"${startTestId}${view.actionDisabled ? " disabled" : ""}>${view.actionText}</button>
    </article>
  `;
}

function renderTools() {
  const grid = $("#toolGrid");
  grid.innerHTML = tools.map(renderToolCard).join("");
}

function renderApiLines() {
  const grid = $("#lineGrid");
  grid.innerHTML = apiLines.map((line) => {
    const selected = getActiveLine(line.scope) === line.id;
    const status = selected
      ? { text: line.enabledText || "已启用", tone: "enabled" }
      : line.status;
    const badge = status?.text
      ? `<span class="${status.tone === "saved" || status.tone === "enabled" ? "selected-dot" : "corner-tag"}${status.tone === "soft" ? " soft" : ""}">${status.text}</span>`
      : "";
    const models = line.models?.length
      ? `<div class="model-row">${line.models.map((model) => `<span>${model}</span>`).join("")}</div>`
      : "";
    const meta = line.meta?.some((item) => item.mono)
      ? `<div class="base-url">${line.meta.map((item) => item.value).join(" · ")}</div>`
      : `<div class="line-meta">${(line.meta || []).map((item) => `<span>${item.label} ${item.value}</span>`).join("")}</div>`;
    const actionDisabled = line.selectable === false;
    return `
      <article class="line-card${line.status?.tone === "saved" ? " custom-line-card" : ""}${selected ? " selected" : ""}" data-line="${line.id}">
        ${badge}
        <div class="line-head">
          <div class="line-logo${line.avatar?.tone === "dark" ? " dark" : ""}">${line.avatar?.text || ""}</div>
          <div>
            <h3>${line.name}</h3>
            <p>${line.description}</p>
          </div>
        </div>
        ${models}
        ${meta}
        <button class="action-button full enable-line" data-line-action="${line.id}"${line.testId ? ` data-testid="${line.testId}"` : ""}${actionDisabled ? " disabled" : ""}>${selected ? line.enabledText || "已启用" : line.actionText}</button>
      </article>
    `;
  }).join("");
}

function renderDynamicUi() {
  renderTools();
  renderApiLines();
}

function bindDynamicActions() {
  $$("[data-api-target]").forEach((button) => {
    button.addEventListener("click", () => openApiSettings(button.dataset.apiTarget));
  });

  $$(".enable-line").forEach((button) => {
    button.addEventListener("click", () => {
      enableLine(button.closest(".line-card").dataset.line);
    });
  });

  $$("[data-tool-start]").forEach((button) => {
    button.addEventListener("click", () => startTool(button.dataset.toolStart));
  });
}

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Local file previews can block storage; the UI still works for this session.
  }
}

function removeStorage(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage may be unavailable in restricted preview contexts.
  }
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    toast.hidden = true;
  }, 2400);
}

function sourceLabel(source) {
  if (source === "domestic") return "国内源";
  if (source === "global") return "国外源";
  return source || "";
}

function activeSourceLabel(item) {
  return sourceLabel(item.selectedSource || item.activeSource || item.source) || "等待源计划";
}

function installResultStateText(item) {
  if (!item) return "等待处理";
  if (item.action === "skip") return "已安装";
  if (item.action === "install" && !item.state) return "待安装";
  return envStatusText[item.state] || installActionText(item.action) || item.state || "等待处理";
}

function failedDownloadReason(item) {
  const attempts = item?.sourceAttempts || [];
  const failedAttempt = [...attempts].reverse().find((attempt) => attempt.result?.ok === false);
  const reason = failedAttempt?.result?.reason || item?.verifyResult?.detail || "";
  if (reason === "disabled") return "下载开关未打开，当前不会真正下载";
  if (reason === "external network disabled") return "外网下载被安全策略拦截";
  if (reason === "checksum-mismatch") return "安装包校验未通过，已停止继续处理";
  return reason || "下载或校验未完成，可继续修复";
}

function installResultDetail(item) {
  if (!item) return "";
  if (item.downloadOnly && item.state === "downloaded_verified") {
    return item.fallbackUsed
      ? "国内源失败后已自动切换国外源，安装包已下载并通过哈希校验"
      : "安装包已下载到缓存并通过哈希校验，后续真实安装前会继续校验";
  }
  if (item.downloadOnly && item.state === "download_skipped") {
    return "这一项没有单独安装包，会在依赖项安装后校验";
  }
  if (item.downloadOnly && item.state === "failed") {
    return failedDownloadReason(item);
  }
  const verifyText = verifyResultText(item.verifyResult);
  if (verifyText) return verifyText;
  if (item.action === "skip") return "电脑里已有这一项，安装队列会跳过";
  if (item.state === "queued") return "已加入安装队列";
  if (item.state === "downloading") return "正在准备安装源";
  if (item.state === "installing") return "正在安装";
  if (item.state === "verifying") return "安装完成，正在校验";
  return item.detail || "等待安装任务处理";
}

function renderInstallResultList(items = []) {
  const list = $("#installResultList");
  if (!list) return;
  list.textContent = "";
  if (!items.length) {
    list.hidden = true;
    return;
  }

  list.hidden = false;
  items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "install-result-row";
    const stateName = item.state || item.action || "pending";
    row.dataset.state = stateName;
    const failed = stateName === "failed" || item.verifyResult?.ok === false;
    const complete = stateName === "passed" ||
      stateName === "installed_verified" ||
      stateName === "downloaded_verified" ||
      stateName === "download_skipped" ||
      stateName === "skipped" ||
      item.action === "skip";
    row.classList.toggle("failed", failed);
    row.classList.toggle("complete", complete && !failed);

    const name = document.createElement("strong");
    name.textContent = item.name || item.id || "环境项";
    const meta = document.createElement("span");
    meta.textContent = `${activeSourceLabel(item)} · ${installResultStateText(item)}`;
    const detail = document.createElement("em");
    detail.textContent = installResultDetail(item);

    row.append(name, meta, detail);
    list.appendChild(row);
  });
}

function renderResumeResultList(run, repairItems = resumableItems(run)) {
  if (!run || !repairItems.length) return;
  $("#installPanel").hidden = false;
  $("#installTitle").textContent = "上次安装未完成，可继续修复";
  $("#installSubtitle").textContent = "下面这些环境项会继续处理，已成功项不会重复安装";
  $("#installPercent").textContent = `${Math.max(0, Math.min(100, Number(run.progress || 0)))}%`;
  $("#installProgressBar").style.width = `${Math.max(0, Math.min(100, Number(run.progress || 0)))}%`;
  renderInstallResultList(repairItems);
}

function updateInstallPanel(job) {
  const panel = $("#installPanel");
  if (!panel || !job) return;

  panel.hidden = false;
  const isDownloadOnly = job.mode === "download-only" || Boolean(job.downloadOnly);
  const progress = Math.max(0, Math.min(100, Number(job.progress || 0)));
  $("#installPercent").textContent = `${progress}%`;
  $("#installProgressBar").style.width = `${progress}%`;
  const currentLabel = job.currentItemName || job.currentItem || "";
  if (isDownloadOnly) {
    $("#installTitle").textContent = job.status === "completed"
      ? "安装包下载校验完成"
      : job.status === "failed"
        ? "安装包下载校验未完成"
        : currentLabel
          ? `正在下载校验 ${currentLabel}`
          : "正在准备安装包缓存";
    $("#installSubtitle").textContent = "只下载并校验安装包，不会运行安装器、不改 PATH";
  } else {
    $("#installTitle").textContent = job.status === "completed"
      ? "一键安装已完成"
      : currentLabel
        ? `正在处理 ${currentLabel}`
        : "一键安装准备中";
    $("#installSubtitle").textContent = job.realInstallEnabled
      ? "正在执行真实安装队列"
      : "开发版 dry-run：展示顺序、进度和校验流程，不会真实安装";
  }
  renderInstallResultList(job.results || job.items || []);

  const events = (job.events || []).slice(-8).reverse();
  const log = $("#installLog");
  log.textContent = "";
  if (!events.length) {
    const empty = document.createElement("span");
    empty.textContent = "等待安装任务开始";
    log.appendChild(empty);
    return;
  }
  events.forEach((event) => {
    const row = document.createElement("span");
    const label = sourceLabel(event.source);
    const verifyText = eventVerifyText(event.verifyResult);
    const eventText = installEventText(event);
    const message = verifyText ? `${eventText} · ${verifyText}` : eventText;
    row.textContent = label ? `${label} · ${message}` : message;
    row.classList.toggle(
      "verify-ok",
      event.verifyResult?.ok === true ||
        event.state === "downloaded_verified" ||
        event.state === "download_skipped",
    );
    row.classList.toggle(
      "verify-failed",
      event.verifyResult?.ok === false ||
        event.state === "download_failed" ||
        event.state === "failed",
    );
    log.appendChild(row);
  });
}

function mergeJobResults(results = []) {
  const rows = $$("[data-check]");
  const resultMap = new Map(results.map((item) => [item.id, item]));
  rows.forEach((row) => {
    const result = resultMap.get(row.dataset.check);
    if (!result) return;
    setCheckRowState(row, result.state, result.detail, result.verifyResult);
  });
  syncEnvironmentReadyFromRows();
}

function getSidecarBaseUrl() {
  const sidecar = state.desktopBootstrap?.sidecar;
  if (sidecar?.baseUrl) return sidecar.baseUrl.replace(/\/$/, "");
  if (sidecar?.enabled && sidecar.host && sidecar.port) {
    return `http://${sidecar.host}:${sidecar.port}`;
  }
  return "";
}

async function refreshDesktopSidecarConfig() {
  const sidecar = await window.desktopBridge?.getSidecarConfig?.();
  if (!sidecar) return false;
  state.desktopBootstrap = {
    ...(state.desktopBootstrap || {}),
    sidecar,
  };
  return Boolean(getSidecarBaseUrl());
}

async function waitForDesktopSidecarConfig(timeoutMs = 8000) {
  if (getSidecarBaseUrl()) return true;
  if (state.desktopBootstrap?.shell !== "wails-webview2") return false;
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await refreshDesktopSidecarConfig()) return true;
    await new Promise((resolve) => window.setTimeout(resolve, 250));
  }
  return false;
}

function sidecarPath(path) {
  const baseUrl = getSidecarBaseUrl();
  return `${baseUrl}${path}`;
}

function canUseLocalInstallFallback() {
  const sidecar = state.desktopBootstrap?.sidecar;
  return Boolean(
    (state.desktopBootstrap?.devFallbackAllowed || sidecar?.devFallbackAllowed) &&
      !sidecar?.enabled &&
      !getSidecarBaseUrl(),
  );
}

function canFinalizeEnvironmentReady() {
  if (canUseLocalInstallFallback()) return true;
  if (state.desktopBootstrap?.shell === "wails-webview2") {
    return Boolean(getSidecarBaseUrl());
  }
  return true;
}

async function sidecarFetch(path, options = {}) {
  const { timeoutMs = 0, ...fetchOptions } = options;
  const token = state.desktopBootstrap?.sidecar?.token || "";
  const headers = {
    ...(fetchOptions.headers || {}),
  };
  if (token) {
    headers["x-ai-toolbox-token"] = token;
  }
  const controller = timeoutMs > 0 ? new AbortController() : null;
  const timer = controller
    ? window.setTimeout(() => controller.abort(), timeoutMs)
    : null;
  try {
    return await fetch(sidecarPath(path), {
      ...fetchOptions,
      headers,
      signal: controller?.signal || fetchOptions.signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("环境服务响应超时");
    }
    throw error;
  } finally {
    if (timer) window.clearTimeout(timer);
  }
}

function canLeaveEnv(view) {
  return view === "env" || state.checked;
}

function canEnterView(view) {
  return view === "env" || (state.checked && state.loggedIn);
}

function ensureEnvironmentReady(message = "请先完成环境检测和一键安装，环境通过后再继续", nextView = "api") {
  if (state.checked) return true;
  state.pendingView = nextView;
  closeLogin();
  setView("env");
  showToast(message);
  return false;
}

function setView(view) {
  if (!canLeaveEnv(view)) {
    showToast("请先完成环境检测和一键安装，后续页面会在环境通过后开放");
    view = "env";
  } else if (!canEnterView(view)) {
    state.pendingView = view;
    showToast("请先登录账号，再进入主软件");
    openLogin(view);
    view = "env";
  }
  $$(".view").forEach((item) => item.classList.remove("active"));
  $(`#view-${view}`).classList.add("active");
  document.body.dataset.view = view;
  $$(".rail-item").forEach((item) => item.classList.toggle("active", item.dataset.view === view));
  $("#pageTitle").textContent = pageTitles[view] ?? productName;
}

function setApiTab(target) {
  const normalized = target === "codex" ? "codex" : "claude";
  $$("[data-api-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.apiTab === normalized);
  });

  if (normalized === "codex") {
    if ($("#apiEyebrow")) $("#apiEyebrow").textContent = "Codex API";
    if ($("#apiHeading")) $("#apiHeading").textContent = "为 Codex 准备线路";
    if ($("#apiCopy")) $("#apiCopy").textContent = "Codex 线路会在后续版本接入；这里先保留入口和设置位置。";
  } else {
    if ($("#apiEyebrow")) $("#apiEyebrow").textContent = "Claude API";
    if ($("#apiHeading")) $("#apiHeading").textContent = "选择一条稳定线路";
    if ($("#apiCopy")) $("#apiCopy").textContent = "新手直接点推荐线路即可；自建 API 放在下方，熟悉以后再配置。";
  }
}

function openApiSettings(target = "claude") {
  if (!ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再设置 API 线路", "api")) return;
  setView("api");
  setApiTab(target);
}

function requireLogin(nextView = "api") {
  if (!ensureEnvironmentReady("环境通过后再登录账号", nextView)) return false;
  if (state.loggedIn) return true;
  state.pendingView = nextView;
  showToast("请先登录账号，再继续操作");
  openLogin(nextView);
  return false;
}

function setLoginError(message = "") {
  const error = $("#loginError");
  error.textContent = message;
  error.hidden = !message;
}

function setLoginLoading(isLoading) {
  const submit = $("#loginSubmit");
  submit.disabled = isLoading;
  if (isLoading) {
    submit.textContent = state.authMode === "register" ? "注册中..." : "登录中...";
    return;
  }
  submit.textContent = state.authMode === "register" ? "注册并登录" : "登录并继续";
}

function readRegisteredAccounts() {
  try {
    return JSON.parse(readStorage(storageKeys.registeredAccounts) || "[]");
  } catch {
    return [];
  }
}

function saveRegisteredAccount(account) {
  const accounts = readRegisteredAccounts().filter((item) => item.name !== account.name);
  accounts.unshift(account);
  writeStorage(storageKeys.registeredAccounts, JSON.stringify(accounts.slice(0, 6)));
}

function setAuthMode(mode) {
  state.authMode = mode === "register" ? "register" : "login";
  const isRegister = state.authMode === "register";
  $$("[data-auth-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.authMode === state.authMode);
  });
  $("#loginTitle").textContent = isRegister ? `注册 ${productName}` : `登录 ${productName}`;
  $(".login-panel > p").textContent = isRegister
    ? "创建账号后即可管理工具启动、升级和线路状态。"
    : "统一管理 AI 工具的启动、升级、线路和账号状态。";
  $("#displayNameField").hidden = !isRegister;
  $("#confirmPasswordField").hidden = !isRegister;
  $("#termsOption").hidden = !isRegister;
  $("#savedAccount").hidden = isRegister || !getRememberedAccount();
  $("#forgotPassword").hidden = isRegister;
  $("#demoLogin").hidden = isRegister;
  $("#loginPassword").autocomplete = isRegister ? "new-password" : "current-password";
  setLoginError("");
  setLoginLoading(false);
}

function getRememberedAccount() {
  return readStorage(storageKeys.rememberedAccount) || "";
}

function syncSavedAccount() {
  const remembered = getRememberedAccount();
  $("#savedAccount").hidden = !remembered;
  $("#savedAccountName").textContent = remembered || "--";
  if (remembered && !$("#loginName").value) {
    $("#loginName").value = remembered;
  }
}

function openLogin(nextView = "api") {
  if (!ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再登录", nextView)) return;

  if (state.loggedIn) {
    setView("account");
    return;
  }

  state.pendingView = nextView;
  setAuthMode("login");
  syncSavedAccount();
  $("#loginModal").hidden = false;
  window.setTimeout(() => $("#loginName").focus(), 50);
}

function closeLogin() {
  $("#loginModal").hidden = true;
  setLoginError("");
}

function maskAccount(value) {
  if (!value) return defaultAccount.maskedName;
  if (value.includes("@")) {
    const [name, domain] = value.split("@");
    return `${name.slice(0, 2)}***@${domain}`;
  }
  if (/^\d{7,}$/.test(value)) {
    return `${value.slice(0, 3)}****${value.slice(-4)}`;
  }
  return value;
}

function buildAccount(accountName = defaultAccount.name, displayName = "") {
  return {
    ...defaultAccount,
    name: accountName,
    displayName,
    maskedName: maskAccount(accountName),
    plan: displayName ? "新手试用包" : defaultAccount.plan,
  };
}

function persistLogin(user) {
  if ($("#rememberLogin").checked) {
    writeStorage(storageKeys.rememberedAccount, user.name);
  } else {
    removeStorage(storageKeys.rememberedAccount);
  }
  writeStorage(storageKeys.session, JSON.stringify(user));
}

function renderAuthState() {
  const accountName = state.user?.maskedName || "未登录";
  const balance = state.user?.balance || "--";
  const used = state.user?.used || "--";
  const requests = state.user?.requests || "--";
  const lineName = getActiveLine("claude") ? getLineName(getActiveLine("claude")) : "未启用";

  $("#sidebarAccount").textContent = accountName;
  $("#sidebarHint").textContent = state.loggedIn ? `${balance} · ${state.user.plan}` : "登录后同步线路和余额";
  $("#openLogin").textContent = state.loggedIn ? "账户中心" : "登录账号";
  $("#logoutButton").hidden = !state.loggedIn;
  $("#accountLogout").hidden = !state.loggedIn;
  $("#accountLogin").hidden = state.loggedIn;
  $("#accountStateLabel").textContent = state.loggedIn ? "已登录" : "未登录";
  $("#accountUserName").textContent = state.loggedIn ? `${accountName} · ${state.user.plan}` : "登录后同步余额、套餐和默认线路";
  $("#accountBanner").classList.toggle("logged-in", state.loggedIn);
  $("#accountBalance").textContent = balance;
  $("#accountUsed").textContent = used;
  $("#accountRequests").textContent = requests;
  $("#accountLine").textContent = state.loggedIn ? lineName : "登录后可见";
}

function finishLogin(accountName = $("#loginName").value.trim() || defaultAccount.name) {
  if (!ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再登录", state.pendingView || "api")) return false;
  state.loggedIn = true;
  state.user = buildAccount(accountName);
  closeLogin();
  persistLogin(state.user);
  renderAuthState();
  $("#globalStatus").textContent = "账号已登录";
  $("#globalStatus").className = "state-chip good";
  showToast("登录成功，下一步选择 Claude 线路");
  setView(state.pendingView || "api");
  return true;
}

function submitLogin() {
  if (!ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再登录", state.pendingView || "api")) return;
  if (state.authMode === "register") {
    submitRegister();
    return;
  }

  const account = $("#loginName").value.trim();
  const password = $("#loginPassword").value.trim();

  if (!account) {
    setLoginError("请输入手机号或邮箱");
    $("#loginName").focus();
    return;
  }

  if (!password) {
    setLoginError("请输入密码");
    $("#loginPassword").focus();
    return;
  }

  if (password.length < 6) {
    setLoginError("密码至少需要 6 位");
    $("#loginPassword").focus();
    return;
  }

  setLoginError("");
  setLoginLoading(true);
  window.setTimeout(() => {
    setLoginLoading(false);
    if (!ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再登录", state.pendingView || "api")) return;
    finishLogin(account);
  }, 520);
}

function submitRegister() {
  if (!ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再注册登录", state.pendingView || "account")) return;
  const displayName = $("#registerDisplayName").value.trim();
  const account = $("#loginName").value.trim();
  const password = $("#loginPassword").value.trim();
  const confirmPassword = $("#registerConfirmPassword").value.trim();

  if (!displayName) {
    setLoginError("请输入昵称");
    $("#registerDisplayName").focus();
    return;
  }

  if (!account) {
    setLoginError("请输入手机号或邮箱");
    $("#loginName").focus();
    return;
  }

  if (!/^1\d{10}$/.test(account) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account)) {
    setLoginError("请输入有效手机号或邮箱");
    $("#loginName").focus();
    return;
  }

  if (password.length < 6) {
    setLoginError("密码至少需要 6 位");
    $("#loginPassword").focus();
    return;
  }

  if (password !== confirmPassword) {
    setLoginError("两次输入的密码不一致");
    $("#registerConfirmPassword").focus();
    return;
  }

  if (!$("#agreeTerms").checked) {
    setLoginError("请先同意服务条款");
    $("#agreeTerms").focus();
    return;
  }

  setLoginError("");
  setLoginLoading(true);
  window.setTimeout(() => {
    setLoginLoading(false);
    if (!ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再注册登录", state.pendingView || "account")) return;
    const user = buildAccount(account, displayName);
    saveRegisteredAccount({ name: account, displayName, createdAt: new Date().toISOString() });
    state.loggedIn = true;
    state.user = user;
    closeLogin();
    persistLogin(user);
    renderAuthState();
    $("#globalStatus").textContent = "注册成功";
    $("#globalStatus").className = "state-chip good";
    showToast("注册成功，已自动登录");
    setView(state.pendingView || "api");
  }, 620);
}

function demoLogin() {
  if (!ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再登录", state.pendingView || "api")) return;
  $("#loginName").value = defaultAccount.name;
  $("#loginPassword").value = "demo123";
  finishLogin(defaultAccount.name);
}

function logout() {
  state.loggedIn = false;
  state.user = null;
  state.activeLines = {};
  state.runningTools = {};
  removeStorage(storageKeys.session);

  renderDynamicUi();
  $("#launcherHint").textContent = "未选择线路时，启动 Claude 会先带你去选择线路。";
  $("#globalStatus").textContent = "已退出登录";
  $("#globalStatus").className = "state-chip";
  renderAuthState();
  showToast("已退出登录，账户数据已隐藏");
  setView("account");
}

function restoreSession() {
  const stored = readStorage(storageKeys.session);
  if (!stored) {
    renderAuthState();
    syncSavedAccount();
    return;
  }

  try {
    const user = JSON.parse(stored);
    if (!state.checked) {
      state.loggedIn = false;
      state.user = null;
      $("#globalStatus").textContent = "请先完成环境检测";
      $("#globalStatus").className = "state-chip";
      renderAuthState();
      syncSavedAccount();
      renderDynamicUi();
      bindDynamicActions();
      return;
    }
    state.loggedIn = true;
    state.user = buildAccount(user.name || defaultAccount.name, user.displayName || "");
    $("#globalStatus").textContent = "账号已登录";
    $("#globalStatus").className = "state-chip good";
  } catch {
    removeStorage(storageKeys.session);
  }

  renderAuthState();
  syncSavedAccount();
  renderDynamicUi();
  bindDynamicActions();
}

function verifyResultText(verifyResult) {
  if (!verifyResult) return "";
  if (verifyResult.mode === "precheck-skip" && verifyResult.ok) return "预检已确认：电脑里已经有这一项";
  if (verifyResult.mode === "download-only" && verifyResult.ok) return "安装包已下载并通过哈希校验";
  if (verifyResult.mode === "download-only" && verifyResult.ok === false) {
    return verifyResult.detail || "安装包下载或哈希校验未通过，可继续修复";
  }
  if (verifyResult.mode === "download-only-skip" && verifyResult.ok) return "这一项无需单独下载安装包";
  if (verifyResult.mode === "dry-run" && verifyResult.ok) return "开发版校验通过：真实安装前还会再校验一次";
  if (verifyResult.mode === "dry-run" && verifyResult.ok === false) {
    return verifyResult.detail || "开发版校验未通过，可继续修复";
  }
  if (verifyResult.ok) return verifyResult.detail || "校验通过";
  return verifyResult.detail || "校验未通过，可继续修复";
}

function installEventText(event = {}) {
  if (event.state === "download-only-started") return "开始准备安装包缓存";
  if (event.state === "downloading") {
    return event.fallbackAfterFailure
      ? "国内源失败，正在自动切换备用源"
      : "正在使用国内源下载安装包";
  }
  if (event.state === "download_failed") {
    if (event.reason === "checksum-mismatch") {
      return event.fallbackNext ? "安装包校验未通过，准备切换备用源" : "安装包校验未通过，已停止";
    }
    if (event.reason === "external network disabled") return "外网下载被安全策略拦截";
    if (event.reason === "disabled") return "下载开关未打开，当前未下载";
    return event.fallbackNext ? "当前安装源失败，准备自动切换备用源" : "安装包下载失败";
  }
  if (event.state === "downloaded_verified") {
    return event.fallbackUsed
      ? "备用源下载完成，哈希校验通过"
      : "安装包下载完成，哈希校验通过";
  }
  if (event.state === "download_skipped") return "这一项无需单独下载";
  if (event.state === "completion-check" && event.summary?.mode === "download-only") {
    return "安装包缓存阶段完成，已重新检测环境";
  }
  return event.message || "等待安装任务更新";
}

function eventVerifyText(verifyResult) {
  const text = verifyResultText(verifyResult);
  if (!text) return "";
  return `校验结果：${text}`;
}

function installActionText(action) {
  if (action === "skip") return "已安装，安装队列会跳过";
  if (action === "install") return "加入一键安装队列";
  return action || "等待处理";
}

function sourceAttemptText(attempt) {
  if (!attempt) return "";
  const label = sourceLabel(attempt.source) || attempt.sourceName || "安装源";
  if (attempt.result === "ready") return `${label} 已准备好`;
  if (attempt.result === "standby-fallback") return `${label} 作为备用源`;
  if (attempt.result === "fallback-after-primary-unready") return `${label} 将在国内源失败时自动接管`;
  return `${label} 已纳入安装计划`;
}

function renderInstallPreflight(preflight) {
  const panel = $("#installPanel");
  const log = $("#installLog");
  if (!panel || !log || !preflight) return;

  panel.hidden = false;
  $("#installPercent").textContent = "0%";
  $("#installProgressBar").style.width = "0%";
  $("#installTitle").textContent = "一键安装预检完成";
  $("#installSubtitle").textContent = "软件已自动确认缺失项、依赖顺序和国内源优先方案，用户无需选择";
  log.textContent = "";
  renderInstallResultList(preflight.items || []);

  const lines = [];
  const installCount = preflight.summary?.installCount || 0;
  const skipCount = preflight.summary?.skipCount || 0;
  lines.push(`预检结果：${installCount} 项需要安装，${skipCount} 项已安装会跳过`);

  if (preflight.dependencyTargetIds?.length) {
    lines.push(`已自动加入前置环境：${preflight.dependencyTargetIds.join("、")}`);
  }

  (preflight.items || []).forEach((item) => {
    const attempts = item.sourceAttempts || [];
    const primary = sourceAttemptText(attempts[0]);
    const fallback = sourceAttemptText(attempts[1]);
    const suffix = [primary, fallback].filter(Boolean).join("；");
    lines.push(`${item.name || item.id}：${installActionText(item.action)}${suffix ? `，${suffix}` : ""}`);
  });

  if (preflight.realInstallEnabled === false) {
    lines.push("当前仍是开发版 dry-run：不会真实下载或安装");
  }

  lines.slice(-10).forEach((message) => {
    const row = document.createElement("span");
    row.textContent = message;
    row.classList.toggle("verify-ok", message.includes("已安装") || message.includes("预检结果"));
    log.appendChild(row);
  });
}

function setCheckRowState(row, stateName, detail = "", verifyResult = null) {
  const status = row.querySelector("em");
  status.textContent = envStatusText[stateName] || stateName;
  status.className = stateName;
  const isComplete = stateName === "passed" || stateName === "installed_verified" || stateName === "skipped";
  const isRunning = stateName === "queued" || stateName === "downloading" || stateName === "installing" || stateName === "repairing" || stateName === "verifying";
  row.classList.toggle("needs-action", stateName === "repair" || stateName === "install" || stateName === "manual");
  row.classList.toggle("fixed", isComplete);

  const mark = row.querySelector(".check-mark");
  if (isComplete) {
    mark.style.background = "#eafaf2";
    mark.style.color = "#057149";
  } else if (stateName === "repair" || stateName === "install") {
    mark.style.background = "#fff4ed";
    mark.style.color = "#bf5a2c";
  } else if (isRunning) {
    mark.style.background = "#edf3ff";
    mark.style.color = "#1450c8";
  } else {
    mark.style.background = "#f1f4f8";
    mark.style.color = "#5d6066";
  }

  const existing = row.querySelector(".check-action");
  if (existing) existing.remove();

  if (stateName === "repair" || stateName === "install" || stateName === "manual") {
    const action = document.createElement("button");
    action.className = "check-action";
    action.type = "button";
    action.textContent = "安装";
    action.addEventListener("click", () => repairEnvironment([row]));
    row.appendChild(action);
  }

  if (detail) {
    const detailNode = row.querySelector(".check-detail");
    if (detailNode) detailNode.textContent = detail;
  }

  const verifyNode = row.querySelector(".check-verify");
  if (verifyNode) {
    const verifyText = verifyResultText(verifyResult);
    verifyNode.textContent = verifyText;
    verifyNode.hidden = !verifyText;
    verifyNode.classList.toggle("failed", verifyResult?.ok === false);
  }
  refreshReadyScore();
}

function getRowsNeedingRepair() {
  const itemById = new Map((state.envItems || []).map((item) => [item.id, item]));
  return $$("[data-check]").filter((row) => {
    const item = itemById.get(row.dataset.check);
    if (item?.required === false) return false;
    const status = row.querySelector("em").className;
    return status === "repair" || status === "install" || status === "manual" || status === "failed";
  });
}

function summarizeEnvRows(results = []) {
  const terminalStates = new Set(["passed", "installed_verified", "skipped"]);
  const repairStates = new Set(["repair", "install", "manual", "failed"]);
  const requiredResults = results.filter((item) => item.required !== false);
  const summary = {
    total: results.length,
    requiredTotal: requiredResults.length,
    optionalTotal: results.length - requiredResults.length,
    passedCount: 0,
    requiredPassedCount: 0,
    optionalPassedCount: 0,
    missingCount: 0,
    repairCount: 0,
    manualCount: 0,
    failedCount: 0,
    ready: false,
    blockingIds: [],
    blockingItems: [],
  };
  results.forEach((item) => {
    const required = item.required !== false;
    if (terminalStates.has(item.state)) {
      summary.passedCount += 1;
      if (required) summary.requiredPassedCount += 1;
      else summary.optionalPassedCount += 1;
    }
    if (item.state === "install") summary.missingCount += 1;
    if (item.state === "repair") summary.repairCount += 1;
    if (item.state === "manual") summary.manualCount += 1;
    if (item.state === "failed") summary.failedCount += 1;
    if (required && repairStates.has(item.state)) {
      summary.blockingIds.push(item.id);
      summary.blockingItems.push({
        id: item.id,
        name: item.name || item.id,
        state: item.state,
        detail: item.detail || "",
      });
    }
  });
  summary.ready = summary.requiredTotal > 0 &&
    summary.requiredPassedCount === summary.requiredTotal &&
    summary.blockingIds.length === 0;
  return summary;
}

function isEnvSummaryReady(summary) {
  return Boolean(summary && summary.ready === true && Array.isArray(summary.blockingIds) && summary.blockingIds.length === 0);
}

function ensureEnvironmentManifestLoaded() {
  if (!state.envManifestLoadFailed) return true;
  $("#globalStatus").textContent = "环境服务未启动";
  $("#globalStatus").className = "state-chip";
  showToast("桌面环境服务未启动，无法检测或一键安装");
  return false;
}

async function requestEnvCheck() {
  try {
    const response = await sidecarFetch("/api/env/check", { cache: "no-store" });
    if (!response.ok) throw new Error("环境检测服务不可用");
    return response.json();
  } catch (error) {
    if (canUseLocalInstallFallback()) {
      return { summary: summarizeEnvRows(desktopEnvFallback), results: desktopEnvFallback };
    }
    throw error;
  }
}

async function requestEnvManifest() {
  const response = await sidecarFetch("/api/env/manifest", { cache: "no-store" });
  if (!response.ok) throw new Error("环境清单服务不可用");
  return response.json();
}

async function requestToolLaunch(tool) {
  const response = await sidecarFetch("/api/tools/launch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ toolId: tool.id }),
    timeoutMs: 20000,
  });
  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    throw new Error(payload.detail || payload.error || `${tool.name} 启动失败`);
  }
  return payload;
}

async function requestEnvInstallPreflight(ids) {
  const response = await sidecarFetch("/api/env/install/preflight", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  if (!response.ok) throw new Error("一键安装预检服务不可用");
  return response.json();
}

function installRequestPayload(ids) {
  const bootstrap = state.desktopBootstrap || {};
  const sidecar = bootstrap.sidecar || {};
  const mode = bootstrap.installMode || sidecar.installMode || "dry-run";
  const payload = { ids };

  if (mode === "download-only" && bootstrap.downloadOnlyEnabled === true) {
    payload.mode = "download-only";
    payload.downloadEnabled = bootstrap.downloadOnlyDownloadEnabled === true;
  }

  if (mode === "real-install" && bootstrap.realInstallEnabled === true) {
    payload.mode = "real-install";
    payload.realInstall = true;
    payload.authorizationPreview = true;
    payload.userAuthorized = true;
    payload.executorEnabled = true;
    payload.desktopOneClick = true;
    payload.origin = "desktop-env-one-click";
  }

  return payload;
}

async function loadEnvironmentManifest() {
  state.envManifestLoadFailed = false;
  if (canUseLocalInstallFallback()) {
    renderEnvChecks(desktopEnvFallback);
  }
  await waitForDesktopSidecarConfig();
  try {
    const payload = await requestEnvManifest();
    const manifestItems = payload.manifest?.items || [];
    if (!manifestItems.length) throw new Error("环境清单为空");
    state.envManifest = payload.manifest;
    renderEnvChecks(manifestItems);
  } catch (error) {
    state.envManifest = null;
    if (canUseLocalInstallFallback()) {
      renderEnvChecks(desktopEnvFallback);
      return;
    }
    state.envManifestLoadFailed = true;
    renderEnvChecks(desktopEnvFallback);
    $("#globalStatus").textContent = "环境服务未启动";
    $("#globalStatus").className = "state-chip";
    showToast("桌面环境服务未启动，无法读取环境清单");
  }
}

async function requestEnvRepair(ids) {
  try {
    const response = await sidecarFetch("/api/env/install", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(installRequestPayload(ids)),
    });
    if (!response.ok) return readActiveJobConflict(response, "一键安装服务不可用");
    return response.json();
  } catch (error) {
    if (!canUseLocalInstallFallback()) throw error;
    const results = desktopEnvFallback.map((item) => (
      ids.includes(item.id)
        ? { ...item, state: "passed", detail: `${item.id} 已完成开发版模拟安装，真实安装将在 sidecar 接入后启用` }
        : item
    ));
    return {
      summary: summarizeEnvRows(results),
      results,
    };
  }
}

async function readActiveJobConflict(response, fallbackMessage) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (response.status === 409 && payload?.activeJob) {
    return {
      ...payload,
      conflict: true,
      job: payload.activeJob,
    };
  }
  throw new Error(payload?.error || fallbackMessage);
}

async function requestEnvJob(jobId) {
  const response = await sidecarFetch(`/api/env/jobs/${jobId}`, { cache: "no-store", timeoutMs: 15000 });
  if (!response.ok) throw new Error("安装任务状态不可用");
  return response.json();
}

async function requestLatestEnvJobs() {
  const response = await sidecarFetch("/api/env/jobs/latest", { cache: "no-store" });
  if (!response.ok) throw new Error("最近安装任务不可用");
  return response.json();
}

async function requestResumeEnvJob(runId) {
  const response = await sidecarFetch(`/api/env/jobs/${encodeURIComponent(runId)}/resume`, { method: "POST" });
  if (!response.ok) return readActiveJobConflict(response, "继续修复服务不可用");
  return response.json();
}

async function requestDiagnosticsExport() {
  const response = await sidecarFetch("/api/diagnostics/export", { method: "POST" });
  if (!response.ok) throw new Error("诊断报告服务不可用");
  return response.json();
}

function applyEnvResults(results) {
  const knownIds = new Set($$("[data-check]").map((row) => row.dataset.check));
  if (results.some((item) => item?.id && !knownIds.has(item.id))) {
    renderEnvChecks(results, { useItemState: true });
  }
  const resultMap = new Map(results.map((item) => [item.id, item]));
  const rows = $$("[data-check]");
  rows.forEach((row) => {
    const result = resultMap.get(row.dataset.check);
    if (!result) return;
    setCheckRowState(row, result.state, result.detail, result.verifyResult);
  });
  refreshReadyScore();
  syncEnvironmentReadyFromRows();
}

async function runCheck() {
  if (state.envCheckRunning || state.envInstallRunning) return;
  if (!ensureEnvironmentManifestLoaded()) return;
  state.envCheckRunning = true;
  const rows = $$("[data-check]");
  $("#runCheck").disabled = true;
  $("#runCheck").textContent = "检测中";
  $("#autoRepair").hidden = true;
  $("#globalStatus").textContent = "正在检测";
  $("#globalStatus").className = "state-chip";

  rows.forEach((row, index) => {
    setCheckRowState(row, "checking");
  });

  let payload = null;
  try {
    payload = await requestEnvCheck();
    applyEnvResults(payload.results);
  } catch (error) {
    $("#globalStatus").textContent = "检测服务未启动";
    $("#globalStatus").className = "state-chip";
    showToast(`${error.message}，桌面版后续会改由 env-sidecar 接管`);
    return;
  } finally {
    state.envCheckRunning = false;
    $("#runCheck").disabled = false;
    $("#runCheck").textContent = "重新检测";
  }

  await refreshLatestInstallRun();
  if (!isEnvSummaryReady(payload?.summary)) {
    $("#autoRepair").hidden = false;
    $("#globalStatus").textContent = "发现缺失环境";
    $("#globalStatus").className = "state-chip";
    showToast("发现缺失环境，请点击一键安装");
    return;
  }

  finishEnvironmentReady();
}

function scheduleInitialEnvironmentCheck() {
  if (state.envAutoCheckStarted) return;
  state.envAutoCheckStarted = true;
  window.setTimeout(() => {
    if (document.body.dataset.view === "env" && !state.checked && !state.envManifestLoadFailed) {
      runCheck();
    }
  }, 180);
}

async function repairEnvironment(targetRows = getRowsNeedingRepair()) {
  if (state.envInstallRunning || state.envCheckRunning) return;
  if (!ensureEnvironmentManifestLoaded()) return;
  if (!targetRows.length) {
    finishEnvironmentReady();
    return;
  }

  state.envInstallRunning = true;
  $("#autoRepair").disabled = true;
  $("#runCheck").disabled = true;
  $("#autoRepair").textContent = "一键安装中";
  $("#globalStatus").textContent = "正在一键安装";
  $("#globalStatus").className = "state-chip running";
  const originalRowStates = targetRows.map((row) => ({
    row,
    stateName: row.querySelector("em").className,
    detail: row.querySelector(".check-detail")?.textContent || "",
  }));
  targetRows.forEach((row) => {
    const originalState = row.querySelector("em").className;
    setCheckRowState(row, originalState === "install" ? "installing" : "repairing");
  });

  let installFailed = false;
  let installJobStarted = false;
  try {
    const ids = targetRows.map((row) => row.dataset.check);
    if (!canUseLocalInstallFallback()) {
      $("#installPanel").hidden = false;
      $("#installTitle").textContent = "正在进行一键安装预检";
      $("#installSubtitle").textContent = "软件会先确认缺失项、依赖顺序和国内源优先方案";
      $("#installPercent").textContent = "0%";
      $("#installProgressBar").style.width = "0%";
      $("#installLog").textContent = "";
      const preflightPayload = await requestEnvInstallPreflight(ids);
      renderInstallPreflight(preflightPayload.preflight);
    }
    const payload = await requestEnvRepair(ids);
    if (payload.job) {
      if (payload.conflict && payload.activeJob) {
        showToast("已有安装任务正在运行，继续显示当前安装进度");
      }
      installJobStarted = true;
      await trackInstallJob(payload.job);
    } else {
      applyEnvResults(payload.results);
    }
  } catch (error) {
    installFailed = true;
    if (!installJobStarted) {
      originalRowStates.forEach((entry) => {
        setCheckRowState(entry.row, entry.stateName, entry.detail);
      });
    }
    showToast(`${error.message}，安装没有执行`);
  } finally {
    state.envInstallRunning = false;
    $("#autoRepair").disabled = false;
    $("#runCheck").disabled = false;
    $("#autoRepair").textContent = "一键安装";
  }

  if (installFailed) {
    await refreshLatestInstallRun();
    $("#autoRepair").hidden = false;
    $("#globalStatus").textContent = "安装或复检失败";
    $("#globalStatus").className = "state-chip";
    showToast("安装未完成，可点击继续修复或重新检测");
    return;
  }

  if (getRowsNeedingRepair().length) {
    $("#autoRepair").hidden = false;
    $("#globalStatus").textContent = "仍需处理";
    $("#globalStatus").className = "state-chip";
    showToast("仍有环境项未完成，请查看具体提示");
    return;
  }

  $("#autoRepair").hidden = true;
  await refreshLatestInstallRun();
  finishEnvironmentReady();
}

async function trackInstallJob(initialJob) {
  let job = initialJob;
  const startedAt = Date.now();
  let lastProgressKey = "";
  let lastProgressAt = startedAt;
  const maxPollMs = 90 * 60 * 1000;
  const noProgressMs = 8 * 60 * 1000;
  updateInstallPanel(job);
  mergeJobResults(job.results || job.items || []);

  while (job.status === "queued" || job.status === "running") {
    await new Promise((resolve) => window.setTimeout(resolve, 420));
    const payload = await requestEnvJob(job.id);
    job = payload.job;
    updateInstallPanel(job);
    mergeJobResults(job.results || job.items || []);
    const progressKey = [
      job.status || "",
      job.progress || 0,
      job.updatedAt || "",
      job.currentItem || "",
      job.currentItemName || "",
      Array.isArray(job.events) ? job.events.length : 0,
    ].join("|");
    if (progressKey !== lastProgressKey) {
      lastProgressKey = progressKey;
      lastProgressAt = Date.now();
    }
    const now = Date.now();
    if (now - startedAt > maxPollMs) {
      throw new Error("安装任务运行时间过长，已停止等待；请重新检测或再次一键安装");
    }
    if (now - lastProgressAt > noProgressMs) {
      throw new Error("安装任务长时间没有进展，已停止等待；请重新检测或再次一键安装");
    }
  }

  if (job.status === "failed") {
    throw new Error(job.error || "安装任务失败");
  }

  const finalResults = (job.results || []).map((item) => (
    terminalEnvStates.has(item.state) && item.downloadOnly !== true && item.state !== "downloaded_verified"
      ? { ...item, state: "passed" }
      : item
  ));
  mergeJobResults(finalResults);
  if (job.completionCheck?.results) {
    applyEnvResults(job.completionCheck.results);
  }

  $("#globalStatus").textContent = "安装完成，正在复检";
  $("#globalStatus").className = "state-chip running";

  try {
    const payload = await requestEnvCheck();
    applyEnvResults(payload.results);
    if (!isEnvSummaryReady(payload.summary)) {
      $("#installTitle").textContent = "安装后复检仍有缺失";
      $("#installSubtitle").textContent = "请查看未通过项，可再次一键安装或导出诊断报告";
      showToast("安装后已重新检测，仍有环境项未通过");
      return false;
    }
  } catch (error) {
    throw new Error(`安装完成，但重新检测失败：${error.message}`);
  }

  $("#installTitle").textContent = "安装后复检通过";
  $("#installSubtitle").textContent = "全部环境项已通过，可以进入登录和后续工具页面";
  return true;
}

function recoveryAvailabilityForRun(run) {
  return run?.recoveryAvailability || run?.recovery || null;
}

function recoveryTargetIds(run) {
  const recovery = recoveryAvailabilityForRun(run);
  if (!recovery) return null;
  if (recovery.available !== true) return [];
  const targetIds = Array.isArray(run?.recoveryAvailability?.targetIds)
    ? run.recoveryAvailability.targetIds
    : (Array.isArray(run?.recovery?.targetIds) ? run.recovery.targetIds : []);
  return targetIds.filter(Boolean);
}

function itemsForRecoveryTargets(run, targetIds) {
  const itemById = new Map((run?.items || []).filter((item) => item?.id).map((item) => [item.id, item]));
  return targetIds.map((id) => itemById.get(id) || { id, name: id, state: "repair" });
}

function resumableItems(run) {
  const targetIds = recoveryTargetIds(run);
  if (targetIds) return itemsForRecoveryTargets(run, targetIds);
  const repairStates = new Set(["failed", "install", "repair", "manual", "queued", "downloading", "installing", "verifying"]);
  return (run?.items || []).filter((item) => repairStates.has(item.state));
}

function renderLatestInstallRun(run) {
  const panel = $("#resumePanel");
  const button = $("#resumeInstall");
  const summary = $("#resumeSummary");
  const itemsWrap = $("#resumeItems");
  if (!panel || !button || !summary) return;

  if (!run) {
    panel.hidden = true;
    if (itemsWrap) {
      itemsWrap.hidden = true;
      itemsWrap.textContent = "";
    }
    state.latestInstallRun = null;
    return;
  }

  if (areRequiredEnvRowsReady()) {
    panel.hidden = true;
    if (itemsWrap) {
      itemsWrap.hidden = true;
      itemsWrap.textContent = "";
    }
    state.latestInstallRun = null;
    return;
  }

  const repairItems = resumableItems(run);
  const timeText = run.updatedAt ? new Date(run.updatedAt).toLocaleString() : "时间未知";
  panel.hidden = false;
  state.latestInstallRun = run;
  summary.textContent = repairItems.length
    ? `${timeText} 有 ${repairItems.length} 项可以继续修复`
    : `${timeText} 上次任务状态：${run.status || "未知"}`;
  if (itemsWrap) {
    itemsWrap.textContent = "";
    itemsWrap.hidden = repairItems.length === 0;
    repairItems.forEach((item) => {
      const tag = document.createElement("span");
      tag.textContent = `${item.name || item.id} · ${envStatusText[item.state] || item.state}`;
      itemsWrap.appendChild(tag);
    });
  }
  button.hidden = repairItems.length === 0;
  button.disabled = repairItems.length === 0;
  if (repairItems.length) {
    renderResumeResultList(run, repairItems);
  }
}

async function refreshLatestInstallRun() {
  if (canUseLocalInstallFallback()) return;
  try {
    const payload = await requestLatestEnvJobs();
    renderLatestInstallRun(payload.runs?.[0] || null);
  } catch {
    renderLatestInstallRun(null);
  }
}

async function resumeLatestInstall() {
  const run = state.latestInstallRun;
  if (!run?.runId) {
    showToast("没有可继续修复的安装任务");
    return;
  }

  const button = $("#resumeInstall");
  if (button) {
    button.disabled = true;
    button.textContent = "继续中";
  }

  try {
    const payload = await requestResumeEnvJob(run.runId);
    if (payload.job) {
      if (payload.conflict && payload.activeJob) {
        showToast("已有安装任务正在运行，继续显示当前安装进度");
      }
      await trackInstallJob(payload.job);
      await refreshLatestInstallRun();
      $("#autoRepair").hidden = getRowsNeedingRepair().length === 0;
      return;
    }
    showToast("没有需要继续修复的环境项");
  } catch (error) {
    showToast(`${error.message}，请重新检测或导出诊断报告`);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "继续修复";
    }
  }
}

function finishEnvironmentReady() {
  if (!markEnvironmentReady({ toast: true })) return false;
  state.pendingView = state.pendingView || "api";
  window.setTimeout(() => {
    setView("env");
    openLogin(state.pendingView || "api");
  }, 650);
  return true;
}

async function exportDiagnostics() {
  const button = $("#exportDiagnostics");
  const output = $("#diagnosticsPath");
  if (button) {
    button.disabled = true;
    button.textContent = "导出中";
  }

  try {
    const payload = await requestDiagnosticsExport();
    const location = payload.filePath || payload.fileName || "诊断报告已生成";
    if (output) {
      output.hidden = false;
      output.textContent = location;
    }
    showToast(`诊断报告已导出：${location}`);
  } catch (error) {
    showToast(`${error.message}，请先启动桌面 sidecar 服务`);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "导出诊断报告";
    }
  }
}

function enableLine(lineId) {
  if (!requireLogin("api")) return;

  const line = getLine(lineId);
  if (!line || line.selectable === false) return;

  setActiveLine(line.scope, line.id);
  tools
    .filter((tool) => tool.lineScope === line.scope)
    .forEach((tool) => {
      state.runningTools[tool.id] = false;
    });

  renderDynamicUi();
  bindDynamicActions();

  const lineName = line.name;
  $("#launcherHint").textContent = `当前 ${line.scope === "claude" ? "Claude" : line.scope} 线路：${lineName}`;
  $("#accountLine").textContent = line.scope === "claude" ? lineName : $("#accountLine").textContent;
  $("#globalStatus").textContent = "线路已启用";
  $("#globalStatus").className = "state-chip good";

  showToast(`${lineName} 已启用，返回启动台`);
  window.setTimeout(() => setView("launcher"), 520);
}

async function startLaunchableTool(tool) {
  if (!requireLogin("api")) return;

  if (tool.requiresApi && !getToolLine(tool)) {
    showToast(`先设置 ${tool.name} API，设置完成后就能启动`);
    openApiSettings(tool.apiTarget);
    return;
  }

  if (state.launchingTools[tool.id]) return;

  state.runningTools[tool.id] = false;
  state.launchingTools[tool.id] = true;
  renderDynamicUi();
  bindDynamicActions();
  $("#globalStatus").textContent = `${tool.name} 启动中`;
  $("#globalStatus").className = "state-chip running";

  try {
    const launch = await requestToolLaunch(tool);
    state.launchingTools[tool.id] = false;
    state.runningTools[tool.id] = true;
    renderDynamicUi();
    bindDynamicActions();
    const version = launch.preflight?.output ? `（${launch.preflight.output}）` : "";
    $("#launcherHint").textContent = `${tool.name} 已打开真实终端窗口${version}。需要切换线路时回到 API 线路页。`;
    $("#globalStatus").textContent = `${tool.name} 运行中`;
    $("#globalStatus").className = "state-chip running";
    showToast(`${tool.name} 已真实启动`);
  } catch (error) {
    state.launchingTools[tool.id] = false;
    state.runningTools[tool.id] = false;
    renderDynamicUi();
    bindDynamicActions();
    $("#launcherHint").textContent = `${tool.name} 启动失败：${error.message}`;
    $("#globalStatus").textContent = `${tool.name} 启动失败`;
    $("#globalStatus").className = "state-chip";
    showToast(`${tool.name} 启动失败：${error.message}`);
  }
}

function startTool(toolId) {
  const tool = findTool(toolId);
  if (!tool) return;

  if (!tool.available) {
    if (tool.requiresApi) {
      showToast(`先设置 ${tool.name} API，设置完成后就能启动`);
      openApiSettings(tool.apiTarget);
    } else {
      showToast(`${tool.name} 启动入口已保留，后续接入真实命令`);
    }
    return;
  }

  startLaunchableTool(tool);
}

async function init() {
  state.desktopBootstrap = await window.desktopBridge?.getBootstrap?.();
  await loadEnvironmentManifest();
  renderDynamicUi();
  bindDynamicActions();
  restoreSession();
  if (state.desktopBootstrap?.environmentFirst) {
    setView(state.desktopBootstrap.defaultView || "env");
  }
  scheduleInitialEnvironmentCheck();

  $$(".rail-item").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });

  $$("[data-view-jump]").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.viewJump));
  });

  $$("[data-api-tab]").forEach((button) => {
    button.addEventListener("click", () => setApiTab(button.dataset.apiTab));
  });

  $("#runCheck").addEventListener("click", runCheck);
  $("#autoRepair").addEventListener("click", () => repairEnvironment());
  $("#skipToLogin").addEventListener("click", () => openLogin("api"));
  $("#exportDiagnostics")?.addEventListener("click", exportDiagnostics);
  $("#resumeInstall")?.addEventListener("click", resumeLatestInstall);
  $("#openLogin").addEventListener("click", () => (state.loggedIn ? setView("account") : openLogin("api")));
  $("#railAccount").addEventListener("click", () => (state.loggedIn ? setView("account") : openLogin("account")));
  $("#accountLogin").addEventListener("click", () => openLogin("account"));
  $("#closeLogin").addEventListener("click", closeLogin);
  $("#loginMode").addEventListener("click", () => setAuthMode("login"));
  $("#registerMode").addEventListener("click", () => setAuthMode("register"));
  $("#loginSubmit").addEventListener("click", submitLogin);
  $$("#loginName, #loginPassword, #registerConfirmPassword").forEach((input) => {
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") submitLogin();
    });
  });
  $("#registerDisplayName").addEventListener("keydown", (event) => {
    if (event.key === "Enter") submitLogin();
  });
  $("#savedLogin").addEventListener("click", () => {
    const remembered = getRememberedAccount();
    if (remembered) finishLogin(remembered);
  });
  $("#demoLogin").addEventListener("click", demoLogin);
  $("#forgotPassword").addEventListener("click", () => {
    setLoginError("当前版本先联系管理员重置密码，后续会接入短信/邮箱找回。");
  });
  $("#logoutButton").addEventListener("click", logout);
  $("#accountLogout").addEventListener("click", logout);
  $("#refreshAccount").addEventListener("click", () => {
    if (!requireLogin("account")) return;
    showToast("账户数据已刷新");
  });
  $("#customLine").addEventListener("click", () => {
    $("#customNotice").hidden = false;
    showToast("自定义 API 入口已保留，后续可接真实配置");
  });

  $("#loginModal").addEventListener("click", (event) => {
    if (event.target.id === "loginModal") closeLogin();
  });

  refreshLatestInstallRun();
}

init();
document.body.dataset.view = "env";
