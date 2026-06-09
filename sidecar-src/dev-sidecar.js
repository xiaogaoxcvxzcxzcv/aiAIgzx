const http = require("node:http");
const https = require("node:https");
const { createServer } = http;
const { spawn } = require("node:child_process");
const { createHash, randomUUID } = require("node:crypto");
const { homedir } = require("node:os");
const { basename, delimiter, extname, isAbsolute, join, normalize, relative, resolve } = require("node:path");
const { createWriteStream, existsSync, readFileSync, statSync } = require("node:fs");
const { cp, mkdir, open, readdir, readFile, rename, writeFile, appendFile, unlink } = require("node:fs/promises");
const { pipeline } = require("node:stream/promises");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
};

const REAL_INSTALL_EXECUTOR_IMPLEMENTED = true;
const REAL_HTTP_DOWNLOAD_IMPLEMENTED = true;
const REAL_INSTALL_AUTHORIZATION_TICKET_TTL_MS = 15 * 60 * 1000;
const REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN = "desktop-env-one-click";
const ACTIVE_INSTALL_JOB_STALE_MS = 45 * 60 * 1000;
const LAUNCHABLE_TOOL_SPECS = {
  claude: {
    id: "claude",
    name: "Claude Code",
    command: "claude",
    verifyArgs: ["--version"],
    title: "AI Code Hub - Claude Code",
  },
  codex: {
    id: "codex",
    name: "Codex",
    command: "codex",
    verifyArgs: ["--version"],
    title: "AI Code Hub - Codex",
  },
};

function errorMessage(error, fallback = "unknown-error") {
  return error && typeof error.message === "string" && error.message
    ? error.message
    : String(error || fallback);
}

function isFile(filePath) {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function isDirectory(filePath) {
  try {
    return statSync(filePath).isDirectory();
  } catch {
    return false;
  }
}

function manifestRealInstallEnabledForStartup(ctx = {}) {
  try {
    const manifest = JSON.parse(readFileSync(ctx.manifestPath, "utf8"));
    return manifest.realInstallEnabled === true;
  } catch {
    return false;
  }
}

function resolveWindowsCommand(command) {
  if (process.platform !== "win32" || !command) return command;
  if (isAbsolute(command) && existsSync(command)) return command;
  if (/[\\/]/.test(command) && existsSync(command)) return command;

  const pathDirs = (process.env.PATH || "").split(delimiter).filter(Boolean);
  const rawExts = (process.env.PATHEXT || ".EXE;.CMD;.BAT;.COM")
    .split(";")
    .map((ext) => ext.toLowerCase());
  const extPriority = [".exe", ".cmd", ".bat", ".com", ...rawExts]
    .filter((ext, index, all) => ext && all.indexOf(ext) === index);
  const hasExt = Boolean(extname(command));

  for (const dir of pathDirs) {
    const candidates = hasExt
      ? [join(dir, command)]
      : extPriority.map((ext) => join(dir, `${command}${ext}`));
    for (const candidate of candidates) {
      if (isFile(candidate)) return candidate;
    }
  }

  return command;
}

function quoteCmdArg(value) {
  return `"${String(value).replace(/"/g, '\\"')}"`;
}

function buildSpawnInvocation(command, args) {
  const resolvedCommand = resolveWindowsCommand(command);
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(resolvedCommand || "")) {
    return {
      command: process.env.ComSpec || "cmd.exe",
      args: ["/d", "/c", ["call", quoteCmdArg(resolvedCommand), ...args.map(quoteCmdArg)].join(" ")],
      windowsVerbatimArguments: true,
    };
  }
  return { command: resolvedCommand, args, windowsVerbatimArguments: false };
}

function normalizeLaunchableToolId(toolId) {
  return String(toolId || "").trim().toLowerCase();
}

function launchableToolSpec(toolId) {
  return LAUNCHABLE_TOOL_SPECS[normalizeLaunchableToolId(toolId)] || null;
}

function buildLaunchableToolTerminalInvocation(toolId, options = {}) {
  const spec = launchableToolSpec(toolId);
  if (!spec) {
    return {
      allowed: false,
      error: "unsupported-tool",
      supportedToolIds: Object.keys(LAUNCHABLE_TOOL_SPECS),
    };
  }

  const platform = options.platform || process.platform;
  const cwd = options.cwd || options.userHome || homedir() || options.root || process.cwd();
  if (platform !== "win32") {
    return {
      allowed: false,
      toolId: spec.id,
      name: spec.name,
      error: "unsupported-platform",
      platform,
      message: "Tool launch is currently implemented for Windows desktop terminals.",
    };
  }

  const comSpec = options.comSpec || process.env.ComSpec || "cmd.exe";
  return {
    allowed: true,
    mode: "windows-terminal-cmd",
    toolId: spec.id,
    name: spec.name,
    command: comSpec,
    args: ["/d", "/c", "start", spec.title, comSpec, "/d", "/k", spec.command],
    cwd,
    shell: false,
    detached: true,
    windowsHide: false,
    windowsVerbatimArguments: false,
    preflight: {
      command: comSpec,
      args: ["/d", "/c", spec.command, ...spec.verifyArgs],
      windowsHide: true,
      windowsVerbatimArguments: false,
    },
  };
}

function createDevSidecar(options = {}) {
  const root = resolve(options.root || process.env.AI_TOOLBOX_APP_ROOT || join(__dirname, ".."));
  const host = options.host || process.env.HOST || "127.0.0.1";
  const port = Number(options.port ?? process.env.PORT ?? 18777);
  const manifestPath = resolve(options.manifestPath || process.env.AI_TOOLBOX_MANIFEST_PATH || join(root, "env", "manifest.json"));
  const staticRoot = options.staticRoot || root;
  const serveStaticFiles = options.serveStatic !== false;
  const token = options.token || process.env.AI_TOOLBOX_SIDECAR_TOKEN || "";
  const runtimeDir = options.runtimeDir || process.env.AI_TOOLBOX_RUNTIME_DIR || defaultRuntimeDir(root);
  const diagnosticsDir = join(runtimeDir, "diagnostics");
  const installRunsDir = join(runtimeDir, "install-runs");
  const logPath = join(runtimeDir, "app.log");

  const ctx = {
    root,
    host,
    port,
    manifestPath,
    staticRoot,
    serveStaticFiles,
    token,
    runtimeDir,
    diagnosticsDir,
    installRunsDir,
    logPath,
    jobs: new Map(),
    logs: [],
  };

  const server = createServer((request, response) => {
    routeRequest(ctx, request, response).catch((error) => {
      sendJson(response, 500, { ok: false, error: error.message });
    });
  });

  return {
    ctx,
    server,
    listen(callback) {
      return server.listen(port, host, callback);
    },
    close(callback) {
      return server.close(callback);
    },
    loadManifest: () => loadManifest(ctx),
    checkAll: () => checkAll(ctx),
    snapshotJobs: () => Array.from(ctx.jobs.values()).map(jobSnapshot),
    latestLogs: () => ctx.logs.slice(-80),
  };
}

function defaultRuntimeDir(root) {
  if (process.platform === "win32") {
    const appData = process.env.APPDATA || process.env.LOCALAPPDATA;
    if (appData) return join(appData, "AI工具箱");
  }

  const home = homedir();
  if (home) return join(home, ".ai-toolbox");
  return join(root, "runtime");
}

function rememberLog(ctx, message, data = {}) {
  const entry = {
    time: new Date().toISOString(),
    message,
    ...data,
  };
  ctx.logs.push(entry);
  if (ctx.logs.length > 300) ctx.logs.shift();
  writeLogFile(ctx, entry);
  return entry;
}

function writeLogFile(ctx, entry) {
  mkdir(ctx.runtimeDir, { recursive: true })
    .then(() => appendFile(ctx.logPath, `${JSON.stringify(entry)}\n`, "utf8"))
    .catch(() => {
      // File logging is best-effort in the development sidecar.
    });
}

function jobFilePath(ctx, job) {
  return join(ctx.installRunsDir, `${job.runId || job.id}.json`);
}

async function persistJobSnapshot(ctx, job) {
  try {
    await mkdir(ctx.installRunsDir, { recursive: true });
    await writeFile(jobFilePath(ctx, job), JSON.stringify(jobSnapshot(job), null, 2), "utf8");
  } catch {
    // Persisting install run snapshots is best-effort in the development sidecar.
  }
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...corsHeaders(),
  });
  response.end(JSON.stringify(payload));
}

function corsHeaders() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type,x-ai-toolbox-token,authorization",
    "access-control-max-age": "600",
  };
}

function handleCorsPreflight(response) {
  response.writeHead(204, corsHeaders());
  response.end();
}

function isWriteOrPrivateRoute(request, pathname) {
  if (request.method !== "GET") return true;
  return (
    /^\/api\/env\/jobs\/[^/]+$/.test(pathname) ||
    /^\/env\/jobs\/[^/]+$/.test(pathname) ||
    pathname === "/logs/latest" ||
    pathname === "/api/logs/latest"
  );
}

function isAuthorized(ctx, request, pathname) {
  if (!ctx.token) return true;
  if (!isWriteOrPrivateRoute(request, pathname)) return true;
  const provided = request.headers["x-ai-toolbox-token"] || request.headers.authorization?.replace(/^Bearer\s+/i, "");
  return provided === ctx.token;
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
  }
  if (!body.trim()) return {};
  return JSON.parse(body);
}

async function loadManifest(ctx) {
  const manifest = JSON.parse(await readFile(ctx.manifestPath, "utf8"));
  const items = [...(manifest.items || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  return { ...manifest, items };
}

function splitCommand(command) {
  if (!command) return [];
  const parts = command.match(/"[^"]+"|'[^']+'|\S+/g) || [];
  return parts.map((part) => part.replace(/^["']|["']$/g, ""));
}

function isMissingCommand(output = "") {
  return /not recognized|not found|enoent|无法将|不是内部或外部命令|找不到/i.test(output);
}

function extractVersion(output = "", pattern) {
  if (!pattern) return "";
  try {
    const match = output.match(new RegExp(pattern));
    return match?.[1] || "";
  } catch {
    return "";
  }
}

function parseVersion(version = "") {
  return (String(version).match(/\d+/g) || [])
    .map((part) => Number.parseInt(part, 10))
    .filter((part) => Number.isFinite(part));
}

function compareVersions(current = "", minimum = "") {
  const currentParts = parseVersion(current);
  const minimumParts = parseVersion(minimum);
  const length = Math.max(currentParts.length, minimumParts.length);
  for (let index = 0; index < length; index += 1) {
    const currentPart = currentParts[index] || 0;
    const minimumPart = minimumParts[index] || 0;
    if (currentPart > minimumPart) return 1;
    if (currentPart < minimumPart) return -1;
  }
  return 0;
}

function versionRequirementStatus(item, version) {
  if (!item.minimumVersion) {
    return { ok: true, reason: "no-minimum-version" };
  }
  if (!version) {
    return {
      ok: false,
      reason: "version-not-detected",
      detail: `${item.name} 已检测到命令，但未识别版本号；最低要求 ${item.minimumVersion}，需要重新检测或修复`,
    };
  }
  if (compareVersions(version, item.minimumVersion) < 0) {
    return {
      ok: false,
      reason: "version-too-low",
      detail: `${item.name} 当前版本 ${version} 低于最低要求 ${item.minimumVersion}，需要升级`,
    };
  }
  return { ok: true, reason: "version-ok" };
}

function commandForItem(item) {
  const detect = item.detect || {};
  if (detect.command) {
    const [command, ...args] = splitCommand(detect.command);
    return { command, args };
  }
  return null;
}

function commandsForItem(item) {
  const detect = item.detect || {};
  const entries = Array.isArray(detect.commands) && detect.commands.length
    ? detect.commands
    : [detect.command].filter(Boolean);
  return entries
    .map((entry) => {
      const [command, ...args] = splitCommand(entry);
      return command ? { command, args } : null;
    })
    .filter(Boolean);
}

function installPlanForItem(manifest, item) {
  const install = item.install || {};
  const primarySource = manifest.defaultSource || "domestic";
  const fallbackSource = manifest.fallbackSource || "global";
  const domestic = install[primarySource] || install.domestic || {};
  const global = install[fallbackSource] || install.global || {};
  const recovery = item.recovery || {};
  const validation = installValidationForItem(item, domestic, global);
  const primaryAction = installActionForSource(domestic);
  const fallbackAction = installActionForSource(global);
  const sourceAttempts = buildSourceAttempts({
    primarySource,
    fallbackSource,
    domestic,
    global,
    validation,
    manifest,
  });
  return {
    source: primarySource,
    fallbackSource,
    action: primaryAction,
    fallbackAction,
    sourceAttempts,
    domestic,
    global,
    recovery,
    validation,
    timeoutMs: domestic.timeoutMs || manifest.defaults?.installTimeoutMs || 900000,
  };
}

function installActionForSource(source = {}) {
  if (source.type === "npm") return npmInstallAction(source);
  if (source.type === "bundled-with-node") return "随 Node.js 一起安装并校验";
  if (source.type === "manual") return manualInstallAction(source);
  return downloadInstallAction(source);
}

function npmInstallAction(source) {
  const version = source.packageVersion ? `@${source.packageVersion}` : "";
  const versionHint = source.packageVersion ? "" : "（真实安装前需锁定版本）";
  return `npm install -g ${source.package}${version} --registry=${source.registry}${versionHint}`;
}

function manualInstallAction(source = {}) {
  const url = source.url || source.provenance?.referenceUrl || "";
  return url ? `打开官方安装入口：${url}` : "等待官方手动安装入口";
}

function downloadInstallAction(source) {
  const url = source.directUrl || source.url || "";
  if (!url) return "等待 sidecar 接入下载地址";
  const suffix = source.directUrl ? "" : "（真实安装前需补直链）";
  return `下载安装包：${url}${suffix}`;
}

function installSourceForName(item, sourceName) {
  const install = item.install || {};
  if (install[sourceName]) return install[sourceName];
  if (sourceName === "domestic") return install.domestic || {};
  if (sourceName === "global") return install.global || {};
  return {};
}

function bundledInstallProviderIds(item = {}) {
  const ids = new Set();
  for (const source of Object.values(item.install || {})) {
    if (source?.type === "bundled-with-node" && typeof source.source === "string" && source.source.trim()) {
      ids.add(source.source.trim());
    }
  }
  for (const dependencyId of item.dependsOn || []) {
    if (typeof dependencyId === "string" && dependencyId.trim()) {
      ids.add(dependencyId.trim());
    }
  }
  return [...ids];
}

function npmPackageSpec(source = {}) {
  if (!source.package) return "";
  return source.packageVersion ? `${source.package}@${source.packageVersion}` : source.package;
}

function npmInstallArgsForOperation(operation = {}) {
  if (Array.isArray(operation.args) && operation.args.length) return operation.args;
  const packageSpec = npmPackageSpec(operation);
  return [
    "install",
    "-g",
    packageSpec,
    operation.registry ? `--registry=${operation.registry}` : "",
  ].filter(Boolean);
}

function buildInstallerExitCodePolicy(commandOrKind = {}, operation = {}) {
  const kind = typeof commandOrKind === "string"
    ? commandOrKind
    : String(commandOrKind.kind || operation.type || operation.installer?.type || "unknown").toLowerCase();
  const normalizedKind = kind.includes("msi") ? "msi" : (kind.includes("npm") ? "npm" : (kind.includes("exe") ? "exe" : kind));
  const baseKnownCodes = {
    0: {
      status: "success",
      ok: true,
      retryable: false,
      requiresReboot: false,
      shouldVerify: true,
      shouldTryFallbackSource: false,
      message: "安装命令成功退出，下一步必须执行安装后校验。",
    },
    3010: {
      status: "success-reboot-required",
      ok: true,
      retryable: false,
      requiresReboot: true,
      shouldVerify: true,
      shouldTryFallbackSource: false,
      message: "安装已成功，但 Windows 提示需要重启后完全生效。",
    },
    1641: {
      status: "success-reboot-initiated",
      ok: true,
      retryable: false,
      requiresReboot: true,
      shouldVerify: true,
      shouldTryFallbackSource: false,
      message: "安装已成功并请求系统重启；当前流程需要记录并等待用户处理。",
    },
  };
  const msiKnownCodes = {
    ...baseKnownCodes,
    1601: {
      status: "windows-installer-service-unavailable",
      ok: false,
      retryable: true,
      requiresReboot: false,
      shouldVerify: false,
      shouldTryFallbackSource: false,
      message: "Windows Installer 服务不可用，稍后可重试。",
    },
    1602: {
      status: "user-cancelled",
      ok: false,
      retryable: false,
      requiresReboot: false,
      shouldVerify: false,
      shouldTryFallbackSource: false,
      message: "安装被取消；真实安装器必须停止并等待用户重新授权。",
    },
    1603: {
      status: "fatal-installer-error",
      ok: false,
      retryable: true,
      requiresReboot: false,
      shouldVerify: false,
      shouldTryFallbackSource: true,
      message: "安装器返回致命错误；应保留日志，并可尝试兜底源或继续修复。",
    },
    1612: {
      status: "install-source-unavailable",
      ok: false,
      retryable: true,
      requiresReboot: false,
      shouldVerify: false,
      shouldTryFallbackSource: true,
      message: "安装源不可用；应切换到兜底源。",
    },
    1618: {
      status: "another-installation-in-progress",
      ok: false,
      retryable: true,
      requiresReboot: false,
      shouldVerify: false,
      shouldTryFallbackSource: false,
      message: "系统正在运行另一个安装任务；应稍后重试当前项。",
    },
    1619: {
      status: "package-open-failed",
      ok: false,
      retryable: true,
      requiresReboot: false,
      shouldVerify: false,
      shouldTryFallbackSource: true,
      message: "安装包无法打开；应重新下载或切换兜底源。",
    },
    1620: {
      status: "invalid-package",
      ok: false,
      retryable: true,
      requiresReboot: false,
      shouldVerify: false,
      shouldTryFallbackSource: true,
      message: "安装包格式无效；应停止当前源并尝试兜底源。",
    },
    1638: {
      status: "another-version-installed",
      ok: false,
      retryable: false,
      requiresReboot: false,
      shouldVerify: true,
      shouldTryFallbackSource: false,
      message: "系统提示已安装另一个版本；应重新检测版本后决定是否继续。",
    },
  };
  const npmKnownCodes = {
    0: baseKnownCodes[0],
  };
  const knownCodes = normalizedKind === "msi"
    ? msiKnownCodes
    : (normalizedKind === "npm" ? npmKnownCodes : baseKnownCodes);

  return {
    mode: "installer-exit-code-policy",
    kind: normalizedKind || "unknown",
    successCodes: [0],
    rebootSuccessCodes: [3010, 1641],
    retryableFailureCodes: normalizedKind === "msi"
      ? [1601, 1603, 1612, 1618, 1619, 1620]
      : [],
    fallbackFailureCodes: normalizedKind === "msi"
      ? [1603, 1612, 1619, 1620]
      : [],
    verifyAfterCodes: normalizedKind === "msi"
      ? [0, 3010, 1641, 1638]
      : [0, 3010, 1641],
    defaultUnknown: {
      ok: false,
      status: "unknown-failure",
      retryable: normalizedKind !== "unknown",
      requiresReboot: false,
      shouldVerify: false,
      shouldTryFallbackSource: normalizedKind === "npm" || normalizedKind === "exe" || normalizedKind === "msi",
      message: "未知退出码；真实安装器必须记录日志并进入失败恢复流程。",
    },
    knownCodes,
  };
}

function classifyInstallerExitCode(exitCode, commandOrPolicy = {}, operation = {}) {
  const numericExitCode = Number(exitCode);
  const policy = commandOrPolicy.mode === "installer-exit-code-policy"
    ? commandOrPolicy
    : (commandOrPolicy.exitCodePolicy || buildInstallerExitCodePolicy(commandOrPolicy, operation));
  const known = policy.knownCodes?.[numericExitCode];
  const classification = known || policy.defaultUnknown || {};
  return {
    mode: "installer-exit-code-classification",
    kind: policy.kind || "unknown",
    exitCode: Number.isFinite(numericExitCode) ? numericExitCode : null,
    known: Boolean(known),
    ok: classification.ok === true,
    status: classification.status || "unknown-failure",
    retryable: classification.retryable === true,
    requiresReboot: classification.requiresReboot === true,
    shouldVerify: classification.shouldVerify === true,
    shouldTryFallbackSource: classification.shouldTryFallbackSource === true,
    message: classification.message || "安装命令退出码无法识别，必须保留日志并停止继续安装。",
  };
}

function decideRealInstallStageResult(result = {}, stage = {}, attempt = {}, options = {}) {
  const stageName = stage.name || result.stageName || options.stageName || "install";
  const sourcePriority = attempt.sourcePriority || options.sourcePriority || "";
  const hasFallbackSource = options.hasFallbackSource === true || attempt.hasFallbackSource === true;
  const exitCode = Number(result.exitCode);
  const classification = classifyInstallerExitCode(
    Number.isFinite(exitCode) ? exitCode : result.exitCode,
    stage.exitCodePolicy || result.exitCodePolicy || stage.commandPlan || {},
    result.operation || {},
  );
  const isUserCancelled = classification.status === "user-cancelled";
  const shouldTryFallbackSource = classification.shouldTryFallbackSource === true &&
    hasFallbackSource &&
    sourcePriority !== "fallback";
  const shouldRetryCurrentSource = !classification.ok &&
    classification.retryable === true &&
    !shouldTryFallbackSource &&
    !isUserCancelled;
  const shouldRecordReboot = classification.ok === true && classification.requiresReboot === true;
  const shouldVerify = classification.shouldVerify === true;
  const shouldStopForUserAuthorization = isUserCancelled;

  let action = "fail-closed";
  let nextState = "failed";
  if (classification.ok && stageName === "verify") {
    action = "continue-to-completion-check";
    nextState = "completion-check";
  } else if (classification.ok && shouldRecordReboot) {
    action = "continue-to-verify-and-record-reboot";
    nextState = "verify";
  } else if (classification.ok) {
    action = "continue-to-verify";
    nextState = "verify";
  } else if (classification.status === "another-version-installed" && shouldVerify) {
    action = "re-detect-and-verify-current-version";
    nextState = "verify";
  } else if (shouldTryFallbackSource) {
    action = "try-fallback-source";
    nextState = "fallback-source";
  } else if (classification.status === "another-installation-in-progress" || shouldRetryCurrentSource) {
    action = "retry-current-source-later";
    nextState = "retry-current-source";
  } else if (shouldStopForUserAuthorization) {
    action = "stop-user-cancelled";
    nextState = "stopped-user-action";
  }

  return {
    mode: "real-install-stage-result-decision",
    stageName,
    source: attempt.source || options.source || "",
    sourcePriority,
    exitCode: classification.exitCode,
    action,
    nextState,
    willExecute: false,
    canMutateSystem: false,
    classification,
    shouldVerify,
    shouldRecordReboot,
    shouldTryFallbackSource,
    shouldRetryCurrentSource,
    shouldStopForUserAuthorization,
    shouldWriteResumeHint: shouldRetryCurrentSource || (
      !classification.ok &&
      classification.retryable === true &&
      !shouldTryFallbackSource
    ),
    failClosed: !classification.ok && action === "fail-closed",
    message: classification.message,
  };
}

function buildRealInstallStageDecisionPlan(commandOrPolicy = {}, options = {}) {
  const policy = commandOrPolicy.mode === "installer-exit-code-policy"
    ? commandOrPolicy
    : (commandOrPolicy.exitCodePolicy || buildInstallerExitCodePolicy(commandOrPolicy, options.operation || {}));
  const sampleExitCodes = policy.kind === "msi"
    ? [0, 3010, 1641, 1602, 1603, 1618, 1619, 1620, 1638, 9999]
    : [0, 1];
  const stage = {
    name: options.stageName || (policy.kind === "npm" ? "npm-install" : "install"),
    exitCodePolicy: policy,
  };
  const attempt = {
    source: options.source || "",
    sourcePriority: options.sourcePriority || "primary",
    hasFallbackSource: options.hasFallbackSource === true,
  };
  return {
    mode: "real-install-stage-decision-plan",
    kind: policy.kind || "unknown",
    stageName: stage.name,
    willExecute: false,
    canMutateSystem: false,
    hasFallbackSource: attempt.hasFallbackSource,
    decisions: sampleExitCodes.map((exitCode) => (
      decideRealInstallStageResult({ exitCode }, stage, attempt, options)
    )),
    invariants: [
      "exit code must be classified before fallback, retry, or verify",
      "success must run post-install verify before the next item",
      "reboot success must be recorded and then verified",
      "domestic source failure may try global fallback only after classification",
      "user cancellation must stop and require new authorization",
      "unknown failures must fail closed or use fallback when available",
    ],
  };
}

function normalizeChecksumValue(checksum = {}) {
  return String(checksum.value || "")
    .replace(/^sha256[:=]/i, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

async function calculateFileHash(filePath, algorithm = "sha256") {
  const normalizedAlgorithm = String(algorithm || "sha256").toLowerCase();
  if (normalizedAlgorithm !== "sha256") {
    throw new Error(`Unsupported checksum algorithm: ${algorithm}`);
  }
  const content = await readFile(filePath);
  return createHash(normalizedAlgorithm).update(content).digest("hex");
}

async function verifyFileChecksum(filePath, checksum = {}) {
  const algorithm = String(checksum.type || "sha256").toLowerCase();
  const expected = normalizeChecksumValue(checksum);
  const checkedAt = new Date().toISOString();

  if (!expected) {
    return {
      ok: false,
      reason: "missing-checksum",
      algorithm,
      expected,
      actual: "",
      filePath,
      checkedAt,
    };
  }

  try {
    const actual = await calculateFileHash(filePath, algorithm);
    return {
      ok: actual === expected,
      reason: actual === expected ? "checksum-ok" : "checksum-mismatch",
      algorithm,
      expected,
      actual,
      filePath,
      checkedAt,
    };
  } catch (error) {
    return {
      ok: false,
      reason: "checksum-error",
      algorithm,
      expected,
      actual: "",
      filePath,
      checkedAt,
      error: error.message,
    };
  }
}

async function prepareCachedInstallerFromFixture(cachePlan = {}, fixturePath = "") {
  const preparedAt = new Date().toISOString();
  const cacheRoot = cachePlan.cacheRoot || "";
  const filePath = cachePlan.filePath || "";

  if (!cachePlan.required) {
    return {
      ok: false,
      reason: "cache-not-required",
      preparedAt,
      filePath,
      cacheRoot,
    };
  }

  if (!cachePlan.safePath || !isPathInside(cacheRoot, filePath)) {
    return {
      ok: false,
      reason: "unsafe-cache-path",
      preparedAt,
      filePath,
      cacheRoot,
    };
  }

  if (!fixturePath || !isFile(fixturePath)) {
    return {
      ok: false,
      reason: "fixture-missing",
      preparedAt,
      filePath,
      cacheRoot,
      fixturePath,
    };
  }

  await mkdir(cacheRoot, { recursive: true });
  const content = await readFile(fixturePath);
  const tmpPath = `${filePath}.tmp-${randomUUID()}`;
  await writeFile(tmpPath, content);
  await rename(tmpPath, filePath);

  return {
    ok: true,
    reason: "fixture-cached",
    preparedAt,
    filePath,
    cacheRoot,
    fixturePath,
    bytes: content.length,
  };
}

async function prepareAndVerifyCachedInstaller(cachePlan = {}, options = {}) {
  const prepared = await prepareCachedInstallerFromFixture(cachePlan, options.fixturePath || "");
  if (!prepared.ok) {
    return {
      ok: false,
      mode: "offline-fixture",
      prepared,
      checksum: null,
      willExecute: false,
      message: "Offline cache preparation failed before checksum verification.",
    };
  }

  const checksum = await verifyFileChecksum(prepared.filePath, cachePlan.checksum || {});
  return {
    ok: checksum.ok === true,
    mode: "offline-fixture",
    prepared,
    checksum,
    willExecute: false,
    message: checksum.ok
      ? "Offline fixture cache prepared and checksum verified."
      : "Offline fixture cache prepared but checksum verification failed.",
  };
}

function buildHttpDownloadRequestPlan(cachePlan = {}, options = {}) {
  const issues = [...(cachePlan.issues || [])];
  const timeoutMs = Number(options.timeoutMs || cachePlan.timeoutMs || 600000);
  const maxRedirects = Number(options.maxRedirects ?? 5);
  const maxAttempts = Number(options.maxAttempts ?? 1);
  const url = cachePlan.url || "";
  const loopbackOnly = options.allowExternalNetwork !== true;
  const loopback = isLoopbackDownloadUrl(url);
  const headers = {
    "user-agent": options.userAgent || "AI-Toolbox-EnvSidecar/0.1",
    accept: "application/octet-stream,*/*",
  };

  if (!cachePlan.required) {
    issues.push("download: cache plan is not required");
  }
  if (!cachePlan.ready) {
    issues.push("download: cache plan is not ready");
  }
  if (!cachePlan.safePath || !isPathInside(cachePlan.cacheRoot || "", cachePlan.filePath || "")) {
    issues.push("download: cache path is unsafe");
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    issues.push("download: timeout must be positive");
  }
  if (!Number.isFinite(maxRedirects) || maxRedirects < 0 || maxRedirects > 10) {
    issues.push("download: maxRedirects must be between 0 and 10");
  }
  if (!Number.isFinite(maxAttempts) || maxAttempts < 1 || maxAttempts > 3) {
    issues.push("download: maxAttempts must be between 1 and 3");
  }
  if (loopbackOnly && !loopback) {
    issues.push("download: external network disabled");
  }

  const downloadEnabled = options.downloadEnabled === true;
  const blockers = [
    ...(downloadEnabled ? [] : ["download: disabled"]),
    ...issues,
  ];

  return {
    mode: "http-download-plan",
    implemented: REAL_HTTP_DOWNLOAD_IMPLEMENTED,
    enabled: downloadEnabled,
    externalNetworkEnabled: options.allowExternalNetwork === true,
    loopback,
    willDownload: REAL_HTTP_DOWNLOAD_IMPLEMENTED && downloadEnabled && blockers.length === 0,
    canDownload: REAL_HTTP_DOWNLOAD_IMPLEMENTED && downloadEnabled && blockers.length === 0,
    url,
    filePath: cachePlan.filePath || "",
    cacheRoot: cachePlan.cacheRoot || "",
    tmpPathPattern: cachePlan.filePath ? `${cachePlan.filePath}.download-<runId>.tmp` : "",
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 600000,
    maxRedirects: Number.isFinite(maxRedirects) ? maxRedirects : 5,
    maxAttempts: Number.isFinite(maxAttempts) ? maxAttempts : 1,
    headers,
    checksum: cachePlan.checksum || { type: "sha256", value: "" },
    blockers,
    message: blockers.length
      ? "HTTP download is blocked by safety gates; no network request will be made."
      : "HTTP download can run only for this explicit cache request; installer execution remains disabled.",
  };
}

async function downloadInstallerToCache(cachePlan = {}, options = {}) {
  const requestPlan = buildHttpDownloadRequestPlan(cachePlan, options);
  if (!requestPlan.canDownload) {
    return {
      ok: false,
      mode: "http-download",
      reason: firstDownloadBlocker(requestPlan.blockers),
      willDownload: false,
      willExecute: false,
      requestPlan,
      prepared: null,
      checksum: null,
      message: requestPlan.message,
    };
  }

  const downloaded = await performHttpDownloadToCache(requestPlan);
  if (!downloaded.ok) {
    return {
      ok: false,
      mode: "http-download",
      reason: downloaded.reason,
      willDownload: true,
      willExecute: false,
      requestPlan,
      prepared: downloaded,
      checksum: null,
      message: "HTTP download failed before checksum verification.",
    };
  }

  const checksum = await verifyFileChecksum(downloaded.filePath, requestPlan.checksum || {});
  return {
    ok: checksum.ok === true,
    mode: "http-download",
    reason: checksum.ok ? "downloaded-and-verified" : checksum.reason,
    willDownload: true,
    willExecute: false,
    requestPlan,
    prepared: downloaded,
    checksum,
    message: checksum.ok
      ? "HTTP download cached and sha256 verified; installer execution remains disabled."
      : "HTTP download cached but checksum verification failed; installer execution remains disabled.",
  };
}

async function performHttpDownloadToCache(requestPlan = {}) {
  const startedAt = new Date().toISOString();
  const tmpPath = `${requestPlan.filePath}.download-${randomUUID()}.tmp`;
  let currentUrl = requestPlan.url;
  const redirects = [];

  try {
    await mkdir(requestPlan.cacheRoot, { recursive: true });

    for (let redirectCount = 0; redirectCount <= requestPlan.maxRedirects; redirectCount += 1) {
      const result = await downloadUrlToFile(currentUrl, tmpPath, requestPlan);
      if (result.redirectUrl) {
        if (requestPlan.externalNetworkEnabled !== true && !isLoopbackDownloadUrl(result.redirectUrl)) {
          await unlink(tmpPath).catch(() => {});
          return {
            ok: false,
            reason: "redirect-external-network-disabled",
            startedAt,
            completedAt: new Date().toISOString(),
            url: currentUrl,
            originalUrl: requestPlan.url,
            redirects: [
              ...redirects,
              { from: currentUrl, to: result.redirectUrl, statusCode: result.statusCode },
            ],
            filePath: requestPlan.filePath,
            cacheRoot: requestPlan.cacheRoot,
          };
        }
        redirects.push({ from: currentUrl, to: result.redirectUrl, statusCode: result.statusCode });
        currentUrl = result.redirectUrl;
        continue;
      }

      await rename(tmpPath, requestPlan.filePath);
      return {
        ok: true,
        reason: "downloaded-to-cache",
        startedAt,
        completedAt: new Date().toISOString(),
        url: currentUrl,
        originalUrl: requestPlan.url,
        redirects,
        filePath: requestPlan.filePath,
        cacheRoot: requestPlan.cacheRoot,
        bytes: result.bytes,
        statusCode: result.statusCode,
      };
    }

    await unlink(tmpPath).catch(() => {});
    return {
      ok: false,
      reason: "too-many-redirects",
      startedAt,
      completedAt: new Date().toISOString(),
      url: currentUrl,
      originalUrl: requestPlan.url,
      redirects,
      filePath: requestPlan.filePath,
      cacheRoot: requestPlan.cacheRoot,
    };
  } catch (error) {
    await unlink(tmpPath).catch(() => {});
    return {
      ok: false,
      reason: "download-error",
      startedAt,
      completedAt: new Date().toISOString(),
      url: currentUrl,
      originalUrl: requestPlan.url,
      redirects,
      filePath: requestPlan.filePath,
      cacheRoot: requestPlan.cacheRoot,
      error: error.message,
    };
  }
}

function downloadUrlToFile(url, filePath, requestPlan = {}) {
  return new Promise((resolveResult, rejectResult) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (error) {
      rejectResult(error);
      return;
    }

    const client = parsed.protocol === "https:" ? https : http;
    const request = client.request(parsed, {
      method: "GET",
      headers: requestPlan.headers || {},
      timeout: requestPlan.timeoutMs || 600000,
    }, async (response) => {
      const statusCode = response.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(statusCode) && response.headers.location) {
        response.resume();
        resolveResult({
          redirectUrl: new URL(response.headers.location, parsed).toString(),
          statusCode,
        });
        return;
      }

      if (statusCode < 200 || statusCode >= 300) {
        response.resume();
        rejectResult(new Error(`HTTP ${statusCode}`));
        return;
      }

      let bytes = 0;
      response.on("data", (chunk) => {
        bytes += chunk.length;
      });

      try {
        await pipeline(response, createWriteStream(filePath, { flags: "wx" }));
        resolveResult({ statusCode, bytes });
      } catch (error) {
        rejectResult(error);
      }
    });

    request.on("timeout", () => {
      request.destroy(new Error("download-timeout"));
    });
    request.on("error", rejectResult);
    request.end();
  });
}

function buildInstallerSpawnExecutionPlan(commandPlan = {}, options = {}) {
  const command = commandPlan.command || "";
  const args = Array.isArray(commandPlan.args) ? commandPlan.args : [];
  const timeoutMs = Number(options.timeoutMs || commandPlan.timeoutMs || 30000);
  const fixtureRoot = options.fixtureRoot ? resolve(options.fixtureRoot) : "";
  const resolvedCommand = command ? resolveWindowsCommand(command) : "";
  const commandInsideFixtureRoot = fixtureRoot && resolvedCommand
    ? isPathInside(fixtureRoot, resolvedCommand)
    : false;
  const runtimeHostAllowed = options.allowFixtureRuntimeHost === true &&
    resolvedCommand === process.execPath &&
    args.length > 0 &&
    isPathInside(fixtureRoot, resolve(fixtureRoot, args[0] || "")) &&
    isFile(resolve(fixtureRoot, args[0] || ""));
  const blockers = [];

  if (!command) blockers.push("spawn: command missing");
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 300000) {
    blockers.push("spawn: timeout must be between 1 and 300000 ms");
  }
  if (options.fixtureExecutionEnabled !== true) {
    blockers.push("spawn: fixture execution disabled");
  }
  if (!fixtureRoot) {
    blockers.push("spawn: fixture root missing");
  }
  if (!commandInsideFixtureRoot && !runtimeHostAllowed) {
    blockers.push("spawn: command must be inside fixture root");
  }
  if (commandPlan.kind && !["fixture", "exe", "verify-only", "node-fixture"].includes(commandPlan.kind)) {
    blockers.push(`spawn: command kind ${commandPlan.kind} is not allowed for fixture execution`);
  }

  return {
    mode: "installer-spawn-fixture-plan",
    canSpawn: blockers.length === 0,
    willSpawn: blockers.length === 0,
    willExecute: blockers.length === 0,
    fixtureOnly: true,
    command,
    resolvedCommand,
    args,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 30000,
    fixtureRoot,
    commandInsideFixtureRoot,
    runtimeHostAllowed,
    blockers,
    message: blockers.length
      ? "Installer spawn is blocked; only explicit fixture commands inside the fixture root may run."
      : "Fixture spawn may run; this is not a real installer execution path.",
  };
}

async function runInstallerSpawnFixture(commandPlan = {}, options = {}) {
  const executionPlan = buildInstallerSpawnExecutionPlan(commandPlan, options);
  const startedAt = new Date().toISOString();
  if (!executionPlan.canSpawn) {
    return {
      ok: false,
      mode: "installer-spawn-fixture",
      reason: executionPlan.blockers[0] || "spawn-blocked",
      willExecute: false,
      executionPlan,
      startedAt,
      completedAt: new Date().toISOString(),
      exitCode: null,
      output: "",
      message: executionPlan.message,
    };
  }

  return new Promise((resolveResult) => {
    const invocation = buildSpawnInvocation(executionPlan.resolvedCommand, executionPlan.args);
    let output = "";
    let settled = false;
    const child = spawn(invocation.command, invocation.args, {
      cwd: executionPlan.fixtureRoot,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments: invocation.windowsVerbatimArguments === true,
    });

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolveResult({
        mode: "installer-spawn-fixture",
        willExecute: true,
        executionPlan,
        startedAt,
        completedAt: new Date().toISOString(),
        output: output.trim(),
        ...result,
      });
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Process may already be gone.
      }
      finish({
        ok: false,
        reason: "spawn-timeout",
        exitCode: null,
        message: "Fixture spawn timed out.",
      });
    }, executionPlan.timeoutMs);

    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      finish({
        ok: false,
        reason: "spawn-error",
        exitCode: null,
        error: error.message,
        message: "Fixture spawn failed before exit.",
      });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      finish({
        ok: code === 0,
        reason: code === 0 ? "spawn-ok" : "spawn-exit-nonzero",
        exitCode: code,
        message: code === 0
          ? "Fixture spawn completed successfully."
          : "Fixture spawn returned a non-zero exit code.",
      });
    });
  });
}

function buildFixtureVerifyPlan(verifyPlan = {}, options = {}) {
  const fixtureRoot = options.fixtureRoot ? resolve(options.fixtureRoot) : "";
  const markerPath = verifyPlan.markerPath ? resolve(fixtureRoot, verifyPlan.markerPath) : "";
  const blockers = [];

  if (!fixtureRoot) blockers.push("verify: fixture root missing");
  if (!markerPath) blockers.push("verify: marker path missing");
  if (markerPath && !isPathInside(fixtureRoot, markerPath)) {
    blockers.push("verify: marker path must be inside fixture root");
  }

  return {
    mode: "fixture-verify-plan",
    canVerify: blockers.length === 0,
    willVerify: blockers.length === 0,
    willExecute: false,
    fixtureOnly: true,
    fixtureRoot,
    markerPath,
    blockers,
  };
}

async function verifyFixtureMarker(verifyPlan = {}, options = {}) {
  const plan = buildFixtureVerifyPlan(verifyPlan, options);
  const checkedAt = new Date().toISOString();
  if (!plan.canVerify) {
    return {
      ok: false,
      mode: "fixture-marker-verify",
      reason: plan.blockers[0] || "verify-blocked",
      willExecute: false,
      plan,
      checkedAt,
    };
  }

  return {
    ok: isFile(plan.markerPath),
    mode: "fixture-marker-verify",
    reason: isFile(plan.markerPath) ? "marker-found" : "marker-missing",
    willExecute: false,
    plan,
    checkedAt,
  };
}

function normalizeFixtureVerifyCommands(verifyPlan = {}) {
  const entries = Array.isArray(verifyPlan.commands) && verifyPlan.commands.length
    ? verifyPlan.commands
    : [verifyPlan.command].filter(Boolean);
  return entries
    .map((entry) => {
      if (typeof entry === "string") {
        const [command, ...args] = splitCommand(entry);
        return command ? { raw: entry, command, args } : null;
      }
      if (entry && typeof entry === "object") {
        const raw = entry.raw || [entry.command, ...(entry.args || [])].filter(Boolean).join(" ");
        return entry.command ? {
          raw,
          command: entry.command,
          args: Array.isArray(entry.args) ? entry.args : [],
          expectedOutputIncludes: entry.expectedOutputIncludes || "",
          expectedOutputPattern: entry.expectedOutputPattern || "",
        } : null;
      }
      return null;
    })
    .filter(Boolean);
}

function fixtureRuntimeScriptInsideRoot(commandPlan = {}, fixtureRoot = "") {
  const firstArg = Array.isArray(commandPlan.args) ? commandPlan.args[0] : "";
  if (!firstArg || String(firstArg).startsWith("-")) return false;
  return isPathInside(fixtureRoot, resolve(fixtureRoot, firstArg));
}

function buildFixtureCommandVerifyPlan(verifyPlan = {}, options = {}) {
  const fixtureRoot = options.fixtureRoot ? resolve(options.fixtureRoot) : "";
  const timeoutMs = Number(options.verifyTimeoutMs || verifyPlan.timeoutMs || 30000);
  const enabled = options.fixtureCommandVerifyEnabled === true;
  const allowFixtureRuntimeHost = options.allowFixtureRuntimeHost === true;
  const commands = normalizeFixtureVerifyCommands(verifyPlan).map((commandPlan) => {
    const resolvedCommand = commandPlan.command ? resolveWindowsCommand(commandPlan.command) : "";
    const commandInsideFixtureRoot = fixtureRoot && resolvedCommand && isPathInside(fixtureRoot, resolvedCommand);
    const runtimeHostAllowed = allowFixtureRuntimeHost &&
      resolvedCommand === process.execPath &&
      fixtureRuntimeScriptInsideRoot(commandPlan, fixtureRoot);
    const blockers = [];

    if (!fixtureRoot) blockers.push("verify-command: fixture root missing");
    if (!commandPlan.command) blockers.push("verify-command: command missing");
    if (!enabled) blockers.push("verify-command: fixture verification disabled");
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 300000) {
      blockers.push("verify-command: timeout must be between 1 and 300000 ms");
    }
    if (resolvedCommand && !commandInsideFixtureRoot && !runtimeHostAllowed) {
      blockers.push("verify-command: command must be inside fixture root");
    }

    return {
      ...commandPlan,
      resolvedCommand,
      commandInsideFixtureRoot,
      runtimeHostAllowed,
      canRun: blockers.length === 0,
      willRun: blockers.length === 0,
      blockers,
    };
  });
  const blockers = [
    ...(commands.length ? [] : ["verify-command: no commands"]),
    ...commands.flatMap((command) => command.blockers || []),
  ];

  return {
    mode: "fixture-command-verify-plan",
    fixtureOnly: true,
    fixtureRoot,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 30000,
    enabled,
    allowFixtureRuntimeHost,
    commands,
    canVerify: blockers.length === 0,
    willVerify: blockers.length === 0,
    willExecute: blockers.length === 0,
    blockers,
    message: blockers.length
      ? "Fixture command verification is blocked; no system command will run."
      : "Fixture command verification may run inside the fixture root only.",
  };
}

function outputMatchesFixtureExpectation(output = "", commandPlan = {}) {
  if (commandPlan.expectedOutputIncludes) {
    return output.includes(commandPlan.expectedOutputIncludes);
  }
  if (commandPlan.expectedOutputPattern) {
    try {
      return new RegExp(commandPlan.expectedOutputPattern).test(output);
    } catch {
      return false;
    }
  }
  return true;
}

function runFixtureVerifyCommand(commandPlan = {}, plan = {}) {
  return new Promise((resolveResult) => {
    const startedAt = new Date().toISOString();
    if (!commandPlan.canRun) {
      resolveResult({
        ok: false,
        mode: "fixture-command-verify-command",
        reason: commandPlan.blockers?.[0] || "verify-command-blocked",
        willExecute: false,
        command: commandPlan.command || "",
        args: commandPlan.args || [],
        startedAt,
        completedAt: new Date().toISOString(),
        output: "",
      });
      return;
    }

    const invocation = buildSpawnInvocation(commandPlan.resolvedCommand, commandPlan.args || []);
    const child = spawn(invocation.command, invocation.args, {
      cwd: plan.fixtureRoot,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments: invocation.windowsVerbatimArguments === true,
    });
    let output = "";
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolveResult({
        mode: "fixture-command-verify-command",
        willExecute: true,
        command: commandPlan.command,
        args: commandPlan.args || [],
        startedAt,
        completedAt: new Date().toISOString(),
        output: output.trim(),
        ...result,
      });
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Process may already be gone.
      }
      finish({
        ok: false,
        reason: "verify-command-timeout",
        exitCode: null,
      });
    }, plan.timeoutMs);

    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      finish({
        ok: false,
        reason: "verify-command-error",
        exitCode: null,
        error: error.message,
      });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const outputOk = outputMatchesFixtureExpectation(output.trim(), commandPlan);
      finish({
        ok: code === 0 && outputOk,
        reason: code !== 0
          ? "verify-command-exit-nonzero"
          : outputOk ? "verify-command-ok" : "verify-command-output-mismatch",
        exitCode: code,
      });
    });
  });
}

async function runFixtureCommandVerify(verifyPlan = {}, options = {}) {
  const plan = buildFixtureCommandVerifyPlan(verifyPlan, options);
  const startedAt = new Date().toISOString();
  if (!plan.canVerify) {
    return {
      ok: false,
      mode: "fixture-command-verify",
      fixtureOnly: true,
      reason: plan.blockers[0] || "verify-command-blocked",
      willExecute: false,
      plan,
      startedAt,
      completedAt: new Date().toISOString(),
      results: [],
    };
  }

  const results = [];
  for (const commandPlan of plan.commands) {
    const result = await runFixtureVerifyCommand(commandPlan, plan);
    results.push(result);
    if (!result.ok) break;
  }

  return {
    ok: results.length > 0 && results.every((result) => result.ok),
    mode: "fixture-command-verify",
    fixtureOnly: true,
    reason: results.every((result) => result.ok) ? "fixture-command-verify-ok" : results.at(-1)?.reason || "verify-command-failed",
    willExecute: results.some((result) => result.willExecute === true),
    plan,
    startedAt,
    completedAt: new Date().toISOString(),
    results,
  };
}

async function runFixtureInstallPipeline(pipelinePlan = {}, options = {}) {
  const startedAt = new Date().toISOString();
  const fixtureRoot = options.fixtureRoot || pipelinePlan.fixtureRoot || "";
  const stages = [];
  const lock = await acquireFixtureRunLock({
    runId: options.runId || pipelinePlan.runId || randomUUID(),
    owner: options.lockOwner || pipelinePlan.lockOwner || "fixture-install-pipeline",
    lockFile: options.lockFile || pipelinePlan.lockFile || "run.lock",
    ttlMs: options.lockTtlMs || pipelinePlan.lockTtlMs,
  }, {
    fixtureRoot,
    fixtureRunLockEnabled: options.fixtureRunLockEnabled === true,
  });
  stages.push({
    name: "lock",
    ok: lock.ok === true,
    reason: lock.reason,
    willExecute: lock.acquired === true,
    result: lock,
  });
  if (!lock.ok) {
    return {
      ok: false,
      mode: "fixture-install-pipeline",
      reason: `lock:${lock.reason}`,
      fixtureOnly: true,
      willExecute: false,
      startedAt,
      completedAt: new Date().toISOString(),
      stages,
    };
  }

  try {
    const download = await downloadInstallerToCache(pipelinePlan.cachePlan || {}, {
      downloadEnabled: options.downloadEnabled === true,
      allowExternalNetwork: options.allowExternalNetwork === true,
      timeoutMs: options.downloadTimeoutMs || pipelinePlan.downloadTimeoutMs,
      maxRedirects: options.maxRedirects ?? pipelinePlan.maxRedirects,
    });
    stages.push({
      name: "download",
      ok: download.ok === true,
      reason: download.reason,
      willExecute: download.willDownload === true,
      result: download,
    });
    if (!download.ok) {
      return {
        ok: false,
        mode: "fixture-install-pipeline",
        reason: `download:${download.reason}`,
        fixtureOnly: true,
        willExecute: stages.some((stage) => stage.willExecute === true),
        startedAt,
        completedAt: new Date().toISOString(),
        stages,
      };
    }

    const checksum = download.checksum || await verifyFileChecksum(pipelinePlan.cachePlan?.filePath || "", pipelinePlan.cachePlan?.checksum || {});
    stages.push({
      name: "checksum",
      ok: checksum.ok === true,
      reason: checksum.reason,
      willExecute: false,
      result: checksum,
    });
    if (!checksum.ok) {
      return {
        ok: false,
        mode: "fixture-install-pipeline",
        reason: `checksum:${checksum.reason}`,
        fixtureOnly: true,
        willExecute: true,
        startedAt,
        completedAt: new Date().toISOString(),
        stages,
      };
    }

    const spawnResult = await runInstallerSpawnFixture(pipelinePlan.commandPlan || {}, {
      fixtureRoot,
      fixtureExecutionEnabled: options.fixtureExecutionEnabled === true,
      allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
    });
    stages.push({
      name: "install",
      ok: spawnResult.ok === true,
      reason: spawnResult.reason,
      willExecute: spawnResult.willExecute === true,
      result: spawnResult,
    });
    if (!spawnResult.ok) {
      return {
        ok: false,
        mode: "fixture-install-pipeline",
        reason: `install:${spawnResult.reason}`,
        fixtureOnly: true,
        willExecute: true,
        startedAt,
        completedAt: new Date().toISOString(),
        stages,
      };
    }

    const verify = await verifyFixtureMarker(pipelinePlan.verifyPlan || {}, { fixtureRoot });
    stages.push({
      name: "verify",
      ok: verify.ok === true,
      reason: verify.reason,
      willExecute: false,
      result: verify,
    });

    return {
      ok: verify.ok === true,
      mode: "fixture-install-pipeline",
      reason: verify.ok ? "fixture-install-verified" : `verify:${verify.reason}`,
      fixtureOnly: true,
      willExecute: stages.some((stage) => stage.willExecute === true),
      startedAt,
      completedAt: new Date().toISOString(),
      stages,
    };
  } finally {
    await releaseFixtureRunLock({
      runId: lock.lock?.runId,
      lockFile: options.lockFile || pipelinePlan.lockFile || "run.lock",
    }, {
      fixtureRoot,
      fixtureRunLockEnabled: true,
    }).catch(() => {});
  }
}

async function runFixtureSourceAttemptSequence(sequencePlan = {}, options = {}) {
  const startedAt = new Date().toISOString();
  const fixtureRoot = options.fixtureRoot || sequencePlan.fixtureRoot || "";
  const sourceOrder = Array.isArray(sequencePlan.sourceOrder) && sequencePlan.sourceOrder.length
    ? sequencePlan.sourceOrder
    : ["domestic", "global"];
  const pipelineMap = new Map((sequencePlan.attempts || []).map((attempt, index) => [
    attempt.source || sourceOrder[index] || `source-${index + 1}`,
    {
      ...attempt,
      source: attempt.source || sourceOrder[index] || `source-${index + 1}`,
      sourcePriority: attempt.sourcePriority || (index === 0 ? "primary" : "fallback"),
    },
  ]));
  const attempts = [];

  for (const source of sourceOrder) {
    const attempt = pipelineMap.get(source);
    if (!attempt) continue;
    const result = await runFixtureInstallPipeline({
      fixtureRoot,
      lockFile: attempt.lockFile || `${attempt.source || source}.run.lock`,
      ...attempt.pipelinePlan,
    }, {
      fixtureRoot,
      downloadEnabled: options.downloadEnabled === true,
      fixtureRunLockEnabled: options.fixtureRunLockEnabled === true,
      fixtureExecutionEnabled: options.fixtureExecutionEnabled === true,
      allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
      allowExternalNetwork: options.allowExternalNetwork === true,
      maxRedirects: options.maxRedirects ?? attempt.maxRedirects,
      downloadTimeoutMs: options.downloadTimeoutMs || attempt.downloadTimeoutMs,
    });
    attempts.push({
      source: attempt.source,
      sourcePriority: attempt.sourcePriority,
      ok: result.ok === true,
      reason: result.reason,
      result,
    });

    if (result.ok) {
      return {
        ok: true,
        mode: "fixture-source-attempt-sequence",
        fixtureOnly: true,
        sourceOrder,
        selectedSource: attempt.source,
        fallbackUsed: attempt.sourcePriority === "fallback" || attempts.length > 1,
        willExecute: attempts.some((entry) => entry.result?.willExecute === true),
        startedAt,
        completedAt: new Date().toISOString(),
        attempts,
        message: "Fixture source sequence completed; this proves fallback order without running a real installer.",
      };
    }
  }

  return {
    ok: false,
    mode: "fixture-source-attempt-sequence",
    fixtureOnly: true,
    sourceOrder,
    selectedSource: "",
    fallbackUsed: attempts.length > 1,
    willExecute: attempts.some((entry) => entry.result?.willExecute === true),
    startedAt,
    completedAt: new Date().toISOString(),
    attempts,
    reason: attempts.at(-1)?.reason || "no-source-attempts",
    message: "Fixture source sequence failed; no real installer was executed.",
  };
}

function buildNpmExecutionContract() {
  const realNpmEnabled = false;
  return {
    mode: "npm-execution-contract",
    realNpm: {
      implemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      enabled: realNpmEnabled,
      canRunNpmInstall: realNpmEnabled,
      canUseRegistryNetwork: realNpmEnabled,
      willMutateSystem: realNpmEnabled,
      blocker: realNpmEnabled ? "" : "real-npm-requires-desktop-one-click-runner",
      description: REAL_INSTALL_EXECUTOR_IMPLEMENTED
        ? "Real npm global install is implemented but only runs through a desktop one-click real install job after every per-run gate passes."
        : "Real npm global install remains blocked; no npm install -g is available in normal one-click install.",
    },
    fixtureNpm: {
      implemented: true,
      enabledByDefault: false,
      fixtureOnly: true,
      requiresExplicitEnablement: true,
      allowedStages: ["package-metadata", "fixture-npm-install", "fixture-command-verify"],
      commandBoundary: "fixture npm commands must stay inside fixtureRoot, except the Node runtime host may run fixture scripts when explicitly allowed",
      networkBoundary: "no registry network access; package/version/integrity are supplied by fixture plan",
      canMutateSystem: false,
      description: "Fixture npm execution proves Claude/Codex npm install order without running npm install -g.",
    },
    invariants: [
      "package version must be pinned before npm install",
      "package integrity must be pinned before npm install",
      "fixture npm install must be explicitly enabled",
      "real npm global install requires the desktop one-click authorization ticket, run lock, fresh check, integrity, and guarded runner gates",
      "post-install command verification must pass before the next item can start",
      "global registry may run only after domestic registry failure",
    ],
  };
}

function buildFixtureNpmInstallPlan(npmPlan = {}, options = {}) {
  const fixtureRoot = options.fixtureRoot ? resolve(options.fixtureRoot) : "";
  const commandPlan = npmPlan.commandPlan || {};
  const verifyPlan = npmPlan.verifyPlan || {};
  const packageSpec = npmPlan.packageSpec || [npmPlan.package, npmPlan.packageVersion].filter(Boolean).join("@");
  const integrity = npmPlan.integrity || "";
  const registry = npmPlan.registry || "";
  const blockers = [];

  if (!npmPlan.package) blockers.push("npm: package missing");
  if (!npmPlan.packageVersion) blockers.push("npm: package version missing");
  if (!integrity) blockers.push("npm: package integrity missing");
  if (!registry) blockers.push("npm: registry missing");
  if (!commandPlan.command) blockers.push("npm: fixture command missing");
  if (!verifyPlan.commands?.length && !verifyPlan.command) blockers.push("npm: fixture verify command missing");
  if (!fixtureRoot) blockers.push("npm: fixture root missing");
  if (options.fixtureNpmExecutionEnabled !== true) blockers.push("npm: fixture execution disabled");

  const spawnPlan = buildInstallerSpawnExecutionPlan(commandPlan, {
    fixtureRoot,
    fixtureExecutionEnabled: options.fixtureNpmExecutionEnabled === true,
    allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
    timeoutMs: options.timeoutMs || npmPlan.timeoutMs,
  });
  const verifyCommandPlan = buildFixtureCommandVerifyPlan(verifyPlan, {
    fixtureRoot,
    fixtureCommandVerifyEnabled: options.fixtureNpmVerifyEnabled === true,
    allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
    verifyTimeoutMs: options.verifyTimeoutMs || npmPlan.verifyTimeoutMs,
  });

  return {
    mode: "fixture-npm-install-plan",
    fixtureOnly: true,
    canRun: blockers.length === 0 && spawnPlan.canSpawn === true && verifyCommandPlan.canVerify === true,
    willRun: blockers.length === 0 && spawnPlan.willExecute === true && verifyCommandPlan.willExecute === true,
    willExecute: blockers.length === 0 && spawnPlan.willExecute === true,
    fixtureRoot,
    package: npmPlan.package || "",
    packageVersion: npmPlan.packageVersion || "",
    packageSpec,
    registry,
    integrity,
    commandPlan,
    verifyPlan,
    spawnPlan,
    verifyCommandPlan,
    blockers: [
      ...blockers,
      ...spawnPlan.blockers.map((blocker) => `npm-install: ${blocker}`),
      ...verifyCommandPlan.blockers.map((blocker) => `npm-verify: ${blocker}`),
    ],
    message: blockers.length
      ? "Fixture npm install is blocked; no npm command will run."
      : "Fixture npm install may run inside the fixture root only.",
  };
}

async function runFixtureNpmInstallPipeline(npmPlan = {}, options = {}) {
  const startedAt = new Date().toISOString();
  const plan = buildFixtureNpmInstallPlan(npmPlan, options);
  const stages = [
    {
      name: "package-metadata",
      ok: Boolean(plan.package && plan.packageVersion && plan.integrity && plan.registry),
      reason: Boolean(plan.package && plan.packageVersion && plan.integrity && plan.registry)
        ? "package-metadata-ready"
        : "package-metadata-missing",
      willExecute: false,
      result: {
        package: plan.package,
        packageVersion: plan.packageVersion,
        packageSpec: plan.packageSpec,
        registry: plan.registry,
        integrity: plan.integrity,
      },
    },
  ];

  if (!stages[0].ok) {
    return {
      ok: false,
      mode: "fixture-npm-install-pipeline",
      reason: stages[0].reason,
      fixtureOnly: true,
      willExecute: false,
      plan,
      startedAt,
      completedAt: new Date().toISOString(),
      stages,
    };
  }

  if (!plan.canRun) {
    return {
      ok: false,
      mode: "fixture-npm-install-pipeline",
      reason: plan.blockers[0] || "npm-fixture-blocked",
      fixtureOnly: true,
      willExecute: false,
      plan,
      startedAt,
      completedAt: new Date().toISOString(),
      stages,
    };
  }

  const installResult = await runInstallerSpawnFixture(plan.commandPlan, {
    fixtureRoot: plan.fixtureRoot,
    fixtureExecutionEnabled: options.fixtureNpmExecutionEnabled === true,
    allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
    timeoutMs: options.timeoutMs || npmPlan.timeoutMs,
  });
  stages.push({
    name: "npm-install",
    ok: installResult.ok === true,
    reason: installResult.reason,
    willExecute: installResult.willExecute === true,
    result: installResult,
  });
  if (!installResult.ok) {
    return {
      ok: false,
      mode: "fixture-npm-install-pipeline",
      reason: `npm-install:${installResult.reason}`,
      fixtureOnly: true,
      willExecute: installResult.willExecute === true,
      plan,
      startedAt,
      completedAt: new Date().toISOString(),
      stages,
    };
  }

  const verifyResult = await runFixtureCommandVerify(plan.verifyPlan, {
    fixtureRoot: plan.fixtureRoot,
    fixtureCommandVerifyEnabled: options.fixtureNpmVerifyEnabled === true,
    allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
    verifyTimeoutMs: options.verifyTimeoutMs || npmPlan.verifyTimeoutMs,
  });
  stages.push({
    name: "verify",
    ok: verifyResult.ok === true,
    reason: verifyResult.reason,
    willExecute: verifyResult.willExecute === true,
    result: verifyResult,
  });

  return {
    ok: verifyResult.ok === true,
    mode: "fixture-npm-install-pipeline",
    reason: verifyResult.ok ? "fixture-npm-install-verified" : `verify:${verifyResult.reason}`,
    fixtureOnly: true,
    willExecute: stages.some((stage) => stage.willExecute === true),
    plan,
    startedAt,
    completedAt: new Date().toISOString(),
    stages,
  };
}

function buildPathRepairContract() {
  const realPathRepairEnabled = false;
  return {
    mode: "path-repair-contract",
    realPathRepair: {
      implemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      enabled: realPathRepairEnabled,
      canReadSystemPath: false,
      canWriteUserPath: realPathRepairEnabled,
      canWriteMachinePath: false,
      willMutateSystem: realPathRepairEnabled,
      blocker: realPathRepairEnabled ? "" : "real-path-repair-requires-separate-gated-handoff",
      description: REAL_INSTALL_EXECUTOR_IMPLEMENTED
        ? "Real PATH repair remains a separate gated handoff after install and verify evidence; it is not part of arbitrary command execution."
        : "Real PATH repair remains blocked; no user or machine environment variables are changed in normal one-click install.",
    },
    fixturePathRepair: {
      implemented: true,
      enabledByDefault: false,
      fixtureOnly: true,
      requiresExplicitEnablement: true,
      allowedStages: ["snapshot", "repair", "verify-command-resolution"],
      boundary: "fixture PATH repair may only write a path snapshot file inside fixtureRoot",
      canMutateSystem: false,
      description: "Fixture PATH repair proves missing-command recovery without changing Windows environment variables.",
    },
    invariants: [
      "PATH snapshot must be captured before repair",
      "fixture PATH repair must be explicitly enabled",
      "repair entries must stay inside fixtureRoot",
      "post-repair command resolution must pass before the next item can start",
      "real PATH mutation requires a separate gated handoff and must not be hidden inside installer or npm execution",
    ],
  };
}

function buildTransactionLogContract() {
  const realTransactionLoggingEnabled = REAL_INSTALL_EXECUTOR_IMPLEMENTED;
  return {
    mode: "transaction-log-contract",
    realTransactionLogging: {
      implemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      enabled: realTransactionLoggingEnabled,
      canWriteInstallLogs: realTransactionLoggingEnabled,
      canWriteSnapshots: realTransactionLoggingEnabled,
      canWriteRollbackPlan: false,
      willMutateSystem: false,
      blocker: realTransactionLoggingEnabled ? "" : "real-executor-not-implemented",
      description: REAL_INSTALL_EXECUTOR_IMPLEMENTED
        ? "Real install transaction logging is implemented for guarded real install jobs and writes only inside the app runtime log roots."
        : "Real install transaction logging remains blocked until the real executor is implemented and authorized.",
    },
    fixtureTransactionLogging: {
      implemented: true,
      enabledByDefault: false,
      fixtureOnly: true,
      requiresExplicitEnablement: true,
      allowedStages: ["before-snapshot", "stage-log", "after-snapshot", "resume-hint"],
      boundary: "fixture transaction logging may only write files inside fixtureRoot",
      canMutateSystem: false,
      description: "Fixture transaction logging proves snapshots, stdout/stderr, event logs, and resume hints without running real installers.",
    },
    invariants: [
      "before snapshot must be written before any mutating stage",
      "stdout and stderr logs must be captured for each install stage",
      "events.jsonl must record stage start, success, and failure",
      "resume hint must be written when a retryable stage fails",
      "transaction files must stay inside fixtureRoot",
      "real transaction logging must stay inside the app runtime roots and must be attached to a single real install run",
    ],
  };
}

function buildFixtureTransactionLogPlan(transactionPlan = {}, options = {}) {
  const fixtureRoot = options.fixtureRoot ? resolve(options.fixtureRoot) : "";
  const transactionDir = transactionPlan.transactionDir
    ? resolve(fixtureRoot, transactionPlan.transactionDir)
    : resolve(fixtureRoot || ".", "transaction");
  const itemId = transactionPlan.itemId || "fixture-item";
  const stageName = transactionPlan.stageName || "install";
  const retryable = transactionPlan.retryable !== false;
  const simulateFailure = transactionPlan.simulateFailure === true;
  const blockers = [];

  if (!fixtureRoot) blockers.push("transaction-log: fixture root missing");
  if (options.fixtureTransactionLoggingEnabled !== true) blockers.push("transaction-log: fixture logging disabled");
  if (fixtureRoot && !isPathInside(fixtureRoot, transactionDir)) {
    blockers.push("transaction-log: transaction dir must be inside fixture root");
  }
  if (!itemId) blockers.push("transaction-log: item id missing");
  if (!stageName) blockers.push("transaction-log: stage name missing");

  const files = {
    beforeSnapshot: join(transactionDir, "before-snapshot.json"),
    afterSnapshot: join(transactionDir, "after-snapshot.json"),
    stdout: join(transactionDir, "install.stdout.log"),
    stderr: join(transactionDir, "install.stderr.log"),
    events: join(transactionDir, "events.jsonl"),
    resumeHint: join(transactionDir, "resume-hint.json"),
  };
  for (const filePath of Object.values(files)) {
    if (fixtureRoot && !isPathInside(fixtureRoot, filePath)) {
      blockers.push("transaction-log: output file must be inside fixture root");
      break;
    }
  }

  return {
    mode: "fixture-transaction-log-plan",
    fixtureOnly: true,
    canWrite: blockers.length === 0,
    willWrite: blockers.length === 0 && options.fixtureTransactionLoggingEnabled === true,
    willExecute: blockers.length === 0 && options.fixtureTransactionLoggingEnabled === true,
    fixtureRoot,
    transactionDir,
    itemId,
    stageName,
    retryable,
    simulateFailure,
    files,
    blockers,
    message: blockers.length
      ? "Fixture transaction logging is blocked; no transaction files will be written."
      : "Fixture transaction logging may write only inside the fixture transaction directory.",
  };
}

async function writeJsonFile(filePath, payload) {
  await mkdir(resolve(filePath, ".."), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

function buildFixtureRunLockPlan(lock = {}, options = {}) {
  const fixtureRoot = resolve(options.fixtureRoot || "");
  const lockFile = resolve(fixtureRoot || ".", lock.lockFile || lock.fileName || "run.lock");
  const enabled = options.fixtureRunLockEnabled === true;
  const ttlMs = Number(lock.ttlMs || options.ttlMs || 30 * 60 * 1000);
  const blockers = [];

  if (!fixtureRoot) blockers.push("run-lock: fixture root missing");
  if (!enabled) blockers.push("run-lock: fixture lock disabled");
  if (!isPathInside(fixtureRoot, lockFile)) blockers.push("run-lock: lock file must be inside fixture root");
  if (!Number.isFinite(ttlMs) || ttlMs < 1000 || ttlMs > 24 * 60 * 60 * 1000) {
    blockers.push("run-lock: ttl must be between 1000 and 86400000 ms");
  }

  return {
    mode: "fixture-run-lock-plan",
    fixtureOnly: true,
    enabled,
    canAcquire: blockers.length === 0,
    willAcquire: blockers.length === 0 && enabled,
    willMutateSystem: false,
    runId: lock.runId || options.runId || "",
    owner: lock.owner || options.owner || "fixture-runner",
    lockFile,
    fixtureRoot,
    ttlMs: Number.isFinite(ttlMs) ? ttlMs : 30 * 60 * 1000,
    staleAfterMs: Number.isFinite(ttlMs) ? ttlMs : 30 * 60 * 1000,
    blockers,
    message: blockers.length
      ? "Fixture run lock is blocked; no lock file will be written."
      : "Fixture run lock can be acquired for local executor tests only.",
  };
}

async function readFixtureRunLock(lockFile) {
  try {
    return JSON.parse(await readFile(lockFile, "utf8"));
  } catch {
    return null;
  }
}

function fixtureRunLockExpired(lockPayload = {}, nowMs = Date.now()) {
  const acquiredAtMs = Date.parse(lockPayload.acquiredAt || "");
  const ttlMs = Number(lockPayload.ttlMs || 0);
  return Number.isFinite(acquiredAtMs) && Number.isFinite(ttlMs) && ttlMs > 0
    ? nowMs - acquiredAtMs > ttlMs
    : false;
}

async function acquireFixtureRunLock(lock = {}, options = {}) {
  const plan = buildFixtureRunLockPlan(lock, options);
  if (!plan.canAcquire) {
    return {
      ok: false,
      reason: plan.blockers[0] || "run-lock-blocked",
      willAcquire: false,
      acquired: false,
      plan,
      existing: null,
    };
  }

  await mkdir(resolve(plan.lockFile, ".."), { recursive: true });
  const now = new Date().toISOString();
  const payload = {
    mode: "fixture-run-lock",
    runId: plan.runId || randomUUID(),
    owner: plan.owner,
    acquiredAt: now,
    updatedAt: now,
    ttlMs: plan.ttlMs,
    lockFile: plan.lockFile,
    fixtureOnly: true,
  };

  try {
    const handle = await open(plan.lockFile, "wx");
    try {
      await handle.writeFile(`${JSON.stringify(payload, null, 2)}\n`, "utf8");
    } finally {
      await handle.close();
    }
    return {
      ok: true,
      reason: "run-lock-acquired",
      willAcquire: true,
      acquired: true,
      plan,
      lock: payload,
      existing: null,
    };
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    const existing = await readFixtureRunLock(plan.lockFile);
    if (existing && fixtureRunLockExpired(existing, options.nowMs || Date.now())) {
      await unlink(plan.lockFile).catch(() => {});
      const retry = await acquireFixtureRunLock(lock, {
        ...options,
        recoveredStaleLock: true,
      });
      return {
        ...retry,
        reason: retry.ok ? "stale-run-lock-recovered" : retry.reason,
        recoveredStaleLock: retry.ok === true,
        staleLock: existing,
      };
    }
    return {
      ok: false,
      reason: "run-lock-already-held",
      willAcquire: false,
      acquired: false,
      plan,
      existing,
    };
  }
}

async function releaseFixtureRunLock(lock = {}, options = {}) {
  const plan = buildFixtureRunLockPlan(lock, {
    ...options,
    fixtureRunLockEnabled: options.fixtureRunLockEnabled === true,
  });
  if (!plan.fixtureRoot || !isPathInside(plan.fixtureRoot, plan.lockFile)) {
    return {
      ok: false,
      reason: "run-lock: lock file must be inside fixture root",
      willRelease: false,
      released: false,
      plan,
    };
  }

  const existing = await readFixtureRunLock(plan.lockFile);
  if (!existing) {
    return {
      ok: true,
      reason: "run-lock-not-present",
      willRelease: false,
      released: false,
      plan,
    };
  }

  if (lock.runId && existing.runId && lock.runId !== existing.runId && options.force !== true) {
    return {
      ok: false,
      reason: "run-lock-owned-by-another-run",
      willRelease: false,
      released: false,
      plan,
      existing,
    };
  }

  await unlink(plan.lockFile);
  return {
    ok: true,
    reason: "run-lock-released",
    willRelease: true,
    released: true,
    plan,
    existing,
  };
}

async function appendJsonLine(filePath, payload) {
  await mkdir(resolve(filePath, ".."), { recursive: true });
  await appendFile(filePath, `${JSON.stringify(payload)}\n`, "utf8");
}

async function runFixtureTransactionLogPipeline(transactionPlan = {}, options = {}) {
  const startedAt = new Date().toISOString();
  const plan = buildFixtureTransactionLogPlan(transactionPlan, options);
  const stages = [
    {
      name: "before-snapshot",
      ok: Boolean(plan.fixtureRoot && isPathInside(plan.fixtureRoot, plan.files.beforeSnapshot || "")),
      reason: plan.fixtureRoot ? "before-snapshot-ready" : "before-snapshot-fixture-root-missing",
      willExecute: false,
      result: {
        filePath: plan.files.beforeSnapshot,
      },
    },
  ];

  if (!plan.canWrite) {
    return {
      ok: false,
      mode: "fixture-transaction-log-pipeline",
      reason: plan.blockers[0] || "transaction-log-fixture-blocked",
      fixtureOnly: true,
      willExecute: false,
      plan,
      startedAt,
      completedAt: new Date().toISOString(),
      stages,
    };
  }

  await mkdir(plan.transactionDir, { recursive: true });
  await writeJsonFile(plan.files.beforeSnapshot, {
    mode: "fixture-before-snapshot",
    itemId: plan.itemId,
    stageName: plan.stageName,
    capturedAt: new Date().toISOString(),
    captures: ["env-check-result", "PATH", "tool-version", "job-state"],
  });
  await appendJsonLine(plan.files.events, {
    time: new Date().toISOString(),
    itemId: plan.itemId,
    stage: plan.stageName,
    state: "started",
  });

  const stdoutText = transactionPlan.stdoutText || `fixture ${plan.stageName} stdout\n`;
  const stderrText = plan.simulateFailure
    ? (transactionPlan.stderrText || `fixture ${plan.stageName} failed\n`)
    : (transactionPlan.stderrText || "");
  await writeFile(plan.files.stdout, stdoutText, "utf8");
  await writeFile(plan.files.stderr, stderrText, "utf8");
  stages.push({
    name: "stage-log",
    ok: !plan.simulateFailure,
    reason: plan.simulateFailure ? "fixture-stage-failed" : "fixture-stage-logged",
    willExecute: true,
    result: {
      stdout: plan.files.stdout,
      stderr: plan.files.stderr,
    },
  });

  if (plan.simulateFailure) {
    await appendJsonLine(plan.files.events, {
      time: new Date().toISOString(),
      itemId: plan.itemId,
      stage: plan.stageName,
      state: "failed",
      retryable: plan.retryable,
    });
    if (plan.retryable) {
      await writeJsonFile(plan.files.resumeHint, {
        mode: "fixture-resume-hint",
        itemId: plan.itemId,
        failedStage: plan.stageName,
        retryable: true,
        resumeFrom: plan.transactionDir,
        createdAt: new Date().toISOString(),
      });
    }
    stages.push({
      name: "resume-hint",
      ok: plan.retryable,
      reason: plan.retryable ? "resume-hint-written" : "resume-not-retryable",
      willExecute: plan.retryable,
      result: {
        filePath: plan.retryable ? plan.files.resumeHint : "",
      },
    });
    return {
      ok: false,
      mode: "fixture-transaction-log-pipeline",
      reason: "fixture-stage-failed",
      fixtureOnly: true,
      willExecute: true,
      retryable: plan.retryable,
      plan,
      startedAt,
      completedAt: new Date().toISOString(),
      stages,
    };
  }

  await writeJsonFile(plan.files.afterSnapshot, {
    mode: "fixture-after-snapshot",
    itemId: plan.itemId,
    stageName: plan.stageName,
    capturedAt: new Date().toISOString(),
    verified: true,
  });
  await appendJsonLine(plan.files.events, {
    time: new Date().toISOString(),
    itemId: plan.itemId,
    stage: plan.stageName,
    state: "completed",
  });
  stages.push({
    name: "after-snapshot",
    ok: true,
    reason: "after-snapshot-written",
    willExecute: true,
    result: {
      filePath: plan.files.afterSnapshot,
    },
  });

  return {
    ok: true,
    mode: "fixture-transaction-log-pipeline",
    reason: "fixture-transaction-logged",
    fixtureOnly: true,
    willExecute: true,
    retryable: false,
    plan,
    startedAt,
    completedAt: new Date().toISOString(),
    stages,
  };
}

function normalizePathEntries(entries = []) {
  return (Array.isArray(entries) ? entries : [])
    .map((entry) => String(entry || "").trim())
    .filter(Boolean);
}

function dedupePathEntries(entries = []) {
  const seen = new Set();
  const result = [];
  for (const entry of normalizePathEntries(entries)) {
    const key = process.platform === "win32" ? entry.toLowerCase() : entry;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(entry);
  }
  return result;
}

function findCommandInPathEntries(commandName = "", pathEntries = []) {
  if (!commandName) return "";
  const extensions = process.platform === "win32"
    ? [extname(commandName), ".exe", ".cmd", ".bat", ".com"].filter((ext, index, all) => ext && all.indexOf(ext) === index)
    : [extname(commandName)].filter(Boolean);
  for (const pathEntry of normalizePathEntries(pathEntries)) {
    const candidates = extname(commandName)
      ? [join(pathEntry, commandName)]
      : (extensions.length ? extensions : [""]).map((ext) => join(pathEntry, `${commandName}${ext}`));
    for (const candidate of candidates) {
      if (isFile(candidate)) return candidate;
    }
  }
  return "";
}

function buildFixturePathRepairPlan(pathRepairPlan = {}, options = {}) {
  const fixtureRoot = options.fixtureRoot ? resolve(options.fixtureRoot) : "";
  const existingPathEntries = normalizePathEntries(pathRepairPlan.existingPathEntries);
  const rawRequiredEntries = normalizePathEntries(pathRepairPlan.requiredEntries);
  const requiredEntries = rawRequiredEntries.map((entry) => resolve(fixtureRoot, entry));
  const commandChecks = Array.isArray(pathRepairPlan.commandChecks) ? pathRepairPlan.commandChecks : [];
  const snapshotFile = pathRepairPlan.snapshotFile
    ? resolve(fixtureRoot, pathRepairPlan.snapshotFile)
    : resolve(fixtureRoot || ".", "path-snapshot.json");
  const blockers = [];

  if (!fixtureRoot) blockers.push("path-repair: fixture root missing");
  if (options.fixturePathRepairEnabled !== true) blockers.push("path-repair: fixture repair disabled");
  if (!requiredEntries.length) blockers.push("path-repair: required entries missing");
  if (!commandChecks.length) blockers.push("path-repair: command checks missing");
  if (fixtureRoot && !isPathInside(fixtureRoot, snapshotFile)) {
    blockers.push("path-repair: snapshot file must be inside fixture root");
  }
  for (const entry of requiredEntries) {
    if (!fixtureRoot || !isPathInside(fixtureRoot, entry)) {
      blockers.push("path-repair: required entry must be inside fixture root");
      break;
    }
    if (!isDirectory(entry)) {
      blockers.push(`path-repair: required entry missing: ${entry}`);
      break;
    }
  }

  const repairedPathEntries = dedupePathEntries([...existingPathEntries, ...requiredEntries]);
  const commandResolution = commandChecks.map((check) => {
    const command = check.command || check.name || "";
    const before = findCommandInPathEntries(command, existingPathEntries);
    const after = findCommandInPathEntries(command, repairedPathEntries);
    return {
      command,
      before,
      after,
      resolvedBefore: Boolean(before),
      resolvedAfter: Boolean(after),
    };
  });
  const unresolvedAfter = commandResolution.filter((check) => !check.resolvedAfter);
  for (const check of unresolvedAfter) {
    blockers.push(`path-repair: command unresolved after repair: ${check.command || "unknown"}`);
  }

  return {
    mode: "fixture-path-repair-plan",
    fixtureOnly: true,
    canRepair: blockers.length === 0,
    willRepair: blockers.length === 0 && options.fixturePathRepairEnabled === true,
    willExecute: blockers.length === 0 && options.fixturePathRepairEnabled === true,
    fixtureRoot,
    snapshotFile,
    existingPathEntries,
    requiredEntries,
    repairedPathEntries,
    commandChecks,
    commandResolution,
    blockers,
    message: blockers.length
      ? "Fixture PATH repair is blocked; no PATH snapshot will be written."
      : "Fixture PATH repair may write only the fixture snapshot file.",
  };
}

async function runFixturePathRepairPipeline(pathRepairPlan = {}, options = {}) {
  const startedAt = new Date().toISOString();
  const plan = buildFixturePathRepairPlan(pathRepairPlan, options);
  const stages = [
    {
      name: "snapshot",
      ok: Boolean(plan.fixtureRoot && isPathInside(plan.fixtureRoot, plan.snapshotFile || "")),
      reason: plan.fixtureRoot ? "snapshot-ready" : "snapshot-fixture-root-missing",
      willExecute: false,
      result: {
        snapshotFile: plan.snapshotFile,
        existingPathEntries: plan.existingPathEntries,
      },
    },
  ];

  if (!plan.canRepair) {
    return {
      ok: false,
      mode: "fixture-path-repair-pipeline",
      reason: plan.blockers[0] || "path-repair-fixture-blocked",
      fixtureOnly: true,
      willExecute: false,
      plan,
      startedAt,
      completedAt: new Date().toISOString(),
      stages,
    };
  }

  await mkdir(resolve(plan.snapshotFile, ".."), { recursive: true });
  await writeFile(plan.snapshotFile, `${JSON.stringify({
    mode: "fixture-path-repair-snapshot",
    createdAt: new Date().toISOString(),
    existingPathEntries: plan.existingPathEntries,
    requiredEntries: plan.requiredEntries,
    repairedPathEntries: plan.repairedPathEntries,
    commandResolution: plan.commandResolution,
  }, null, 2)}\n`, "utf8");

  stages.push({
    name: "repair",
    ok: true,
    reason: "fixture-path-snapshot-written",
    willExecute: true,
    result: {
      snapshotFile: plan.snapshotFile,
      repairedPathEntries: plan.repairedPathEntries,
    },
  });

  const unresolvedAfter = plan.commandResolution.filter((check) => !check.resolvedAfter);
  stages.push({
    name: "verify-command-resolution",
    ok: unresolvedAfter.length === 0,
    reason: unresolvedAfter.length ? "path-repair-command-unresolved" : "path-repair-verified",
    willExecute: false,
    result: {
      commandResolution: plan.commandResolution,
    },
  });

  return {
    ok: unresolvedAfter.length === 0,
    mode: "fixture-path-repair-pipeline",
    reason: unresolvedAfter.length ? "path-repair-command-unresolved" : "fixture-path-repair-verified",
    fixtureOnly: true,
    willExecute: stages.some((stage) => stage.willExecute === true),
    plan,
    startedAt,
    completedAt: new Date().toISOString(),
    stages,
  };
}

function installerCommandForOperation(operation = {}, localFilePath = "") {
  if (operation.type === "npm") {
    const commandPlan = {
      kind: "npm",
      command: operation.command || "npm",
      args: npmInstallArgsForOperation(operation),
      package: operation.package || "",
      packageVersion: operation.packageVersion || "",
      packageSpec: npmPackageSpec(operation),
      registry: operation.registry || "",
      integrity: operation.integrity || "",
      commandTemplate: operation.commandTemplate || "npm install -g {package}@{version} --registry={registry}",
      timeoutMs: operation.timeoutMs || 600000,
    };
    return {
      ...commandPlan,
      exitCodePolicy: buildInstallerExitCodePolicy(commandPlan, operation),
    };
  }

  if (operation.verifyOnly) {
    return {
      kind: "verify-only",
      command: "",
      args: [],
      timeoutMs: operation.timeoutMs || 30000,
    };
  }

  if (operation.type !== "download") {
    return {
      kind: "unsupported",
      command: "",
      args: [],
      timeoutMs: operation.timeoutMs || 900000,
    };
  }

  const installerType = String(operation.installer?.type || "").toLowerCase();
  const args = Array.isArray(operation.installer?.args) ? operation.installer.args : [];
  const extension = extname(localFilePath).toLowerCase();
  if (installerType.includes("msi") || extension === ".msi") {
    const commandPlan = {
      kind: "msi",
      command: "msiexec.exe",
      args: ["/i", localFilePath, ...args],
      timeoutMs: operation.timeoutMs || 900000,
    };
    return {
      ...commandPlan,
      exitCodePolicy: buildInstallerExitCodePolicy(commandPlan, operation),
    };
  }

  const commandPlan = {
    kind: "exe",
    command: localFilePath,
    args,
    timeoutMs: operation.timeoutMs || 900000,
  };
  return {
    ...commandPlan,
    exitCodePolicy: buildInstallerExitCodePolicy(commandPlan, operation),
  };
}

function safeFileNameForDownload(input = "", fallback = "installer.bin") {
  const raw = String(input || "").trim();
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^\.+$/, "")
    .replace(/^-+$/, "")
    .trim()
    .slice(0, 180);
  return cleaned || fallback;
}

function fileNameFromUrl(url = "", fallback = "installer.bin") {
  try {
    const parsed = new URL(url);
    const name = decodeURIComponent(basename(parsed.pathname || ""));
    return safeFileNameForDownload(name, fallback);
  } catch {
    return safeFileNameForDownload("", fallback);
  }
}

function isPathInside(parent, child) {
  const parentPath = resolve(parent);
  const childPath = resolve(child);
  const childRelativePath = relative(parentPath, childPath);
  return childRelativePath === "" || (
    Boolean(childRelativePath) &&
    !childRelativePath.startsWith("..") &&
    !isAbsolute(childRelativePath)
  );
}

function buildDownloadCachePlan(operation = {}, cacheRoot = "env/cache") {
  const issues = [];
  if (operation.type !== "download") {
    return {
      required: false,
      ready: true,
      issues,
    };
  }

  const url = operation.download?.url || "";
  let protocol = "";
  try {
    protocol = new URL(url).protocol;
  } catch {
    protocol = "";
  }
  if (!["http:", "https:"].includes(protocol)) {
    issues.push("download: url must be http or https direct URL");
  }

  const fileName = safeFileNameForDownload(
    operation.download?.fileName || fileNameFromUrl(url),
    "installer.bin",
  );
  const root = resolve(cacheRoot || "env/cache");
  const filePath = resolve(root, fileName);
  const safePath = isPathInside(root, filePath);
  if (!safePath) {
    issues.push("download: cache path escapes cache root");
  }

  const checksum = operation.download?.checksum || {};
  const checksumValue = normalizeChecksumValue(checksum);
  if (!checksumValue) {
    issues.push("download: checksum");
  }

  return {
    required: true,
    ready: issues.length === 0,
    url,
    protocol,
    fileName,
    cacheRoot: root,
    filePath,
    safePath,
    checksum: {
      type: checksum.type || "sha256",
      value: checksumValue,
    },
    issues,
  };
}

function isLoopbackHostname(hostname = "") {
  const host = String(hostname || "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

function isLoopbackDownloadUrl(url = "") {
  try {
    const parsed = new URL(url);
    return isLoopbackHostname(parsed.hostname);
  } catch {
    return false;
  }
}

function firstDownloadBlocker(blockers = []) {
  const blocker = blockers.find((entry) => typeof entry === "string" && entry.startsWith("download: "));
  return blocker ? blocker.replace(/^download:\s*/, "") : "download-blocked";
}

function sourceReadinessIssues(sourceName, source = {}) {
  return sourceReadinessChecks(sourceName, source)
    .filter((check) => check.required === true && check.ready !== true)
    .map((check) => `${sourceName}: ${check.key}`);
}

function isHttpDownloadUrl(url = "") {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isSafeInstallerFileName(fileName = "") {
  const safeName = safeFileNameForDownload(fileName);
  return Boolean(fileName) &&
    safeName === fileName &&
    !/[\\/]/.test(fileName) &&
    fileName !== "." &&
    fileName !== "..";
}

function isSha256Value(value = "") {
  return /^[a-f0-9]{64}$/i.test(String(value || "").trim());
}

function isNpmIntegrityValue(value = "") {
  return /^sha(256|384|512)-[A-Za-z0-9+/=]+$/.test(String(value || "").trim());
}

function isIsoDateValue(value = "") {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "").trim());
}

function provenanceChecks(sourceName, source = {}) {
  const provenance = source.provenance || {};
  const referenceUrlReady = Boolean(provenance.referenceUrl) && isHttpDownloadUrl(provenance.referenceUrl);
  const verifiedAtReady = isIsoDateValue(provenance.verifiedAt || "");
  const methodReady = Boolean(provenance.verificationMethod);
  return [
    {
      key: "provenance.referenceUrl",
      source: sourceName,
      required: true,
      ready: referenceUrlReady,
      value: provenance.referenceUrl || "",
      detail: referenceUrlReady ? "" : "source evidence URL must be an http(s) URL before real install",
    },
    {
      key: "provenance.verifiedAt",
      source: sourceName,
      required: true,
      ready: verifiedAtReady,
      value: provenance.verifiedAt || "",
      detail: verifiedAtReady ? "" : "source evidence verifiedAt must be YYYY-MM-DD before real install",
    },
    {
      key: "provenance.verificationMethod",
      source: sourceName,
      required: true,
      ready: methodReady,
      value: provenance.verificationMethod || "",
      detail: methodReady ? "" : "source evidence verification method is required before real install",
    },
  ];
}

function sourceReadinessChecks(sourceName, source = {}) {
  const checks = [];
  const type = source?.type || "";

  if (!type) {
    checks.push({
      key: "installSource",
      source: sourceName,
      required: true,
      ready: false,
      detail: "missing install source",
    });
    return checks;
  }

  checks.push({
    key: "installSource",
    source: sourceName,
    required: true,
    ready: true,
    value: type,
  });
  checks.push(...provenanceChecks(sourceName, source));

  if (type === "download") {
    const directUrlReady = Boolean(source.directUrl) && isHttpDownloadUrl(source.directUrl);
    const fileNameReady = isSafeInstallerFileName(source.fileName || "");
    const checksumRequired = source.checksum?.requiredBeforeRealInstall !== false;
    const checksumValue = source.checksum?.value || "";
    const checksumReady = !checksumRequired || isSha256Value(checksumValue);
    checks.push({
      key: "directUrl",
      source: sourceName,
      required: true,
      ready: directUrlReady,
      value: source.directUrl || "",
      detail: directUrlReady ? "direct download URL pinned" : "direct download URL must be an http(s) URL before real install",
    });
    checks.push({
      key: "fileName",
      source: sourceName,
      required: true,
      ready: fileNameReady,
      value: source.fileName || "",
      detail: fileNameReady ? "installer file name pinned" : "installer file name must be pinned and path-safe before real install",
    });
    checks.push({
      key: "checksum",
      source: sourceName,
      required: checksumRequired,
      ready: checksumReady,
      value: checksumValue,
      algorithm: source.checksum?.type || "sha256",
      detail: checksumReady ? "" : "sha256 checksum must be a 64-character hex value before real install",
    });
    const argsRequired = source.installer?.argsRequiredBeforeRealInstall === true;
    checks.push({
      key: "silentInstallerArgs",
      source: sourceName,
      required: argsRequired,
      ready: !argsRequired || Boolean(source.installer?.args?.length),
      value: Array.isArray(source.installer?.args) ? source.installer.args : [],
      installerType: source.installer?.type || "",
      detail: argsRequired && !source.installer?.args?.length ? "silent installer args are required before real install" : "",
    });
  }

  if (type === "npm") {
    const versionRequired = source.packageVersionRequiredBeforeRealInstall === true;
    const packageVersionReady = !versionRequired || Boolean(source.packageVersion);
    checks.push({
      key: "packageVersion",
      source: sourceName,
      required: versionRequired,
      ready: packageVersionReady,
      value: source.packageVersion || "",
      package: source.package || "",
      detail: packageVersionReady ? "" : "npm package version must be pinned before real install",
    });
    const integrityRequired = source.lockfileIntegrityRequiredBeforeRealInstall === true;
    const integrityReady = !integrityRequired || isNpmIntegrityValue(source.integrity || "");
    checks.push({
      key: "packageIntegrity",
      source: sourceName,
      required: integrityRequired,
      ready: integrityReady,
      value: source.integrity || "",
      registry: source.registry || "",
      detail: integrityReady ? "" : "npm package integrity must be pinned in sha256/sha384/sha512 format before real install",
    });
  }

  if (type === "bundled-with-node") {
    checks.push({
      key: "bundledWithNode",
      source: sourceName,
      required: true,
      ready: true,
      value: source.source || "node",
      detail: "verified through Node.js installation and npm commands",
    });
  }

  if (type === "manual") {
    checks.push({
      key: "manualOfficialUrl",
      source: sourceName,
      required: true,
      ready: Boolean(source.url) && isHttpDownloadUrl(source.url),
      value: source.url || "",
      detail: "manual/recommended apps must open an official http(s) install page",
    });
  }

  return checks;
}

function readinessStatus(checks = []) {
  return checks.every((check) => check.required !== true || check.ready === true) ? "ready" : "missing";
}

function buildManifestReadinessMatrix(manifest) {
  const primarySource = manifest.defaultSource || "domestic";
  const fallbackSource = manifest.fallbackSource || "global";
  const rows = (manifest.items || []).map((item) => {
    const install = item.install || {};
    const primary = install[primarySource] || install.domestic || {};
    const fallback = install[fallbackSource] || install.global || {};
    const itemChecks = [
      {
        key: "targetVersion",
        required: item.targetVersionRequiredBeforeRealInstall === true,
        ready: item.targetVersionRequiredBeforeRealInstall !== true || Boolean(item.targetVersion),
        value: item.targetVersion || "",
        detail: item.targetVersionRequiredBeforeRealInstall === true && !item.targetVersion
          ? "target version must be pinned before real install"
          : "",
      },
      {
        key: "postInstallVerify",
        required: true,
        ready: Boolean(item.verify?.type || item.verify?.command || item.verify?.commands?.length),
        value: item.verify || {},
        detail: "real install must verify after each item",
      },
    ];
    const sourceChecks = [
      ...sourceReadinessChecks(primarySource, primary),
      ...(fallbackSource && fallbackSource !== primarySource && fallback?.type
        ? sourceReadinessChecks(fallbackSource, fallback)
        : []),
    ];
    const checks = [...itemChecks, ...sourceChecks];
    const missingChecks = checks.filter((check) => check.required === true && check.ready !== true);
    const sourceAttempts = buildSourceAttempts({
      primarySource,
      fallbackSource,
      domestic: primary,
      global: fallback,
      manifest,
    });

    return {
      id: item.id,
      name: item.name,
      order: item.order,
      required: item.required !== false,
      installScope: item.installScope || "",
      requiresAdmin: item.requiresAdmin ?? "",
      sourceOrder: [primarySource, fallbackSource].filter(Boolean),
      sourceAttempts,
      status: readinessStatus(checks),
      readyForRealInstall: missingChecks.length === 0,
      missingCheckCount: missingChecks.length,
      missingChecks,
      checks,
    };
  });
  const blockingRows = rows.filter((row) => row.required && !row.readyForRealInstall);
  const missingCheckCount = rows.reduce((total, row) => total + row.missingCheckCount, 0);
  return {
    mode: "real-install-readiness-matrix",
    itemCount: rows.length,
    blockingCount: blockingRows.length,
    missingCheckCount,
    sourceOrder: [primarySource, fallbackSource].filter(Boolean),
    readyForRealInstall: blockingRows.length === 0,
    rows,
  };
}

function buildSourceAttempts({ primarySource, fallbackSource, domestic, global, manifest }) {
  const primaryIssues = sourceReadinessIssues(primarySource, domestic);
  const fallbackIssues = sourceReadinessIssues(fallbackSource, global);
  const primaryReady = primaryIssues.length === 0;
  const fallbackReady = fallbackIssues.length === 0;
  const attempts = [
    {
      source: primarySource,
      sourceName: domestic?.source || primarySource,
      type: domestic?.type || "",
      action: installActionForSource(domestic),
      timeoutMs: domestic?.timeoutMs || manifest.defaults?.installTimeoutMs || 900000,
      readyForRealInstall: primaryReady,
      result: primaryReady ? "ready" : "dry-run-unready",
      issues: primaryIssues,
    },
  ];

  if (fallbackSource && fallbackSource !== primarySource && global?.type) {
    attempts.push({
      source: fallbackSource,
      sourceName: global?.source || fallbackSource,
      type: global?.type || "",
      action: installActionForSource(global),
      timeoutMs: global?.timeoutMs || manifest.defaults?.installTimeoutMs || 900000,
      readyForRealInstall: fallbackReady,
      result: primaryReady ? "standby-fallback" : "fallback-after-primary-unready",
      issues: fallbackIssues,
    });
  }

  return attempts;
}

function installValidationForItem(item, domestic, global) {
  const missing = [
    ...sourceReadinessIssues("domestic", domestic),
    ...sourceReadinessIssues("global", global),
  ];

  if (item.targetVersionRequiredBeforeRealInstall && !item.targetVersion) {
    missing.push("targetVersion");
  }

  return {
    readyForRealInstall: missing.length === 0,
    missingBeforeRealInstall: missing,
  };
}

function validateManifestDependencies(manifest) {
  const items = manifest.items || [];
  const itemById = new Map(items.map((item) => [item.id, item]));
  const issues = [];

  for (const item of items) {
    if (!item.id) {
      issues.push({ type: "missing-id", itemId: "", message: "manifest item is missing id" });
      continue;
    }
    const dependencies = item.dependsOn || [];
    if (!Array.isArray(dependencies)) {
      issues.push({ type: "invalid-dependsOn", itemId: item.id, message: `${item.id} dependsOn must be an array` });
      continue;
    }
    for (const dependencyId of dependencies) {
      const dependency = itemById.get(dependencyId);
      if (!dependency) {
        issues.push({
          type: "missing-dependency",
          itemId: item.id,
          dependencyId,
          message: `${item.id} depends on missing item ${dependencyId}`,
        });
        continue;
      }
      if ((dependency.order || 0) >= (item.order || 0)) {
        issues.push({
          type: "dependency-order",
          itemId: item.id,
          dependencyId,
          message: `${item.id} dependency ${dependencyId} must have a lower order`,
        });
      }
    }
  }

  const visiting = new Set();
  const visited = new Set();

  function visit(id, path = []) {
    if (visiting.has(id)) {
      issues.push({
        type: "dependency-cycle",
        itemId: id,
        cycle: [...path, id],
        message: `dependency cycle detected: ${[...path, id].join(" -> ")}`,
      });
      return;
    }
    if (visited.has(id)) return;
    const item = itemById.get(id);
    if (!item) return;
    visiting.add(id);
    for (const dependencyId of item.dependsOn || []) {
      visit(dependencyId, [...path, id]);
    }
    visiting.delete(id);
    visited.add(id);
  }

  for (const item of items) {
    visit(item.id);
  }

  return {
    ok: issues.length === 0,
    issues,
  };
}

function validateManifestForRealInstall(manifest) {
  const dependencyValidation = validateManifestDependencies(manifest);
  const readinessMatrix = buildManifestReadinessMatrix(manifest);
  const items = (manifest.items || []).map((item) => {
    const install = item.install || {};
    const primarySource = manifest.defaultSource || "domestic";
    const fallbackSource = manifest.fallbackSource || "global";
    const domestic = install[primarySource] || install.domestic || {};
    const global = install[fallbackSource] || install.global || {};
    const validation = installValidationForItem(item, domestic, global);
    return {
      id: item.id,
      name: item.name,
      order: item.order,
      required: item.required !== false,
      installScope: item.installScope || "",
      requiresAdmin: item.requiresAdmin ?? "",
      readyForRealInstall: validation.readyForRealInstall,
      missingBeforeRealInstall: validation.missingBeforeRealInstall,
    };
  });
  const blockingItems = items.filter((item) => item.required && !item.readyForRealInstall);
  const readyForRealInstall = manifest.realInstallEnabled === true && blockingItems.length === 0 && dependencyValidation.ok;
  return {
    manifestVersion: manifest.version,
    schemaVersion: manifest.schemaVersion || "",
    realInstallEnabled: manifest.realInstallEnabled === true,
    readyForRealInstall,
    defaultSource: manifest.defaultSource || "domestic",
    fallbackSource: manifest.fallbackSource || "global",
    blockingCount: blockingItems.length,
    blockingItems,
    dependencyValidation,
    readinessMatrix,
    items,
    message: readyForRealInstall
      ? "manifest 已满足真实安装前置条件"
      : "真实安装仍未就绪：realInstallEnabled 必须开启，且所有必需项需要补齐直链、checksum、固定版本或包完整性。",
  };
}

function buildRealInstallGate(manifest) {
  const readiness = validateManifestForRealInstall(manifest);
  const blockers = [];

  if (!readiness.realInstallEnabled) {
    blockers.push({
      type: "real-install-disabled",
      message: "真实安装开关仍为 false；没有用户明确授权前不能执行下载安装。",
    });
  }

  if (!readiness.dependencyValidation?.ok) {
    for (const issue of readiness.dependencyValidation?.issues || []) {
      blockers.push({
        type: "manifest-dependency-invalid",
        itemId: issue.itemId || "",
        dependencyId: issue.dependencyId || "",
        message: issue.message || "环境清单依赖关系无效",
      });
    }
  }

  for (const item of readiness.blockingItems || []) {
    blockers.push({
      type: "manifest-item-unready",
      itemId: item.id,
      name: item.name,
      missingBeforeRealInstall: item.missingBeforeRealInstall || [],
      message: `${item.name || item.id} 真实安装字段未补齐`,
    });
  }

  return {
    allowed: readiness.readyForRealInstall,
    realInstallEnabled: readiness.realInstallEnabled,
    readyForRealInstall: readiness.readyForRealInstall,
    blockers,
    readiness,
    message: readiness.readyForRealInstall
      ? "真实安装前置条件已满足"
      : "真实安装已被安全闸门阻止：必须先获得用户授权，并补齐版本、直链、hash、静默参数和安装后校验。",
  };
}

function buildRealInstallExecutionGate(manifest, options = {}) {
  const manifestGate = buildRealInstallGate(manifest);
  const authorizationTicket = options.authorizationTicket || buildRealInstallAuthorizationTicket(
    manifest,
    options.targetIds || [],
    options,
  );
  const blockers = [...manifestGate.blockers];

  if (!REAL_INSTALL_EXECUTOR_IMPLEMENTED) {
    blockers.push({
      type: "real-executor-not-implemented",
      message: "Real install executor implementation is disabled in this build.",
    });
  }

  if (options.userAuthorized !== true) {
    blockers.push({
      type: "user-authorization-missing",
      message: "用户尚未明确授权真实下载安装。",
    });
  }

  if (options.executorEnabled !== true) {
    blockers.push({
      type: "real-executor-disabled",
      message: "真实安装执行器必须由桌面一键授权流程显式打开；普通请求只允许 dry-run、preflight 和计划验证。",
    });
  }

  if (authorizationTicket.issued !== true) {
    blockers.push({
      type: "authorization-ticket-missing",
      message: "真实安装缺少本次运行的一次性授权票据。",
    });
  }

  if (authorizationTicket.desktopOneClick !== true) {
    blockers.push({
      type: "desktop-one-click-origin-missing",
      message: "Real install must be launched from the desktop environment one-click flow.",
    });
  }

  if (!authorizationTicket.runId || authorizationTicket.runId === "preview-run") {
    blockers.push({
      type: "authorization-run-id-missing",
      message: "Real install ticket must be bound to a concrete runId.",
    });
  }

  if (authorizationTicket.freshEnvironmentCheckReady !== true) {
    blockers.push({
      type: "fresh-environment-check-missing",
      message: "Real install requires a fresh environment check immediately before execution.",
    });
  }

  if (authorizationTicket.expired === true) {
    blockers.push({
      type: "authorization-ticket-expired",
      message: "Real install authorization ticket has expired.",
    });
  }

  if (authorizationTicket.canExecute !== true) {
    blockers.push({
      type: "authorization-ticket-not-executable",
      message: "Real install authorization ticket is not executable.",
    });
  }

  return {
    allowed: blockers.length === 0,
    realInstallEnabled: manifestGate.realInstallEnabled,
    readyForRealInstall: manifestGate.readyForRealInstall,
    executorImplemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    authorizationTicket,
    blockers,
    manifestGate,
    message: blockers.length === 0
      ? "真实安装执行条件已满足"
      : "真实安装执行被阻止：必须同时满足 manifest、安全字段、用户授权和执行器开关。",
  };
}

function realExecutorFlipChecklistCheck(key, label, required, satisfied, blocker = "", detail = "", evidence = {}) {
  return {
    key,
    label,
    required: required === true,
    satisfied: satisfied === true,
    blocker,
    detail,
    evidence,
  };
}

const REQUIRED_REAL_EXECUTOR_RELEASE_SMOKE_SCRIPTS = [
  "scripts/verify-release-sidecar.js",
  "scripts/verify-release-layout.js",
];

const REQUIRED_REAL_EXECUTOR_DESKTOP_SMOKE_SCRIPTS = [
  "scripts/verify-desktop-bootstrap.js",
  "scripts/verify-desktop-env-check.js",
  "scripts/verify-desktop-install-dry-run.js",
  "scripts/verify-desktop-install-recovery.js",
];

function normalizeSmokeEvidence(value) {
  if (value === true) {
    return {
      verified: true,
      scripts: [],
      rawBoolean: true,
    };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {
      verified: false,
      scripts: [],
      rawBoolean: false,
    };
  }
  const scripts = Array.isArray(value.scripts)
    ? value.scripts.map((script) => String(script).replace(/\\/g, "/")).filter(Boolean)
    : [];
  return {
    verified: value.verified === true,
    scripts,
    rawBoolean: false,
    checkedAt: typeof value.checkedAt === "string" ? value.checkedAt : "",
    source: typeof value.source === "string" ? value.source : "",
  };
}

function buildSmokeEvidenceGate(value, requiredScripts = []) {
  const evidence = normalizeSmokeEvidence(value);
  const scriptSet = new Set(evidence.scripts);
  const missingScripts = requiredScripts.filter((script) => !scriptSet.has(script));
  const satisfied = evidence.verified === true && missingScripts.length === 0 && evidence.rawBoolean !== true;
  return {
    ...evidence,
    requiredScripts,
    missingScripts,
    satisfied,
  };
}

function sourceTextIncludes(root, relativeFile, snippets = []) {
  const filePath = join(root, relativeFile);
  let text = "";
  try {
    text = require("node:fs").readFileSync(filePath, "utf8");
  } catch {
    return {
      file: relativeFile,
      exists: false,
      matched: false,
      missingSnippets: snippets,
    };
  }
  const missingSnippets = snippets.filter((snippet) => !text.includes(snippet));
  return {
    file: relativeFile,
    exists: true,
    matched: missingSnippets.length === 0,
    missingSnippets,
  };
}

function readFileIfExists(filePath, encoding = null) {
  try {
    return require("node:fs").readFileSync(filePath, encoding || undefined);
  } catch {
    return null;
  }
}

function buildRealExecutorFlipChecklist(manifest = {}, options = {}) {
  const root = resolve(options.root || process.env.AI_TOOLBOX_APP_ROOT || join(__dirname, ".."));
  const validation = validateManifestForRealInstall(manifest);
  const manifestDataReady = validation.blockingCount === 0 && validation.dependencyValidation?.ok === true;
  const targetIds = Array.isArray(options.targetIds) ? options.targetIds : ["codex"];
  const runId = options.runId || "flip-checklist-preview";
  const authorizationTicket = options.authorizationTicket || buildRealInstallAuthorizationTicket(manifest, targetIds, {
    authorizationPreview: true,
    userAuthorized: options.userAuthorized === true,
    executorEnabled: options.executorEnabled === true,
    desktopOneClick: options.desktopOneClick === true,
    origin: options.origin || REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN,
    runId,
    freshEnvironmentCheckReady: options.freshEnvironmentCheckReady === true,
    nowMs: options.nowMs,
    issuedAtMs: options.issuedAtMs,
    expiresAtMs: options.expiresAtMs,
  });
  const executionGate = buildRealInstallExecutionGate(manifest, {
    ...options,
    targetIds,
    authorizationTicket,
  });
  const plan = buildRealInstallExecutionPlan(manifest, options.results || [], targetIds, {
    ...options,
    runId,
    authorizationTicket,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN,
    freshEnvironmentCheckReady: true,
    manifestGateAllowed: true,
    authorizationTicketExecutable: true,
    commandLogPreparationEnabled: true,
    commandLogsPrepared: true,
    skipLogFileExistenceCheck: true,
    requiredLogFilesExist: true,
    runLockHeld: true,
    adminPolicyKnown: true,
    adminUacApproved: true,
    checksumPassed: true,
    postInstallVerifyReady: true,
    pathRepairHandoffReady: true,
    completionCheckReady: true,
    previousMutationSucceeded: true,
    realCommandRunnerEnabled: true,
    skipFlipChecklist: true,
  });
  const handlerRegistry = plan.executorHandlerRegistry || buildRealInstallExecutorHandlerRegistry(plan);
  const sourcePolicy = plan.runnerAudit?.sourcePolicy || {};
  const releaseManifestPath = join(root, "build", "bin", "env", "manifest.json");
  const sourceManifestPath = join(root, "env", "manifest.json");
  const releaseSidecarPath = join(root, "build", "bin", "sidecars", "env-sidecar.exe");
  const sourceSidecarPath = join(root, "sidecars", "env-sidecar.exe");
  const releaseExePath = join(root, "build", "bin", "AI-Toolbox.exe");
  const releaseManifestText = readFileIfExists(releaseManifestPath, "utf8");
  const sourceManifestText = readFileIfExists(sourceManifestPath, "utf8");
  const releaseSidecarBytes = readFileIfExists(releaseSidecarPath);
  const sourceSidecarBytes = readFileIfExists(sourceSidecarPath);
  const releaseManifestSynced = Boolean(releaseManifestText && sourceManifestText && releaseManifestText === sourceManifestText);
  const releaseSidecarSynced = Boolean(releaseSidecarBytes && sourceSidecarBytes && releaseSidecarBytes.equals(sourceSidecarBytes));
  const frontendGate = sourceTextIncludes(root, "src/app/app.js", [
    'mode === "real-install" && bootstrap.realInstallEnabled === true',
    "payload.realInstall = true",
    "payload.userAuthorized = true",
    "payload.executorEnabled = true",
    "payload.desktopOneClick = true",
    'payload.origin = "desktop-env-one-click"',
  ]);
  const distFrontendGate = sourceTextIncludes(root, "frontend/dist/src/app/app.js", [
    'mode === "real-install" && bootstrap.realInstallEnabled === true',
    "payload.realInstall = true",
    "payload.desktopOneClick = true",
    'payload.origin = "desktop-env-one-click"',
  ]);
  const desktopShellGate = sourceTextIncludes(root, "app.go", [
    'DefaultView:        "env"',
    "EnvironmentFirst:   true",
    'InstallMode:        "real-install"',
    "RealInstallEnabled: true",
    '"AI_TOOLBOX_MANIFEST_PATH="+filepath.Join(spec.AppRoot, "env", "manifest.json")',
  ]);
  const commandSpawnRows = plan.commandSpawnGatePlan?.rows || [];
  const commandSpawnAuditReady = commandSpawnRows.length > 0 &&
    commandSpawnRows.every((row) => row.executionAudit?.canRunNow === true || row.executionAudit?.readyExceptExecutor === true);
  const commandSpawnHasAcceptableBlockers = commandSpawnRows.length > 0 &&
    commandSpawnRows.every((row) => {
      const blockers = row.executionAudit?.blockers || row.blockers || [];
      return blockers.length === 0 || blockers.every((blocker) => blocker === "real-executor-not-implemented");
    });
  const releaseSmokeEvidence = buildSmokeEvidenceGate(
    options.releaseSmokeEvidence || options.releaseSmokeVerified,
    REQUIRED_REAL_EXECUTOR_RELEASE_SMOKE_SCRIPTS,
  );
  const desktopSmokeEvidence = buildSmokeEvidenceGate(
    options.desktopSmokeEvidence || options.desktopSmokeVerified,
    REQUIRED_REAL_EXECUTOR_DESKTOP_SMOKE_SCRIPTS,
  );
  const userDevelopmentAuthorization = options.developmentAuthorized !== false;

  const checks = [
    realExecutorFlipChecklistCheck(
      "development-authorized",
      "Product owner authorized real executor development",
      true,
      userDevelopmentAuthorization,
      "development-authorization-missing",
      "This is development authorization, not a reusable per-run install ticket.",
    ),
    realExecutorFlipChecklistCheck(
      "manifest-real-install-enabled",
      "Manifest realInstallEnabled is true",
      true,
      manifest.realInstallEnabled === true,
      "real-install-disabled",
      "Flip this only after the rest of this checklist is green.",
      { realInstallEnabled: manifest.realInstallEnabled === true },
    ),
    realExecutorFlipChecklistCheck(
      "manifest-ready-for-real-install",
      "Manifest has pinned versions, direct URLs, checksums, silent args, npm integrity, and verify",
      true,
      manifestDataReady === true,
      "manifest-not-ready",
      "Every required install source must be complete before real execution.",
      { blockingCount: validation.blockingCount, blockingItems: validation.blockingItems || [] },
    ),
    realExecutorFlipChecklistCheck(
      "executor-constant-implemented",
      "REAL_INSTALL_EXECUTOR_IMPLEMENTED is true",
      true,
      REAL_INSTALL_EXECUTOR_IMPLEMENTED === true,
      "real-executor-not-implemented",
      "This remains the final hard blocker until guarded real spawn is intentionally enabled.",
    ),
    realExecutorFlipChecklistCheck(
      "desktop-one-click-run-authorization",
      "Per-run authorization comes from desktop one-click flow",
      true,
      authorizationTicket.desktopOneClick === true && authorizationTicket.authorizationOrigin === REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN,
      "desktop-one-click-origin-missing",
      "Real install must originate from the desktop environment page one-click button.",
      { origin: authorizationTicket.authorizationOrigin || "", desktopOneClick: authorizationTicket.desktopOneClick === true },
    ),
    realExecutorFlipChecklistCheck(
      "authorization-ticket-issued",
      "Per-run authorization ticket is issued",
      true,
      authorizationTicket.issued === true,
      "authorization-ticket-missing",
      "Each real run needs a fresh ticket bound to runId, targets, manifest, and source order.",
      { ticketId: authorizationTicket.ticketId || "", runId: authorizationTicket.runId || "" },
    ),
    realExecutorFlipChecklistCheck(
      "authorization-ticket-executable",
      "Per-run authorization ticket can execute",
      true,
      authorizationTicket.canExecute === true,
      "authorization-ticket-not-executable",
      "Preview-only tickets must not run real installers.",
      { previewOnly: authorizationTicket.previewOnly === true, canExecute: authorizationTicket.canExecute === true },
    ),
    realExecutorFlipChecklistCheck(
      "fresh-check-attached",
      "Fresh environment check is attached before mutation",
      true,
      authorizationTicket.freshEnvironmentCheckReady === true,
      "fresh-environment-check-missing",
      "The desktop flow must recheck immediately before real install starts.",
    ),
    realExecutorFlipChecklistCheck(
      "run-lock-planned",
      "Real install run lock exists and is first in transcript",
      true,
      plan.lockPlan?.mode === "real-install-run-lock-plan" &&
        plan.executorTranscript?.transcript?.[0]?.stage === "lock" &&
        plan.executorTranscript?.transcript?.at(-1)?.stage === "release-lock",
      "run-lock-plan-missing",
      "A real run must hold the lock before cache, command, PATH, log, or snapshot mutation.",
      { lockPlanMode: plan.lockPlan?.mode || "", firstStage: plan.executorTranscript?.transcript?.[0]?.stage || "" },
    ),
    realExecutorFlipChecklistCheck(
      "handler-registry-complete",
      "Executor handler registry covers every transcript stage",
      true,
      handlerRegistry.missingRegisteredStages?.length === 0,
      "executor-handler-registry-incomplete",
      "No transcript stage may fall through without a named handler.",
      { missingRegisteredStages: handlerRegistry.missingRegisteredStages || [] },
    ),
    realExecutorFlipChecklistCheck(
      "source-policy-domestic-first",
      "Domestic source is first and global source is fallback-only",
      true,
      sourcePolicy.domesticFirst === true && sourcePolicy.fallbackAfterFailureOnly === true,
      "source-policy-not-domestic-first",
      "Users must not choose sources; domestic runs first and global is automatic fallback.",
      { sourceOrder: sourcePolicy.sourceOrder || plan.sourceOrder || [] },
    ),
    realExecutorFlipChecklistCheck(
      "command-spawn-gates-ready-except-executor",
      "Guarded command spawn gates are ready for the executor switch",
      true,
      commandSpawnAuditReady === true && commandSpawnHasAcceptableBlockers === true,
      "command-spawn-gates-not-ready",
      "Every command row must be fully clear or, in pre-flip builds, have only real-executor-not-implemented left.",
      {
        rowCount: commandSpawnRows.length,
        readyExceptExecutorRowCount: plan.commandSpawnGatePlan?.summary?.readyExceptExecutorRowCount || 0,
        blockerCount: plan.commandSpawnGatePlan?.summary?.blockerCount || 0,
      },
    ),
    realExecutorFlipChecklistCheck(
      "desktop-ui-env-first-gate",
      "Desktop shell starts on env page and exposes gated real-install mode",
      true,
      desktopShellGate.matched === true,
      "desktop-shell-gate-missing",
      "The shell must not start on login/API pages while env is incomplete.",
      desktopShellGate,
    ),
    realExecutorFlipChecklistCheck(
      "frontend-real-install-payload-gate",
      "Frontend only sends real install payload from gated desktop mode",
      true,
      frontendGate.matched === true && distFrontendGate.matched === true,
      "frontend-real-install-gate-missing",
      "The UI must not send realInstall unless bootstrap explicitly enables real-install mode.",
      { source: frontendGate, dist: distFrontendGate },
    ),
    realExecutorFlipChecklistCheck(
      "release-manifest-synced",
      "Release manifest is synchronized with env/manifest.json",
      true,
      releaseManifestSynced,
      "release-manifest-not-synced",
      "build/bin/env/manifest.json must match env/manifest.json before release testing.",
    ),
    realExecutorFlipChecklistCheck(
      "release-sidecar-synced",
      "Release sidecar is synchronized with sidecars/env-sidecar.exe",
      true,
      releaseSidecarSynced,
      "release-sidecar-not-synced",
      "Rebuild and copy the sidecar before judging release readiness.",
    ),
    realExecutorFlipChecklistCheck(
      "release-desktop-exe-present",
      "Release desktop executable exists",
      true,
      existsSync(releaseExePath),
      "release-desktop-exe-missing",
      "The checklist should be verified against the packaged desktop layout.",
      { file: "build/bin/AI-Toolbox.exe" },
    ),
    realExecutorFlipChecklistCheck(
      "release-smoke-verified",
      "Release sidecar/layout smoke tests passed in this layer",
      true,
      releaseSmokeEvidence.satisfied,
      "release-smoke-not-verified",
      "Run verify-release-sidecar and verify-release-layout after sidecar rebuild, and attach structured script evidence.",
      releaseSmokeEvidence,
    ),
    realExecutorFlipChecklistCheck(
      "desktop-smoke-verified",
      "Desktop env/dry-run/recovery smoke tests passed in this layer",
      true,
      desktopSmokeEvidence.satisfied,
      "desktop-smoke-not-verified",
      "Run bootstrap, env check, dry-run install, and recovery smoke tests, and attach structured script evidence.",
      desktopSmokeEvidence,
    ),
  ];
  const requiredChecks = checks.filter((check) => check.required);
  const failedChecks = requiredChecks.filter((check) => check.satisfied !== true);
  const blockers = [...new Set(failedChecks.map((check) => check.blocker).filter(Boolean))];
  const blockerSet = new Set(blockers);
  const blockedOnlyByFinalSwitches = blockers.length > 0 &&
    blockers.every((blocker) => [
      "real-install-disabled",
      "real-executor-not-implemented",
      "authorization-ticket-not-executable",
    ].includes(blocker));

  return {
    mode: "real-executor-flip-checklist",
    status: failedChecks.length === 0 ? "ready-to-enable-real-execution" : "blocked",
    generatedAt: new Date().toISOString(),
    canFlipExecutorConstant: failedChecks.length === 0,
    canEnableManifestRealInstall: blockers.length > 0 && blockers.every((blocker) => blocker === "real-install-disabled"),
    blockedOnlyByFinalSwitches,
    developmentAuthorization: {
      authorized: userDevelopmentAuthorization,
      meaning: "Product owner authorized development of the real one-click executor.",
    },
    runAuthorization: {
      issued: authorizationTicket.issued === true,
      canExecute: authorizationTicket.canExecute === true,
      previewOnly: authorizationTicket.previewOnly === true,
      origin: authorizationTicket.authorizationOrigin || "",
      desktopOneClick: authorizationTicket.desktopOneClick === true,
      runId: authorizationTicket.runId || "",
      ticketId: authorizationTicket.ticketId || "",
      meaning: "A real install run still needs a fresh desktop one-click ticket at execution time.",
    },
    smokeEvidence: {
      release: releaseSmokeEvidence,
      desktop: desktopSmokeEvidence,
    },
    summary: {
      requiredCheckCount: requiredChecks.length,
      satisfiedCheckCount: requiredChecks.length - failedChecks.length,
      failedCheckCount: failedChecks.length,
      blockerCount: blockers.length,
    },
    checks,
    failedChecks,
    blockers,
    references: {
      manifestPath: "env/manifest.json",
      releaseManifestPath: "build/bin/env/manifest.json",
      sidecarSource: "sidecar-src/dev-sidecar.js",
      releaseSidecarPath: "build/bin/sidecars/env-sidecar.exe",
      frontendSource: "src/app/app.js",
      frontendDist: "frontend/dist/src/app/app.js",
      desktopShell: "app.go",
    },
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: false,
      willMutateSystem: false,
    },
    nextRequiredWork: failedChecks.map((check) => ({
      key: check.key,
      blocker: check.blocker,
      detail: check.detail,
    })),
    message: failedChecks.length === 0
      ? "Real executor flip checklist is green; the final switch can be reviewed."
      : "Real executor flip checklist is still blocked; keep real execution disabled and continue the listed work.",
  };
}

function realInstallExecutorState(options = {}) {
  const authorizationPreview = options.authorizationPreview === true;
  const authorizationTicket = options.authorizationTicket || null;
  return {
    implemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    enabled: options.executorEnabled === true,
    userAuthorized: options.userAuthorized === true,
    authorizationMode: options.authorizationMode || (authorizationPreview ? "preview-only" : "none"),
    authorizationPreview,
    authorizationTicket,
    willDownload: false,
    willRunInstaller: false,
    willRunNpmInstall: false,
    willMutateSystem: false,
    mode: REAL_INSTALL_EXECUTOR_IMPLEMENTED ? "available-after-gates" : "scaffold-only",
    message: REAL_INSTALL_EXECUTOR_IMPLEMENTED
      ? "Real install executor exists but still requires all gates to pass before it can run."
      : "Real install executor is not implemented; current code can only plan, dry-run, preflight, and block real execution.",
  };
}

function buildInstallerExecutionContract() {
  const realExecutorEnabled = false;
  return {
    mode: "installer-execution-contract",
    realExecutor: {
      implemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      enabled: realExecutorEnabled,
      canRunInstaller: realExecutorEnabled,
      canRunNpmInstall: realExecutorEnabled,
      canRepairPath: false,
      willMutateSystem: realExecutorEnabled,
      blocker: realExecutorEnabled ? "" : "real-executor-requires-desktop-one-click-runner",
      description: REAL_INSTALL_EXECUTOR_IMPLEMENTED
        ? "Real installer execution is implemented but only runs inside a desktop one-click real install job after authorization, run lock, fresh check, checksum, logs, and guarded runner gates pass."
        : "Real installer execution remains blocked; no MSI/EXE/npm/PATH mutation is available in normal one-click install.",
    },
    fixtureExecutor: {
      implemented: true,
      enabledByDefault: false,
      fixtureOnly: true,
      requiresExplicitEnablement: true,
      allowedStages: ["download", "checksum", "fixture-install", "fixture-verify"],
      commandBoundary: "fixture commands must stay inside fixtureRoot, except the Node runtime host may run fixture scripts when explicitly allowed",
      networkBoundary: "loopback fixture downloads only unless a test explicitly enables another network policy",
      canMutateSystem: false,
      description: "Fixture execution proves install order and fallback behavior without running real installers or changing the computer.",
    },
    stageDecisionPolicy: {
      mode: "real-install-stage-decision-policy",
      willExecute: false,
      examples: [
        { exitCode: 0, action: "continue-to-verify" },
        { exitCode: 3010, action: "continue-to-verify-and-record-reboot" },
        { exitCode: 1619, action: "try-fallback-source" },
        { exitCode: 1618, action: "retry-current-source-later" },
        { exitCode: 1602, action: "stop-user-cancelled" },
      ],
      description: "Real runner must classify installer/npm exit codes before verify, fallback, retry, resume, or stop decisions.",
    },
    invariants: [
      "checksum must pass before any install stage",
      "fixture install must be explicitly enabled",
      "real installer execution requires the desktop one-click authorization ticket, run lock, fresh check, checksum, logs, and guarded runner gates",
      "post-install verification must pass before the next item can start",
      "global source may run only after domestic source failure",
      "installer exit code must be classified before verify, fallback, or resume decisions",
      "user-cancelled installer exits must stop the run and require new authorization",
    ],
    };
}

function commandAllowlistDecision(commandPlan = {}, stageName = "") {
  const kind = commandPlan.kind || "";
  const command = String(commandPlan.command || "");
  const args = Array.isArray(commandPlan.args) ? commandPlan.args.map((arg) => String(arg)) : [];
  const packageSpec = commandPlan.packageSpec || npmPackageSpec(commandPlan);
  const registry = commandPlan.registry || "";
  const registryArg = registry ? `--registry=${registry}` : "";

  if (stageName === "install") {
    if (kind === "msi") {
      return {
        allowed: /(^|[\\/])msiexec\.exe$/i.test(command) || /^msiexec\.exe$/i.test(command),
        policy: "msi-msiexec-silent-only",
        reason: "MSI installers must run through msiexec.exe with pinned silent args.",
      };
    }
    if (kind === "exe") {
      return {
        allowed: /\.exe$/i.test(command),
        policy: "pinned-exe-silent-only",
        reason: "EXE installers must come from the manifest cache plan and use pinned silent args.",
      };
    }
  }

  if (stageName === "npm-install") {
    return {
      allowed: kind === "npm" &&
        /^npm(\.cmd|\.exe)?$/i.test(command || "npm") &&
        args[0] === "install" &&
        args.includes("-g") &&
        Boolean(packageSpec) &&
        hasPinnedNpmPackageVersion(packageSpec) &&
        args.includes(packageSpec) &&
        Boolean(registryArg) &&
        args.includes(registryArg) &&
        Boolean(commandPlan.integrity),
      policy: "npm-global-pinned-package-registry-integrity",
      reason: "npm global installs must pin package, version, registry, and integrity.",
    };
  }

  if (stageName === "verify") {
    return {
      allowed: true,
      policy: "post-install-verify-read-only",
      reason: "Verify stages may only prove command availability/version after install stages complete.",
    };
  }

  return {
    allowed: false,
    policy: "no-real-command-policy",
    reason: `No real command allowlist policy exists for ${stageName || "unknown"} stage.`,
  };
}

function buildRealCommandExecutionBoundaryContract() {
  const boundaryEnabled = false;
  return {
    mode: "real-command-execution-boundary-contract",
    implemented: true,
    enabled: boundaryEnabled,
    canRunRealCommands: boundaryEnabled,
    canRunInstaller: boundaryEnabled,
    canRunNpmInstall: boundaryEnabled,
    canRepairPath: false,
    canUnlockLogin: boundaryEnabled,
    willExecute: boundaryEnabled,
    willMutateSystem: boundaryEnabled,
    blocker: boundaryEnabled ? "" : "real-command-boundary-requires-runtime-gates",
    requiredGates: [
      "desktop-one-click-authorization-ticket",
      "manifest-ready",
      "fresh-environment-check",
      "single-run-lock-held",
      "domestic-source-first",
      "sha256-passed-before-install",
      "real-command-allowlist",
      "admin-uac-policy-known",
      "transaction-log-capture-ready",
      "installer-npm-exit-code-policy",
      "post-install-verify-handoff",
      "path-repair-handoff",
      "completion-check-login-gate",
    ],
    commandAllowlist: {
      installerKinds: ["msi", "exe"],
      msiRunner: "msiexec.exe",
      npmCommand: "npm install -g <pinned package> --registry=<selected source>",
      disallowed: [
        "arbitrary shell strings",
        "cmd.exe /c from manifest data",
        "PowerShell script execution",
        "unversioned npm packages",
        "unverified downloaded files",
        "commands outside the manifest/cache/verify model",
      ],
    },
    adminUac: {
      requiresAdminKnownBeforeExecution: true,
      elevationBoundary: "only the desktop one-click flow may request elevation when an item declares requiresAdmin",
      noBackgroundElevation: true,
      userCancellationExitCode: 1602,
      cancellationAction: "stop and require a new authorization ticket",
    },
    logging: {
      stdout: "install.stdout.log",
      stderr: "install.stderr.log",
      events: "events.jsonl",
      beforeSnapshot: "before-snapshot.json",
      afterSnapshot: "after-snapshot.json",
      resumeHint: "resume-hint.json",
      mustExistBeforeMutation: true,
      canWriteRealLogs: false,
    },
    handoffs: {
      pathRepair: "blocked until command execution succeeds, post-install verify fails because PATH is missing, and PATH contract allows repair",
      postInstallVerify: "must run after installer/npm success and before the next item starts",
      completionCheck: "must rerun full environment check before login/API/tool pages unlock",
    },
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: boundaryEnabled,
      willRunNpmInstall: boundaryEnabled,
      willRepairPath: false,
      willWriteInstallLogs: false,
      willMutateSystem: boundaryEnabled,
    },
    invariants: [
      "real commands require a desktop one-click authorization ticket, run lock, fresh check, checksum/integrity evidence, and guarded process seal",
      "a preview authorization ticket is never enough to execute commands",
      "downloaded files must pass sha256 before installer execution",
      "npm install -g must use pinned package, version, registry, and integrity",
      "administrator/UAC policy must be known before installer execution",
      "stdout, stderr, events, snapshots, and resume hints must be planned before mutation",
      "post-install verify must pass before the next item starts",
      "PATH repair must be a separate gated handoff, not part of arbitrary command execution",
      "completion check remains the only login unlock handoff",
    ],
    message: REAL_INSTALL_EXECUTOR_IMPLEMENTED
      ? "Real command execution boundary is implemented but inactive by default; it is activated only inside a fully gated desktop one-click real install run."
      : "Real command execution boundary is defined but disabled; it documents the gates that must pass before any real MSI/EXE/npm/PATH mutation can run.",
  };
}

function buildRealCommandExecutionBoundaryPlan(plan = {}) {
  const runnerPlan = plan.runnerPlan || buildRealInstallRunnerPlan(plan);
  const transactionPlan = plan.transactionPlan || buildRealInstallTransactionPlan({ ...plan, runnerPlan });
  const executorStageAudit = plan.executorStageAudit || buildRealInstallExecutorStageAudit({ ...plan, runnerPlan, transactionPlan });
  const transactionByItem = new Map((transactionPlan.items || []).map((item) => [item.itemId, item]));
  const auditByStage = new Map((executorStageAudit.stageRows || []).map((row) => [
    [row.itemId, row.source, row.stage].join("|"),
    row,
  ]));
  const rows = [];

  for (const item of runnerPlan.items || []) {
    const transactionItem = transactionByItem.get(item.itemId) || {};
    for (const attempt of item.attempts || []) {
      const transactionAttempt = (transactionItem.attempts || []).find((entry) => entry.id === attempt.id) || {};
      for (const stage of attempt.stages || []) {
        if (!["install", "npm-install", "verify"].includes(stage.name || "")) continue;
        const transactionStage = (transactionAttempt.stages || []).find((entry) => entry.name === stage.name) || {};
        const auditRow = auditByStage.get([item.itemId, attempt.source, stage.name].join("|")) || {};
        const commandPlan = stage.command || attempt.command || {};
        const allowlist = commandAllowlistDecision(commandPlan, stage.name || "");
        const logCaptureReady = transactionStage.logRequired === true;
        const snapshotReady = transactionStage.snapshotBefore === true || stage.name === "verify";
        const verifyHandoffReady = stage.name === "verify"
          ? Boolean(stage.verify?.type || stage.verify?.hint || (stage.verify?.commands || []).length)
          : true;
        const pathRepairHandoffReady = stage.name === "verify"
          ? true
          : buildPathRepairContract().realPathRepair.canWriteUserPath === true;
        const adminPolicyKnown = stage.name !== "install" || Object.hasOwn(attempt, "requiresAdmin");
        const failedGates = [
          ...(plan.allowed === true ? [] : ["real execution gate is closed"]),
          ...(allowlist.allowed ? [] : [`command allowlist: ${allowlist.reason}`]),
          ...(adminPolicyKnown ? [] : ["admin/UAC policy missing"]),
          ...(logCaptureReady ? [] : ["stdout/stderr/event log capture not ready"]),
          ...(snapshotReady ? [] : ["transaction snapshot not ready"]),
          ...(verifyHandoffReady ? [] : ["post-install verify handoff missing"]),
          ...(stage.name === "verify" || pathRepairHandoffReady ? [] : ["PATH repair handoff remains blocked"]),
          ...((auditRow.failedCheckCount || 0) ? [`executor audit failed checks: ${auditRow.failedCheckCount}`] : []),
        ];

        rows.push({
          itemId: item.itemId || "",
          name: item.name || item.itemId || "",
          source: attempt.source || "",
          sourcePriority: attempt.sourcePriority || "",
          stage: stage.name || "",
          commandKind: commandPlan.kind || "",
          command: commandPlan.command || "",
          args: Array.isArray(commandPlan.args) ? commandPlan.args : [],
          packageSpec: commandPlan.packageSpec || npmPackageSpec(commandPlan),
          registry: commandPlan.registry || "",
          integrity: commandPlan.integrity || "",
          registryPinned: Array.isArray(commandPlan.args) && commandPlan.args.some((arg) => String(arg).startsWith("--registry=")),
          integrityPinned: Boolean(commandPlan.integrity),
          requiresAdmin: attempt.requiresAdmin ?? "",
          needsAdminOrUac: auditRow.needsAdminOrUac === true,
          allowlist,
          exitCodePolicy: stage.exitCodePolicy || commandPlan.exitCodePolicy || buildInstallerExitCodePolicy(commandPlan, { type: commandPlan.kind || stage.name || "" }),
          logCaptureReady,
          snapshotReady,
          pathRepairHandoffReady,
          verifyHandoffReady,
          canExecute: false,
          willExecute: false,
          failedGates,
        });
      }
    }
  }

  return {
    mode: "real-command-execution-boundary-plan",
    status: "blocked",
    canExecute: false,
    willExecute: false,
    contract: buildRealCommandExecutionBoundaryContract(),
    executorImplemented: plan.executor?.implemented === true,
    executorEnabled: plan.executor?.enabled === true,
    userAuthorized: plan.executor?.userAuthorized === true,
    authorizationTicketExecutable: plan.authorizationTicket?.canExecute === true,
    gateBlockers: plan.gate?.blockers || [],
    summary: {
      rowCount: rows.length,
      installerRowCount: rows.filter((row) => row.stage === "install").length,
      npmRowCount: rows.filter((row) => row.stage === "npm-install").length,
      verifyRowCount: rows.filter((row) => row.stage === "verify").length,
      allowlistedRowCount: rows.filter((row) => row.allowlist.allowed === true).length,
      adminOrUacRowCount: rows.filter((row) => row.needsAdminOrUac).length,
      blockedRowCount: rows.length,
      failedGateCount: rows.reduce((total, row) => total + row.failedGates.length, 0),
    },
    rows,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    nextRequiredWork: [
      "implement real command runner behind this boundary",
      "wire admin/UAC policy and user-cancel handling",
      "write real stdout/stderr/events logs before allowing mutation",
      "wire PATH repair as a separate gated handoff",
      "wire post-install verify as the next-item gate",
      "keep completion check as the login unlock gate",
    ],
    message: "Real command execution boundary plan is non-executing: it lists every future installer/npm/verify command handoff and why it remains blocked.",
  };
}

function commandExecutionLogFilesForRow(row = {}, options = {}) {
  const root = options.commandLogRoot ? resolve(options.commandLogRoot) : "";
  const safeSegment = (value, fallback) => {
    const segment = safeFileNameForDownload(value || fallback).replace(/[\\/]+/g, "-");
    return segment.startsWith(".") ? `_${segment}` : segment;
  };
  const runId = safeSegment(options.runId, "preview-run");
  const itemId = safeSegment(row.itemId, "item");
  const stageName = safeSegment(row.stage, "stage");
  const source = safeSegment(row.source, "source");
  const sequence = String(options.sequence || row.sequence || 0).padStart(4, "0");
  const commandDir = root
    ? join(root, runId, `${sequence}-${itemId}-${stageName}-${source}`)
    : "";
  return {
    root,
    commandDir,
    beforeSnapshot: commandDir ? join(commandDir, "before-snapshot.json") : "",
    stdout: commandDir ? join(commandDir, "install.stdout.log") : "",
    stderr: commandDir ? join(commandDir, "install.stderr.log") : "",
    events: commandDir ? join(commandDir, "events.jsonl") : "",
    afterSnapshot: commandDir ? join(commandDir, "after-snapshot.json") : "",
    resumeHint: commandDir ? join(commandDir, "resume-hint.json") : "",
  };
}

function buildGuardedRealCommandRunnerPreflight(row = {}, options = {}) {
  const logFiles = commandExecutionLogFilesForRow(row, options);
  const allowlist = row.allowlist || commandAllowlistDecision(row, row.stage || "");
  const root = logFiles.root || "";
  const commandDir = logFiles.commandDir || "";
  const logPaths = Object.values(logFiles).filter(Boolean);
  const logPathsInsideRoot = Boolean(root && commandDir) &&
    logPaths.every((filePath) => isPathInside(root, filePath));
  const gateBlockers = Array.isArray(options.gateBlockers) ? options.gateBlockers : [];
  const commandBoundaryFailures = Array.isArray(row.failedGates) ? row.failedGates : [];
  const canPrepareLogs = options.commandLogPreparationEnabled === true &&
    Boolean(root) &&
    logPathsInsideRoot;
  const adminPolicyKnown = row.stage !== "install" || Object.hasOwn(row, "requiresAdmin");
  const cancellationRequiresNewTicket = row.stage === "install";
  const blockers = [
    ...(REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["real-executor-not-implemented"]),
    ...(options.executorEnabled === true ? [] : ["real-executor-disabled"]),
    ...(options.userAuthorized === true ? [] : ["user-authorization-missing"]),
    ...(options.authorizationTicketExecutable === true ? [] : ["authorization-ticket-not-executable"]),
    ...(gateBlockers.map((blocker) => `gate:${blocker.type || blocker}`)),
    ...(allowlist.allowed === true ? [] : [`allowlist:${allowlist.reason}`]),
    ...(root ? [] : ["command-log-root-missing"]),
    ...(logPathsInsideRoot ? [] : ["command-log-path-outside-root"]),
    ...(canPrepareLogs ? [] : ["command-log-preparation-disabled"]),
    ...(adminPolicyKnown ? [] : ["admin-uac-policy-missing"]),
    ...(commandBoundaryFailures.map((failure) => `boundary:${failure}`)),
  ];

  return {
    mode: "guarded-real-command-runner-preflight",
    status: "blocked",
    canExecute: false,
    willExecute: false,
    willSpawn: false,
    willMutateSystem: false,
    itemId: row.itemId || "",
    name: row.name || row.itemId || "",
    source: row.source || "",
    sourcePriority: row.sourcePriority || "",
    stage: row.stage || "",
    commandKind: row.commandKind || "",
    command: row.command || "",
    args: Array.isArray(row.args) ? row.args : [],
    packageSpec: row.packageSpec || "",
    registry: row.registry || "",
    integrity: row.integrity || "",
    exitCodePolicy: row.exitCodePolicy || buildInstallerExitCodePolicy(row.commandKind || row.stage || "unknown"),
    requiresAdmin: row.requiresAdmin ?? "",
    allowlist,
    adminUac: {
      required: row.needsAdminOrUac === true,
      policyKnown: adminPolicyKnown,
      noBackgroundElevation: true,
      cancellationRequiresNewTicket,
      userCancellationExitCode: 1602,
    },
    logs: {
      canPrepare: canPrepareLogs,
      willPrepare: false,
      root,
      commandDir,
      files: logFiles,
      pathsInsideRoot: logPathsInsideRoot,
      requiredBeforeMutation: true,
    },
    handoffs: {
      pathRepairReady: row.pathRepairHandoffReady === true,
      postInstallVerifyReady: row.verifyHandoffReady === true,
      completionCheckRequired: true,
    },
    blockers,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    message: "Guarded real command runner preflight is non-executing: it validates allowlist, logs, admin/UAC, and handoff gates before any future spawn.",
  };
}

function buildGuardedRealCommandRunnerPreflightPlan(plan = {}, options = {}) {
  const boundaryPlan = plan.commandExecutionBoundaryPlan || buildRealCommandExecutionBoundaryPlan(plan);
  const rows = (boundaryPlan.rows || []).map((row, index) => buildGuardedRealCommandRunnerPreflight(row, {
    ...options,
    runId: options.runId || plan.runId || "preview-run",
    sequence: index + 1,
    gateBlockers: plan.gate?.blockers || boundaryPlan.gateBlockers || [],
    executorEnabled: plan.executor?.enabled === true,
    userAuthorized: plan.executor?.userAuthorized === true,
    authorizationTicketExecutable: plan.authorizationTicket?.canExecute === true,
  }));

  return {
    mode: "guarded-real-command-runner-preflight-plan",
    status: "blocked",
    canExecute: false,
    willExecute: false,
    willSpawn: false,
    willMutateSystem: false,
    commandLogRoot: options.commandLogRoot ? resolve(options.commandLogRoot) : "",
    rowCount: rows.length,
    summary: {
      rowCount: rows.length,
      allowlistedRowCount: rows.filter((row) => row.allowlist?.allowed === true).length,
      logReadyRowCount: rows.filter((row) => row.logs?.pathsInsideRoot === true).length,
      adminOrUacRowCount: rows.filter((row) => row.adminUac?.required === true).length,
      blockedRowCount: rows.length,
      blockerCount: rows.reduce((total, row) => total + row.blockers.length, 0),
    },
    rows,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    nextRequiredWork: [
      "turn log preflight into controlled log file creation",
      "enforce allowlist immediately before spawn",
      "wire admin/UAC prompt and 1602 cancellation handling",
      "classify exit code before fallback, retry, resume, or verify",
      "handoff to post-install verify and PATH repair contracts",
    ],
    message: "Guarded real command runner preflight plan prepares the future runner checks without spawning any real command.",
  };
}

function buildGuardedRealCommandLogPreparation(preflightRow = {}, options = {}) {
  const row = preflightRow.mode === "guarded-real-command-runner-preflight"
    ? preflightRow
    : buildGuardedRealCommandRunnerPreflight(preflightRow, options);
  const files = row.logs?.files || commandExecutionLogFilesForRow(row, options);
  const root = row.logs?.root || files.root || (options.commandLogRoot ? resolve(options.commandLogRoot) : "");
  const commandDir = row.logs?.commandDir || files.commandDir || "";
  const logPaths = Object.values(files).filter(Boolean);
  const pathsInsideRoot = Boolean(root && commandDir) &&
    logPaths.every((filePath) => isPathInside(root, filePath));
  const preparationEnabled = options.commandLogPreparationEnabled === true;
  const allowlistPassed = row.allowlist?.allowed === true &&
    !(row.blockers || []).some((blocker) => String(blocker).startsWith("allowlist:"));
  const nonExecutingPreflight = row.willSpawn !== true &&
    row.willExecute !== true &&
    row.willMutateSystem !== true;
  const filesToCreate = {
    beforeSnapshot: files.beforeSnapshot || "",
    stdout: files.stdout || "",
    stderr: files.stderr || "",
    events: files.events || "",
  };
  const plannedForLater = {
    afterSnapshot: files.afterSnapshot || "",
    resumeHint: files.resumeHint || "",
  };
  const blockers = [
    ...(preparationEnabled ? [] : ["command-log-preparation-disabled"]),
    ...(root ? [] : ["command-log-root-missing"]),
    ...(commandDir ? [] : ["command-log-command-dir-missing"]),
    ...(pathsInsideRoot ? [] : ["command-log-path-outside-root"]),
    ...(allowlistPassed ? [] : ["command-log-allowlist-not-passed"]),
    ...(nonExecutingPreflight ? [] : ["command-log-preflight-not-fail-closed"]),
    ...(
      Object.values(filesToCreate).every(Boolean)
        ? []
        : ["command-log-required-file-missing"]
    ),
  ];
  const canPrepare = blockers.length === 0;

  return {
    mode: "guarded-real-command-log-preparation",
    status: canPrepare ? "ready" : "blocked",
    canPrepare,
    willPrepare: canPrepare,
    prepared: false,
    willExecute: false,
    willSpawn: false,
    willMutateSystem: false,
    itemId: row.itemId || "",
    name: row.name || row.itemId || "",
    source: row.source || "",
    sourcePriority: row.sourcePriority || "",
    stage: row.stage || "",
    commandKind: row.commandKind || "",
    command: row.command || "",
    args: Array.isArray(row.args) ? row.args : [],
    packageSpec: row.packageSpec || "",
    registry: row.registry || "",
    integrity: row.integrity || "",
    exitCodePolicy: row.exitCodePolicy || null,
    requiresAdmin: row.requiresAdmin ?? "",
    allowlist: row.allowlist || null,
    adminUac: row.adminUac || null,
    handoffs: row.handoffs || {},
    logs: {
      root,
      commandDir,
      files,
      filesToCreate,
      plannedForLater,
      pathsInsideRoot,
      createsBeforeSnapshot: Boolean(filesToCreate.beforeSnapshot),
      createsStdout: Boolean(filesToCreate.stdout),
      createsStderr: Boolean(filesToCreate.stderr),
      createsEvents: Boolean(filesToCreate.events),
      createsAfterSnapshot: false,
      createsResumeHint: false,
      requiredBeforeMutation: true,
    },
    blockers,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: false,
      willWriteCommandLogPlaceholders: canPrepare,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    message: canPrepare
      ? "Guarded command log preparation can create only placeholder log files before any future spawn."
      : "Guarded command log preparation is blocked; no command log files should be created.",
  };
}

function buildGuardedRealCommandLogPreparationPlan(preflightPlan = {}, options = {}) {
  const sourcePlan = preflightPlan.mode === "guarded-real-command-runner-preflight-plan"
    ? preflightPlan
    : buildGuardedRealCommandRunnerPreflightPlan(preflightPlan, options);
  const rows = (sourcePlan.rows || []).map((row) => buildGuardedRealCommandLogPreparation(row, options));

  return {
    mode: "guarded-real-command-log-preparation-plan",
    status: rows.length && rows.every((row) => row.canPrepare) ? "ready" : "blocked",
    canPrepare: rows.length > 0 && rows.every((row) => row.canPrepare),
    willPrepare: false,
    willExecute: false,
    willSpawn: false,
    willMutateSystem: false,
    commandLogRoot: sourcePlan.commandLogRoot || options.commandLogRoot || "",
    rowCount: rows.length,
    summary: {
      rowCount: rows.length,
      readyRowCount: rows.filter((row) => row.canPrepare).length,
      blockedRowCount: rows.filter((row) => !row.canPrepare).length,
      placeholderFileCount: rows.reduce((total, row) => (
        total + Object.values(row.logs?.filesToCreate || {}).filter(Boolean).length
      ), 0),
      blockerCount: rows.reduce((total, row) => total + row.blockers.length, 0),
    },
    rows,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: false,
      willWriteCommandLogPlaceholders: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    nextRequiredWork: [
      "call prepareGuardedRealCommandRunnerLogs immediately before any future spawn",
      "enforce command allowlist again after logs are prepared",
      "write after-snapshot only after command completion",
      "write resume-hint only after a retryable command failure",
      "handoff prepared logs to post-install verify and recovery UI",
    ],
    message: "Guarded command log preparation plan describes placeholder log files but does not write them until explicitly prepared.",
  };
}

async function prepareGuardedRealCommandRunnerLogs(preflightRow = {}, options = {}) {
  const startedAt = new Date().toISOString();
  const plan = buildGuardedRealCommandLogPreparation(preflightRow, options);
  const createdFiles = [];

  if (!plan.canPrepare) {
    return {
      ok: false,
      mode: "guarded-real-command-log-preparation-result",
      reason: plan.blockers[0] || "command-log-preparation-blocked",
      prepared: false,
      willPrepare: false,
      willExecute: false,
      willSpawn: false,
      willMutateSystem: false,
      startedAt,
      completedAt: new Date().toISOString(),
      plan,
      createdFiles,
      runtimeGuarantees: {
        ...plan.runtimeGuarantees,
        willWriteCommandLogPlaceholders: false,
      },
    };
  }

  await mkdir(plan.logs.commandDir, { recursive: true });
  await writeJsonFile(plan.logs.filesToCreate.beforeSnapshot, {
    mode: "guarded-real-command-before-snapshot",
    preparationMode: "controlled-command-log-preparation",
    itemId: plan.itemId,
    source: plan.source,
    stage: plan.stage,
    commandKind: plan.commandKind,
    command: plan.command,
    args: plan.args,
    packageSpec: plan.packageSpec,
    capturedAt: new Date().toISOString(),
    runtimeGuarantees: plan.runtimeGuarantees,
  });
  createdFiles.push(plan.logs.filesToCreate.beforeSnapshot);
  await writeFile(plan.logs.filesToCreate.stdout, "", "utf8");
  createdFiles.push(plan.logs.filesToCreate.stdout);
  await writeFile(plan.logs.filesToCreate.stderr, "", "utf8");
  createdFiles.push(plan.logs.filesToCreate.stderr);
  await appendJsonLine(plan.logs.filesToCreate.events, {
    time: new Date().toISOString(),
    mode: "guarded-real-command-log-preparation",
    state: "prepared",
    itemId: plan.itemId,
    source: plan.source,
    stage: plan.stage,
    willExecute: false,
    willSpawn: false,
    willMutateSystem: false,
  });
  createdFiles.push(plan.logs.filesToCreate.events);

  return {
    ok: true,
    mode: "guarded-real-command-log-preparation-result",
    reason: "guarded-command-log-prepared",
    prepared: true,
    willPrepare: true,
    willExecute: false,
    willSpawn: false,
    willMutateSystem: false,
    startedAt,
    completedAt: new Date().toISOString(),
    plan: {
      ...plan,
      prepared: true,
    },
    createdFiles,
    skippedFiles: Object.values(plan.logs.plannedForLater).filter(Boolean),
    runtimeGuarantees: {
      ...plan.runtimeGuarantees,
      willWriteCommandLogPlaceholders: true,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    message: "Controlled command log placeholders were prepared; no installer, npm, PATH repair, or command spawn was run.",
  };
}

function buildGuardedRealCommandSpawnGate(commandLogPreparation = {}, options = {}) {
  const preparationResult = commandLogPreparation.mode === "guarded-real-command-log-preparation-result"
    ? commandLogPreparation
    : null;
  const preparationPlan = preparationResult?.plan || commandLogPreparation;
  const files = preparationPlan.logs?.files || {};
  const requiredLogFiles = [
    files.beforeSnapshot,
    files.stdout,
    files.stderr,
    files.events,
  ].filter(Boolean);
  const logRoot = preparationPlan.logs?.root || files.root || "";
  const logPathsInsideRoot = Boolean(logRoot) &&
    requiredLogFiles.length === 4 &&
    requiredLogFiles.every((filePath) => isPathInside(logRoot, filePath));
  const requiredLogFilesExist = options.requiredLogFilesExist === true || requiredLogFiles.length === 4 &&
    requiredLogFiles.every((filePath) => existsSync(filePath));
  const commandLogsPrepared = (preparationResult?.prepared === true || preparationPlan.prepared === true || options.commandLogsPrepared === true) &&
    logPathsInsideRoot &&
    (options.skipLogFileExistenceCheck === true || requiredLogFilesExist);
  const allowlist = preparationPlan.allowlist || null;
  const allowlistPassed = allowlist?.allowed === true;
  const stage = preparationPlan.stage || "";
  const adminRequired = options.adminRequired === true ||
    preparationPlan.adminUac?.required === true ||
    (stage === "install" && options.requiresAdmin === true);
  const adminPolicyKnown = stage !== "install" || options.adminPolicyKnown === true || Object.hasOwn(preparationPlan, "requiresAdmin") || adminRequired;
  const adminUacApproved = !adminRequired || options.adminUacApproved === true;
  const checksumPassed = stage !== "install" || options.checksumPassed === true;
  const previousMutationSucceeded = stage !== "verify" || options.previousMutationSucceeded === true;
  const postInstallVerifyReady = stage === "verify" ||
    options.postInstallVerifyReady === true ||
    preparationPlan.handoffs?.postInstallVerifyReady === true;
  const pathRepairHandoffReady = stage !== "verify" ||
    options.pathRepairHandoffReady === true ||
    preparationPlan.handoffs?.pathRepairReady === true;
  const completionCheckReady = options.completionCheckReady === true ||
    preparationPlan.handoffs?.completionCheckRequired === true;
  const executorEnabled = options.executorEnabled === true;
  const userAuthorized = options.userAuthorized === true;
  const authorizationTicketExecutable = options.authorizationTicketExecutable === true;
  const manifestGateAllowed = options.manifestGateAllowed === true;
  const runLockHeld = options.runLockHeld === true;
  const freshEnvironmentCheckReady = options.freshEnvironmentCheckReady === true;
  const desktopOneClick = options.desktopOneClick === true;
  const blockers = [
    ...(REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["real-executor-not-implemented"]),
    ...(executorEnabled ? [] : ["real-executor-disabled"]),
    ...(userAuthorized ? [] : ["user-authorization-missing"]),
    ...(authorizationTicketExecutable ? [] : ["authorization-ticket-not-executable"]),
    ...(manifestGateAllowed ? [] : ["manifest-gate-not-allowed"]),
    ...(runLockHeld ? [] : ["run-lock-not-held"]),
    ...(freshEnvironmentCheckReady ? [] : ["fresh-environment-check-missing"]),
    ...(desktopOneClick ? [] : ["desktop-one-click-origin-missing"]),
    ...(allowlistPassed ? [] : ["command-allowlist-not-passed"]),
    ...(commandLogsPrepared ? [] : ["command-log-placeholders-not-prepared"]),
    ...(adminPolicyKnown ? [] : ["admin-uac-policy-missing"]),
    ...(adminUacApproved ? [] : ["admin-uac-not-approved"]),
    ...(checksumPassed ? [] : ["checksum-not-passed"]),
    ...(previousMutationSucceeded ? [] : ["previous-mutation-success-required"]),
    ...(postInstallVerifyReady ? [] : ["post-install-verify-handoff-missing"]),
    ...(pathRepairHandoffReady ? [] : ["path-repair-handoff-missing"]),
    ...(completionCheckReady ? [] : ["completion-check-login-gate-missing"]),
  ];
  const blockersWithoutExecutor = blockers.filter((blocker) => blocker !== "real-executor-not-implemented");
  const auditSeed = {
    mode: "guarded-real-command-spawn-gate",
    stage,
    itemId: preparationPlan.itemId || "",
    source: preparationPlan.source || "",
    sourcePriority: preparationPlan.sourcePriority || "",
    gates: {
      executorImplemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      executorEnabled,
      userAuthorized,
      authorizationTicketExecutable,
      manifestGateAllowed,
      runLockHeld,
      freshEnvironmentCheckReady,
      desktopOneClick,
      allowlistPassed,
      commandLogsPrepared,
      logPathsInsideRoot,
      requiredLogFilesExist,
      adminRequired,
      adminPolicyKnown,
      adminUacApproved,
      checksumPassed,
      previousMutationSucceeded,
      postInstallVerifyReady,
      pathRepairHandoffReady,
      completionCheckReady,
    },
    logs: {
      root: logRoot,
      files,
      requiredLogFiles,
      pathsInsideRoot: logPathsInsideRoot,
      prepared: commandLogsPrepared,
      mustExistBeforeSpawn: true,
      afterSnapshotDeferred: true,
      resumeHintDeferred: true,
    },
    adminUac: {
      required: adminRequired,
      policyKnown: adminPolicyKnown,
      approved: adminUacApproved,
      noBackgroundElevation: true,
      userCancellationExitCode: 1602,
      cancellationRequiresNewTicket: stage === "install",
    },
    blockers,
  };
  const executionAudit = buildGuardedRealCommandExecutionAudit(auditSeed, options);

  return {
    mode: "guarded-real-command-spawn-gate",
    status: blockers.length === 0 ? "ready" : "blocked",
    canSpawn: false,
    willSpawn: false,
    willExecute: false,
    willMutateSystem: false,
    readyExceptExecutor: blockersWithoutExecutor.length === 0 && blockers.includes("real-executor-not-implemented"),
    itemId: preparationPlan.itemId || "",
    name: preparationPlan.name || preparationPlan.itemId || "",
    source: preparationPlan.source || "",
    sourcePriority: preparationPlan.sourcePriority || "",
    stage,
    commandKind: preparationPlan.commandKind || "",
    command: preparationPlan.command || "",
    args: Array.isArray(preparationPlan.args) ? preparationPlan.args : [],
    packageSpec: preparationPlan.packageSpec || "",
    registry: preparationPlan.registry || "",
    integrity: preparationPlan.integrity || "",
    exitCodePolicy: preparationPlan.exitCodePolicy || null,
    gates: {
      executorImplemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      executorEnabled,
      userAuthorized,
      authorizationTicketExecutable,
      manifestGateAllowed,
      runLockHeld,
      freshEnvironmentCheckReady,
      desktopOneClick,
      allowlistPassed,
      commandLogsPrepared,
      logPathsInsideRoot,
      requiredLogFilesExist,
      adminRequired,
      adminPolicyKnown,
      adminUacApproved,
      checksumPassed,
      previousMutationSucceeded,
      postInstallVerifyReady,
      pathRepairHandoffReady,
      completionCheckReady,
    },
    logs: {
      root: logRoot,
      files,
      requiredLogFiles,
      pathsInsideRoot: logPathsInsideRoot,
      prepared: commandLogsPrepared,
      mustExistBeforeSpawn: true,
      afterSnapshotDeferred: true,
      resumeHintDeferred: true,
    },
    adminUac: {
      required: adminRequired,
      policyKnown: adminPolicyKnown,
      approved: adminUacApproved,
      noBackgroundElevation: true,
      userCancellationExitCode: 1602,
      cancellationRequiresNewTicket: stage === "install",
    },
    executionAudit,
    blockers,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    message: "Guarded real command spawn gate is non-executing: it checks every final gate that must pass after logs are prepared and before any future spawn.",
  };
}

function buildGuardedRealCommandSpawnGatePlan(planOrPreparationPlan = {}, options = {}) {
  const preparationPlan = planOrPreparationPlan.commandLogPreparationPlan ||
    (
      planOrPreparationPlan.mode === "guarded-real-command-log-preparation-plan"
        ? planOrPreparationPlan
        : buildGuardedRealCommandLogPreparationPlan(planOrPreparationPlan, options)
    );
  const rows = (preparationPlan.rows || []).map((row) => buildGuardedRealCommandSpawnGate(row, {
    ...options,
    manifestGateAllowed: options.manifestGateAllowed === true || planOrPreparationPlan.gate?.allowed === true,
    executorEnabled: options.executorEnabled === true || planOrPreparationPlan.executor?.enabled === true,
    userAuthorized: options.userAuthorized === true || planOrPreparationPlan.executor?.userAuthorized === true,
    authorizationTicketExecutable: options.authorizationTicketExecutable === true || planOrPreparationPlan.authorizationTicket?.canExecute === true,
    freshEnvironmentCheckReady: options.freshEnvironmentCheckReady === true || planOrPreparationPlan.authorizationTicket?.freshEnvironmentCheckReady === true,
    desktopOneClick: options.desktopOneClick === true || planOrPreparationPlan.authorizationTicket?.desktopOneClick === true,
    runLockHeld: options.runLockHeld === true || planOrPreparationPlan.lockPlan?.acquired === true,
  }));

  return {
    mode: "guarded-real-command-spawn-gate-plan",
    status: rows.length && rows.every((row) => row.readyExceptExecutor) ? "blocked-by-executor-only" : "blocked",
    canSpawn: false,
    willSpawn: false,
    willExecute: false,
    willMutateSystem: false,
    rowCount: rows.length,
    summary: {
      rowCount: rows.length,
      logPreparedRowCount: rows.filter((row) => row.gates.commandLogsPrepared === true).length,
      allowlistedRowCount: rows.filter((row) => row.gates.allowlistPassed === true).length,
      adminOrUacRowCount: rows.filter((row) => row.gates.adminRequired === true).length,
      checksumReadyRowCount: rows.filter((row) => row.gates.checksumPassed === true).length,
      readyExceptExecutorRowCount: rows.filter((row) => row.readyExceptExecutor === true).length,
      blockedRowCount: rows.length,
      blockerCount: rows.reduce((total, row) => total + row.blockers.length, 0),
    },
    rows,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    nextRequiredWork: [
      "hold the real install run lock before spawn",
      "make the desktop one-click authorization ticket executable only inside the real flow",
      "collect explicit admin/UAC approval for installer rows",
      "recheck checksum immediately before installer spawn",
      "classify exit code and write after-snapshot or resume-hint after command completion",
      "run post-install verify before moving to the next item",
    ],
    message: "Guarded real command spawn gate plan lists the final gates before future command spawn; it still never spawns commands.",
  };
}

function guardedRealCommandAuditCheck(key, label, required, satisfied, blocker = "", detail = "") {
  return {
    key,
    label,
    required: required === true,
    satisfied: satisfied === true,
    blocker,
    detail,
  };
}

function buildGuardedRealCommandExecutionAudit(spawnGate = {}, options = {}) {
  const gates = spawnGate.gates || {};
  const logs = spawnGate.logs || {};
  const adminUac = spawnGate.adminUac || {};
  const checks = [
    guardedRealCommandAuditCheck("executor-implemented", "Real executor code is implemented", true, REAL_INSTALL_EXECUTOR_IMPLEMENTED, "real-executor-not-implemented"),
    guardedRealCommandAuditCheck("runner-enabled", "Real command runner explicitly enabled", true, options.realCommandRunnerEnabled === true, "real-command-runner-disabled"),
    guardedRealCommandAuditCheck("desktop-one-click", "Request originated from desktop one-click install", true, gates.desktopOneClick === true, "desktop-one-click-origin-missing"),
    guardedRealCommandAuditCheck("user-authorized", "User authorized this one-click run", true, gates.userAuthorized === true, "user-authorization-missing"),
    guardedRealCommandAuditCheck("authorization-ticket-executable", "Authorization ticket is executable for this run", true, gates.authorizationTicketExecutable === true, "authorization-ticket-not-executable"),
    guardedRealCommandAuditCheck("manifest-gate-allowed", "Manifest real install gate is allowed", true, gates.manifestGateAllowed === true, "manifest-gate-not-allowed"),
    guardedRealCommandAuditCheck("run-lock-held", "Single real install run lock is held", true, gates.runLockHeld === true, "run-lock-not-held"),
    guardedRealCommandAuditCheck("fresh-environment-check", "Fresh environment check is attached", true, gates.freshEnvironmentCheckReady === true, "fresh-environment-check-missing"),
    guardedRealCommandAuditCheck("allowlist-passed", "Command allowlist passed immediately before spawn", true, gates.allowlistPassed === true, "command-allowlist-not-passed"),
    guardedRealCommandAuditCheck("command-logs-prepared", "Command log placeholders are prepared", true, gates.commandLogsPrepared === true, "command-log-placeholders-not-prepared"),
    guardedRealCommandAuditCheck("log-paths-inside-root", "Prepared logs stay inside command log root", true, logs.pathsInsideRoot === true && gates.logPathsInsideRoot === true, "command-log-path-outside-root"),
    guardedRealCommandAuditCheck("required-log-files-exist", "Required log files exist before spawn", true, gates.requiredLogFilesExist === true, "command-log-placeholders-not-prepared"),
    guardedRealCommandAuditCheck("admin-uac-policy-known", "Admin/UAC policy is known", true, gates.adminPolicyKnown === true && adminUac.policyKnown !== false, "admin-uac-policy-missing"),
    guardedRealCommandAuditCheck("admin-uac-approved", "Admin/UAC approval is present when required", true, gates.adminUacApproved === true && adminUac.approved !== false, "admin-uac-not-approved"),
    guardedRealCommandAuditCheck("checksum-passed", "Checksum passed before installer spawn", true, gates.checksumPassed === true, "checksum-not-passed"),
    guardedRealCommandAuditCheck("previous-mutation-success", "Verify stage has previous mutation success", spawnGate.stage === "verify", spawnGate.stage !== "verify" || gates.previousMutationSucceeded === true, "previous-mutation-success-required"),
    guardedRealCommandAuditCheck("post-install-verify-handoff", "Post-install verify handoff is ready", true, gates.postInstallVerifyReady === true, "post-install-verify-handoff-missing"),
    guardedRealCommandAuditCheck("path-repair-handoff", "PATH repair handoff is ready or not needed", true, gates.pathRepairHandoffReady === true, "path-repair-handoff-missing"),
    guardedRealCommandAuditCheck("completion-check-gate", "Completion check remains the login gate", true, gates.completionCheckReady === true, "completion-check-login-gate-missing"),
  ];
  const requiredChecks = checks.filter((check) => check.required);
  const failedChecks = requiredChecks.filter((check) => check.satisfied !== true);
  const failedBlockers = [...new Set(failedChecks.map((check) => check.blocker).filter(Boolean))];
  const blockers = [...new Set([...(spawnGate.blockers || []), ...failedBlockers])];
  const blockersWithoutExecutor = blockers.filter((blocker) => blocker !== "real-executor-not-implemented");
  const readyExceptExecutor = blockersWithoutExecutor.length === 0 &&
    blockers.includes("real-executor-not-implemented");
  const canRunNow = failedChecks.length === 0 &&
    blockers.length === 0 &&
    REAL_INSTALL_EXECUTOR_IMPLEMENTED === true;

  return {
    mode: "guarded-real-command-execution-audit",
    status: canRunNow ? "ready" : "blocked",
    stage: spawnGate.stage || "",
    itemId: spawnGate.itemId || "",
    source: spawnGate.source || "",
    sourcePriority: spawnGate.sourcePriority || "",
    canRunNow,
    readyExceptExecutor,
    executorImplemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    requiredCheckCount: requiredChecks.length,
    failedCheckCount: failedChecks.length,
    checks,
    failedChecks,
    blockers,
    invariants: [
      "desktop one-click authorization must be present before real spawn",
      "run lock must be held before cache, installer, npm, PATH, or log mutation",
      "fresh environment check must run immediately before real mutation",
      "checksum must pass before installer spawn",
      "admin/UAC approval must be explicit when required",
      "post-install verify must gate the next item",
      "completion check remains the only login unlock gate",
    ],
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: canRunNow,
      willMutateSystem: false,
    },
  };
}

function guardedCommandResultDecision(commandResult = {}, spawnGate = {}, options = {}) {
  const exitCode = Number.isFinite(commandResult.exitCode)
    ? commandResult.exitCode
    : (commandResult.ok === true ? 0 : 1);
  const commandPolicy = commandResult.exitCodePolicy || spawnGate.exitCodePolicy || {
    kind: spawnGate.commandKind || commandResult.commandKind || "",
    successCodes: [0],
    retryableFailureCodes: [1618],
    fallbackFailureCodes: [1619],
    userCancelledCodes: [1602],
  };
  const stage = {
    name: spawnGate.stage || commandResult.stage || "",
    exitCodePolicy: commandPolicy,
  };
  const attempt = {
    sourcePriority: spawnGate.sourcePriority || commandResult.sourcePriority || "primary",
    source: spawnGate.source || commandResult.source || "",
    hasFallbackSource: options.hasFallbackSource === true ||
      commandResult.hasFallbackSource === true ||
      spawnGate.hasFallbackSource === true ||
      (spawnGate.sourcePriority || commandResult.sourcePriority || "primary") === "primary",
  };
  const decision = decideRealInstallStageResult({ exitCode }, stage, attempt, options);
  const retryable = decision.action === "retry-current-source-later" ||
    decision.action === "try-fallback-source" ||
    commandResult.retryable === true;
  return {
    exitCode,
    ok: decision.classification?.ok === true,
    retryable,
    decision,
  };
}

async function finalizeGuardedRealCommandRunnerLogs(spawnGate = {}, commandResult = {}, options = {}) {
  const startedAt = new Date().toISOString();
  const files = spawnGate.logs?.files || {};
  const logRoot = spawnGate.logs?.root || files.root || "";
  const requiredPreparedFiles = [
    files.beforeSnapshot,
    files.stdout,
    files.stderr,
    files.events,
  ].filter(Boolean);
  const pathsInsideRoot = Boolean(logRoot) &&
    [files.afterSnapshot, files.resumeHint, ...requiredPreparedFiles]
      .filter(Boolean)
      .every((filePath) => isPathInside(logRoot, filePath));
  const preparedLogsExist = requiredPreparedFiles.length === 4 &&
    requiredPreparedFiles.every((filePath) => existsSync(filePath));
  const finalizationEnabled = options.commandResultFinalizationEnabled === true ||
    options.finalizeCommandLogs === true;
  const canFinalize = finalizationEnabled &&
    spawnGate.mode === "guarded-real-command-spawn-gate" &&
    pathsInsideRoot &&
    preparedLogsExist &&
    Boolean(files.afterSnapshot && files.events);
  const blockers = [
    ...(finalizationEnabled ? [] : ["command-result-finalization-disabled"]),
    ...(spawnGate.mode === "guarded-real-command-spawn-gate" ? [] : ["spawn-gate-missing"]),
    ...(pathsInsideRoot ? [] : ["command-result-log-path-outside-root"]),
    ...(preparedLogsExist ? [] : ["command-result-prepared-logs-missing"]),
    ...(files.afterSnapshot ? [] : ["command-result-after-snapshot-missing"]),
    ...(files.events ? [] : ["command-result-events-log-missing"]),
  ];

  if (!canFinalize) {
    return {
      ok: false,
      mode: "guarded-real-command-result-finalization",
      reason: blockers[0] || "command-result-finalization-blocked",
      finalized: false,
      willFinalize: false,
      willSpawn: false,
      willMutateSystem: false,
      startedAt,
      completedAt: new Date().toISOString(),
      blockers,
      spawnGate,
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
        willSpawn: false,
        willMutateSystem: false,
      },
    };
  }

  const resultDecision = guardedCommandResultDecision(commandResult, spawnGate, options);
  const completedAt = new Date().toISOString();
  const normalizedResult = {
    ok: commandResult.ok === true || resultDecision.ok === true,
    exitCode: resultDecision.exitCode,
    stdoutBytes: Number(commandResult.stdoutBytes || 0),
    stderrBytes: Number(commandResult.stderrBytes || 0),
    durationMs: Number(commandResult.durationMs || 0),
    signal: commandResult.signal || "",
    decision: resultDecision.decision,
    retryable: resultDecision.retryable,
  };

  await writeJsonFile(files.afterSnapshot, {
    mode: "guarded-real-command-after-snapshot",
    itemId: spawnGate.itemId || "",
    source: spawnGate.source || "",
    stage: spawnGate.stage || "",
    commandKind: spawnGate.commandKind || "",
    command: spawnGate.command || "",
    args: spawnGate.args || [],
    packageSpec: spawnGate.packageSpec || "",
    capturedAt: completedAt,
    result: normalizedResult,
    runtimeGuarantees: {
      willSpawn: false,
      willMutateSystem: false,
    },
  });
  await appendJsonLine(files.events, {
    time: completedAt,
    mode: "guarded-real-command-result-finalization",
    state: normalizedResult.ok ? "completed" : "failed",
    itemId: spawnGate.itemId || "",
    source: spawnGate.source || "",
    stage: spawnGate.stage || "",
    exitCode: normalizedResult.exitCode,
    action: normalizedResult.decision.action,
    retryable: normalizedResult.retryable,
    willSpawn: false,
    willMutateSystem: false,
  });

  let resumeHintWritten = false;
  let resumeHintPayload = null;
  if (!normalizedResult.ok && normalizedResult.retryable && files.resumeHint) {
    resumeHintPayload = {
      mode: "guarded-real-command-resume-hint",
      itemId: spawnGate.itemId || "",
      source: spawnGate.source || "",
      sourcePriority: spawnGate.sourcePriority || "",
      stage: spawnGate.stage || "",
      failedAt: completedAt,
      exitCode: normalizedResult.exitCode,
      retryable: true,
      action: normalizedResult.decision.action,
      resumeFrom: spawnGate.logs?.root || "",
      requiresNewAuthorizationTicket: normalizedResult.decision.action === "stop-user-cancelled",
      nextSource: normalizedResult.decision.action === "try-fallback-source" ? "fallback" : "",
    };
    await writeJsonFile(files.resumeHint, resumeHintPayload);
    resumeHintWritten = true;
  }

  return {
    ok: normalizedResult.ok,
    mode: "guarded-real-command-result-finalization",
    reason: normalizedResult.ok ? "guarded-command-result-finalized" : "guarded-command-result-finalized-failed",
    finalized: true,
    willFinalize: true,
    willSpawn: false,
    willMutateSystem: false,
    startedAt,
    completedAt,
    spawnGate,
    result: normalizedResult,
    files: {
      afterSnapshot: files.afterSnapshot || "",
      events: files.events || "",
      resumeHint: resumeHintWritten ? files.resumeHint : "",
    },
    resumeHint: resumeHintPayload,
    resumeHintWritten,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: false,
      willMutateSystem: false,
    },
    message: "Guarded command result logs were finalized from a supplied result; no command was spawned by this finalizer.",
  };
}

function buildGuardedCommandFixtureRunnerPlan(spawnGate = {}, options = {}) {
  const fixtureRoot = options.fixtureRoot ? resolve(options.fixtureRoot) : "";
  const allowFixtureRuntimeHost = options.allowFixtureRuntimeHost === true;
  const enabled = options.fixtureCommandRunnerEnabled === true;
  const command = options.command || spawnGate.command || "";
  const args = Array.isArray(options.args) ? options.args : (Array.isArray(spawnGate.args) ? spawnGate.args : []);
  const resolvedCommand = command ? resolveWindowsCommand(command) : "";
  const commandInsideFixtureRoot = fixtureRoot && resolvedCommand && isPathInside(fixtureRoot, resolvedCommand);
  const runtimeHostAllowed = allowFixtureRuntimeHost &&
    resolvedCommand === process.execPath &&
    fixtureRuntimeScriptInsideRoot({ args }, fixtureRoot);
  const files = spawnGate.logs?.files || {};
  const requiredLogFiles = [files.beforeSnapshot, files.stdout, files.stderr, files.events].filter(Boolean);
  const logsReady = spawnGate.gates?.commandLogsPrepared === true &&
    requiredLogFiles.length === 4 &&
    requiredLogFiles.every((filePath) => filePath && existsSync(filePath)) &&
    requiredLogFiles.every((filePath) => isPathInside(spawnGate.logs?.root || "", filePath));
  const timeoutMs = Number(options.timeoutMs || 300000);
  const blockers = [
    ...(enabled ? [] : ["fixture-command-runner-disabled"]),
    ...(fixtureRoot ? [] : ["fixture-command-runner-root-missing"]),
    ...(command ? [] : ["fixture-command-runner-command-missing"]),
    ...(logsReady ? [] : ["fixture-command-runner-logs-not-ready"]),
    ...(Number.isFinite(timeoutMs) && timeoutMs > 0 && timeoutMs <= 300000 ? [] : ["fixture-command-runner-timeout-invalid"]),
    ...(resolvedCommand && (commandInsideFixtureRoot || runtimeHostAllowed) ? [] : ["fixture-command-runner-command-outside-root"]),
  ];

  return {
    mode: "guarded-command-fixture-runner-plan",
    fixtureOnly: true,
    enabled,
    canRun: blockers.length === 0,
    willRun: blockers.length === 0,
    willSpawn: blockers.length === 0,
    willMutateSystem: false,
    fixtureRoot,
    command,
    resolvedCommand,
    args,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 300000,
    allowFixtureRuntimeHost,
    commandInsideFixtureRoot,
    runtimeHostAllowed,
    logsReady,
    logFiles: files,
    blockers,
    runtimeGuarantees: {
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willMutateSystem: false,
    },
    message: blockers.length
      ? "Guarded fixture command runner is blocked; no command will run."
      : "Guarded fixture command runner may spawn only a fixture command and stream logs into prepared files.",
  };
}

function runGuardedFixtureCommandProcess(runnerPlan = {}) {
  return new Promise((resolveResult) => {
    const startedAt = Date.now();
    const invocation = buildSpawnInvocation(runnerPlan.resolvedCommand, runnerPlan.args || []);
    const child = spawn(invocation.command, invocation.args, {
      cwd: runnerPlan.fixtureRoot,
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments: invocation.windowsVerbatimArguments === true,
    });
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolveResult({
        mode: "guarded-command-fixture-runner-result",
        willSpawn: true,
        fixtureOnly: true,
        command: runnerPlan.command,
        args: runnerPlan.args || [],
        stdoutBytes,
        stderrBytes,
        durationMs: Date.now() - startedAt,
        ...result,
      });
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Process may already be gone.
      }
      finish({
        ok: false,
        reason: "fixture-command-runner-timeout",
        exitCode: null,
      });
    }, runnerPlan.timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdoutBytes += chunk.length;
      appendFile(runnerPlan.logFiles.stdout, chunk).catch(() => {});
    });
    child.stderr.on("data", (chunk) => {
      stderrBytes += chunk.length;
      appendFile(runnerPlan.logFiles.stderr, chunk).catch(() => {});
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      finish({
        ok: false,
        reason: "fixture-command-runner-error",
        exitCode: null,
        error: error.message,
      });
    });
    child.on("close", (exitCode, signal) => {
      clearTimeout(timer);
      finish({
        ok: exitCode === 0,
        reason: exitCode === 0 ? "fixture-command-runner-exit-zero" : "fixture-command-runner-exit-nonzero",
        exitCode,
        signal: signal || "",
      });
    });
  });
}

async function runGuardedCommandFixtureRunner(spawnGate = {}, options = {}) {
  const plan = buildGuardedCommandFixtureRunnerPlan(spawnGate, options);
  const startedAt = new Date().toISOString();
  if (!plan.canRun) {
    return {
      ok: false,
      mode: "guarded-command-fixture-runner",
      reason: plan.blockers[0] || "fixture-command-runner-blocked",
      fixtureOnly: true,
      willSpawn: false,
      willMutateSystem: false,
      startedAt,
      completedAt: new Date().toISOString(),
      plan,
      runtimeGuarantees: {
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
        willMutateSystem: false,
      },
    };
  }

  await appendJsonLine(plan.logFiles.events, {
    time: new Date().toISOString(),
    mode: "guarded-command-fixture-runner",
    state: "spawn-started",
    itemId: spawnGate.itemId || "",
    stage: spawnGate.stage || "",
    fixtureOnly: true,
    willMutateSystem: false,
  });
  const processResult = await runGuardedFixtureCommandProcess(plan);
  await appendJsonLine(plan.logFiles.events, {
    time: new Date().toISOString(),
    mode: "guarded-command-fixture-runner",
    state: "spawn-exited",
    itemId: spawnGate.itemId || "",
    stage: spawnGate.stage || "",
    exitCode: processResult.exitCode,
    stdoutBytes: processResult.stdoutBytes,
    stderrBytes: processResult.stderrBytes,
    fixtureOnly: true,
    willMutateSystem: false,
  });
  const finalization = await finalizeGuardedRealCommandRunnerLogs(spawnGate, processResult, {
    ...options,
    commandResultFinalizationEnabled: true,
  });

  return {
    ok: finalization.ok === true,
    mode: "guarded-command-fixture-runner",
    reason: finalization.ok === true ? "fixture-command-runner-finalized" : "fixture-command-runner-finalized-failed",
    fixtureOnly: true,
    willSpawn: true,
    willMutateSystem: false,
    startedAt,
    completedAt: new Date().toISOString(),
    plan,
    processResult,
    finalization,
    runtimeGuarantees: {
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willMutateSystem: false,
    },
    message: "Guarded fixture runner spawned only an approved fixture command, streamed logs, and finalized result logs.",
  };
}

function buildGuardedRealCommandRunnerEnvPlan(spawnGate = {}, options = {}) {
  const allowedInheritedKeys = [
    "PATH",
    "SystemRoot",
    "TEMP",
    "TMP",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "ProgramFiles",
    "ProgramFiles(x86)",
  ];
  const injected = {};
  if (spawnGate.stage === "npm-install" && spawnGate.registry) {
    injected.npm_config_registry = spawnGate.registry;
  }
  const sensitiveKeyPatterns = [
    /TOKEN/i,
    /SECRET/i,
    /PASSWORD/i,
    /KEY$/i,
    /AUTH/i,
  ];
  return {
    mode: "guarded-real-command-env-plan",
    inheritMode: "allowlist",
    allowedInheritedKeys,
    injected,
    sensitiveKeyPatterns: sensitiveKeyPatterns.map((pattern) => pattern.source),
    stripsSensitiveKeys: true,
    willInjectRegistry: Boolean(injected.npm_config_registry),
    willMutateParentEnv: false,
    runtimeGuarantees: {
      willMutateSystem: false,
    },
  };
}

function buildGuardedRealCommandRunnerSpawnPlan(spawnGate = {}, options = {}) {
  const timeoutMs = Number(options.timeoutMs || spawnGate.timeoutMs || spawnGate.commandTimeoutMs || 300000);
  const normalizedTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 && timeoutMs <= 30 * 60 * 1000
    ? timeoutMs
    : 300000;
  const invocation = buildSpawnInvocation(spawnGate.command || "", Array.isArray(spawnGate.args) ? spawnGate.args : []);
  const cwd = options.cwd ? resolve(options.cwd) : (spawnGate.logs?.root || "");
  const logRoot = spawnGate.logs?.root || "";
  const files = spawnGate.logs?.files || {};
  const finalizationFilesInsideRoot = Boolean(logRoot) &&
    [files.afterSnapshot, files.resumeHint, files.events]
      .filter(Boolean)
      .every((filePath) => isPathInside(logRoot, filePath));
  const mutationByStage = {
    install: "installer-system-mutation",
    "npm-install": "npm-global-mutation",
    verify: "post-install-read-only",
  };
  const stageMutatesSystem = ["install", "npm-install"].includes(spawnGate.stage || "");
  return {
    mode: "guarded-real-command-spawn-plan",
    canSpawn: false,
    willSpawn: false,
    willMutateSystem: stageMutatesSystem,
    shell: false,
    windowsHide: true,
    detached: false,
    cwd,
    cwdPolicy: cwd ? "explicit" : "missing-explicit-cwd",
    resolvedCommand: invocation.command || "",
    spawnInvocation: {
      command: invocation.command || "",
      args: Array.isArray(invocation.args) ? invocation.args : [],
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments: invocation.windowsVerbatimArguments === true,
      detached: false,
    },
    stdioPlan: {
      stdin: "ignore",
      stdout: "pipe-to-prepared-log",
      stderr: "pipe-to-prepared-log",
      stdoutFile: files.stdout || "",
      stderrFile: files.stderr || "",
      eventsFile: files.events || "",
      appendMode: true,
      streamDuringSpawn: true,
    },
    timeoutMs: normalizedTimeoutMs,
    killPolicy: {
      onTimeout: "kill-child-process",
      timeoutExitCode: null,
      recordsTimeoutEvent: true,
    },
    envPlan: buildGuardedRealCommandRunnerEnvPlan(spawnGate, options),
    exitCodePolicy: spawnGate.exitCodePolicy || buildInstallerExitCodePolicy(spawnGate.commandKind || spawnGate.stage || "unknown"),
    finalizationPlan: {
      finalizeAfterClose: true,
      commandResultFinalizationEnabledRequired: true,
      afterSnapshot: files.afterSnapshot || "",
      resumeHint: files.resumeHint || "",
      events: files.events || "",
      pathsInsideRoot: finalizationFilesInsideRoot,
      writesResumeHintOnRetryableFailure: true,
      writesAfterSnapshotOnAnyProcessClose: true,
    },
    handoffPlan: {
      success: spawnGate.stage === "verify" ? "completion-or-next-item" : "post-install-verify",
      retryableFailure: spawnGate.sourcePriority === "primary" ? "retry-or-fallback-source" : "retry-or-stop",
      userCancelled: "stop-and-require-new-authorization-ticket",
      verifyMustPassBeforeNextItem: true,
    },
    mutationScope: {
      stage: spawnGate.stage || "",
      kind: mutationByStage[spawnGate.stage] || "unknown",
      expectedToMutateWhenImplemented: stageMutatesSystem,
      willMutateSystem: stageMutatesSystem,
    },
    sourceAttempt: {
      itemId: spawnGate.itemId || "",
      source: spawnGate.source || "",
      sourcePriority: spawnGate.sourcePriority || "",
      stage: spawnGate.stage || "",
      attemptId: [spawnGate.itemId, spawnGate.source, spawnGate.stage].filter(Boolean).join(":"),
    },
  };
}

function buildGuardedRealCommandRunnerPlan(spawnGate = {}, options = {}) {
  const enabled = options.realCommandRunnerEnabled === true;
  const allowlist = commandAllowlistDecision({
    kind: spawnGate.commandKind || "",
    command: spawnGate.command || "",
    args: Array.isArray(spawnGate.args) ? spawnGate.args : [],
    packageSpec: spawnGate.packageSpec || "",
    registry: spawnGate.registry || "",
    integrity: options.integrity || spawnGate.integrity || "",
  }, spawnGate.stage || "");
  const logsReady = spawnGate.gates?.commandLogsPrepared === true &&
    spawnGate.logs?.pathsInsideRoot === true &&
    (spawnGate.logs?.requiredLogFiles || []).every((filePath) => filePath && existsSync(filePath));
  const spawnGateClearedForRunner = Array.isArray(spawnGate.blockers) &&
    spawnGate.blockers.every((blocker) => blocker === "real-executor-not-implemented");
  const spawnPlan = buildGuardedRealCommandRunnerSpawnPlan(spawnGate, options);
  const executionAudit = buildGuardedRealCommandExecutionAudit(spawnGate, options);
  const blockers = [
    ...(REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["real-executor-not-implemented"]),
    ...(enabled ? [] : ["real-command-runner-disabled"]),
    ...(spawnGate.mode === "guarded-real-command-spawn-gate" ? [] : ["real-command-runner-spawn-gate-missing"]),
    ...(allowlist.allowed === true ? [] : [`real-command-runner-allowlist:${allowlist.reason}`]),
    ...(logsReady ? [] : ["real-command-runner-logs-not-ready"]),
    ...(spawnGateClearedForRunner ? [] : ["real-command-runner-spawn-gate-not-cleared"]),
    ...(executionAudit.canRunNow === true || executionAudit.readyExceptExecutor === true ? [] : ["real-command-runner-execution-audit-blocked"]),
  ];
  const canRun = REAL_INSTALL_EXECUTOR_IMPLEMENTED &&
    enabled &&
    spawnGate.mode === "guarded-real-command-spawn-gate" &&
    allowlist.allowed === true &&
    logsReady &&
    Array.isArray(spawnGate.blockers) &&
    spawnGate.blockers.length === 0 &&
    executionAudit.canRunNow === true;

  return {
    mode: "guarded-real-command-runner-plan",
    status: canRun ? "ready" : "blocked",
    enabled,
    executorImplemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    canRun,
    willRun: canRun,
    willSpawn: canRun,
    willMutateSystem: false,
    itemId: spawnGate.itemId || "",
    source: spawnGate.source || "",
    sourcePriority: spawnGate.sourcePriority || "",
    stage: spawnGate.stage || "",
    commandKind: spawnGate.commandKind || "",
    command: spawnGate.command || "",
    args: Array.isArray(spawnGate.args) ? spawnGate.args : [],
    packageSpec: spawnGate.packageSpec || "",
    exitCodePolicy: spawnGate.exitCodePolicy || spawnPlan.exitCodePolicy,
    allowlist,
    logsReady,
    spawnGateClearedExceptExecutor: spawnGateClearedForRunner,
    spawnGateClearedForRunner,
    executionAudit,
    spawnPlan,
    processSeal: buildGuardedRealCommandProcessSeal(spawnGate, {
      mode: "guarded-real-command-runner-plan",
      enabled,
      executorImplemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      canRun,
      willSpawn: canRun,
      logsReady,
      spawnGateClearedExceptExecutor: spawnGateClearedForRunner,
      spawnPlan,
      envPlan: spawnPlan.envPlan,
    }),
    envPlan: spawnPlan.envPlan,
    stdioPlan: spawnPlan.stdioPlan,
    finalizationPlan: spawnPlan.finalizationPlan,
    handoffPlan: spawnPlan.handoffPlan,
    mutationScope: spawnPlan.mutationScope,
    sourceAttempt: spawnPlan.sourceAttempt,
    blockers,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: canRun && spawnGate.stage === "install",
      willRunNpmInstall: canRun && spawnGate.stage === "npm-install",
      willRepairPath: false,
      willSpawn: canRun,
      willWriteInstallLogs: canRun,
      willMutateSystem: false,
    },
    nextRequiredWork: [
      "keep local verification non-destructive unless the desktop one-click runner is explicitly enabled",
      "perform allowlist check immediately before spawn",
      "stream stdout/stderr to prepared logs during spawn",
      "call finalizeGuardedRealCommandRunnerLogs after process close",
      "handoff success to post-install verify and failure to resume/fallback",
      "run the first real desktop one-click smoke in a clean Windows VM",
    ],
    message: "Guarded real command runner is implemented but fail-closed unless the desktop one-click runner gate, authorization evidence, logs, run lock, fresh check, checksum, allowlist, and process seal are all satisfied.",
  };
}

function buildGuardedRealCommandProcessSeal(spawnGate = {}, runnerPlan = {}, options = {}) {
  const spawnPlan = runnerPlan.spawnPlan || {};
  const invocation = buildSpawnInvocation(spawnGate.command || "", Array.isArray(spawnGate.args) ? spawnGate.args : []);
  const plannedInvocation = spawnPlan.spawnInvocation || {};
  const files = spawnGate.logs?.files || {};
  const logRoot = spawnGate.logs?.root || files.root || "";
  const requiredPreparedFiles = [
    files.beforeSnapshot,
    files.stdout,
    files.stderr,
    files.events,
  ].filter(Boolean);
  const finalizationFiles = [
    files.afterSnapshot,
    files.resumeHint,
  ].filter(Boolean);
  const allLogFiles = [...requiredPreparedFiles, ...finalizationFiles];
  const logPathsInsideRoot = Boolean(logRoot) &&
    allLogFiles.length >= 6 &&
    allLogFiles.every((filePath) => isPathInside(logRoot, filePath));
  const requiredPreparedFilesExist = requiredPreparedFiles.length === 4 &&
    requiredPreparedFiles.every((filePath) => filePath && existsSync(filePath));
  const args = Array.isArray(spawnGate.args) ? spawnGate.args : [];
  const plannedArgs = Array.isArray(plannedInvocation.args) ? plannedInvocation.args : [];
  const commandMatches = (plannedInvocation.command || "") === (invocation.command || "");
  const argsMatch = JSON.stringify(plannedArgs) === JSON.stringify(invocation.args || []);
  const stdioPlan = spawnPlan.stdioPlan || {};
  const stdioMatches = stdioPlan.stdoutFile === files.stdout &&
    stdioPlan.stderrFile === files.stderr &&
    stdioPlan.eventsFile === files.events &&
    stdioPlan.stdout === "pipe-to-prepared-log" &&
    stdioPlan.stderr === "pipe-to-prepared-log" &&
    stdioPlan.stdin === "ignore";
  const finalizationPlan = spawnPlan.finalizationPlan || {};
  const finalizationMatches = finalizationPlan.afterSnapshot === files.afterSnapshot &&
    finalizationPlan.resumeHint === files.resumeHint &&
    finalizationPlan.events === files.events &&
    finalizationPlan.finalizeAfterClose === true &&
    finalizationPlan.commandResultFinalizationEnabledRequired === true;
  const envPlan = spawnPlan.envPlan || runnerPlan.envPlan || {};
  const envAllowlisted = envPlan.inheritMode === "allowlist" &&
    envPlan.stripsSensitiveKeys === true &&
    envPlan.willMutateParentEnv === false;
  const timeoutMs = Number(spawnPlan.timeoutMs || 0);
  const timeoutBounded = Number.isFinite(timeoutMs) && timeoutMs > 0 && timeoutMs <= 30 * 60 * 1000;
  const spawnGateBlockers = Array.isArray(spawnGate.blockers) ? spawnGate.blockers : [];
  const spawnGateClearOrExecutorOnly = spawnGateBlockers.every((blocker) => blocker === "real-executor-not-implemented");
  const processEntry = options.processEntry === true;
  const processEntryReady = !processEntry || (
    runnerPlan.canRun === true &&
    runnerPlan.willSpawn === true &&
    runnerPlan.executorImplemented === true &&
    spawnGateBlockers.length === 0
  );
  const mutatingCommandStage = ["install", "npm-install"].includes(spawnGate.stage || "");
  const mutationScopeMatchesStage = mutatingCommandStage
    ? spawnPlan.mutationScope?.willMutateSystem === true
    : spawnPlan.mutationScope?.willMutateSystem === false;
  const blockers = [
    ...(REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["real-executor-not-implemented"]),
    ...(spawnGate.mode === "guarded-real-command-spawn-gate" ? [] : ["process-seal-spawn-gate-missing"]),
    ...(runnerPlan.mode === "guarded-real-command-runner-plan" ? [] : ["process-seal-runner-plan-missing"]),
    ...(runnerPlan.enabled === true ? [] : ["process-seal-runner-disabled"]),
    ...(runnerPlan.logsReady === true ? [] : ["process-seal-logs-not-ready"]),
    ...(spawnGateClearOrExecutorOnly ? [] : ["process-seal-spawn-gate-not-cleared"]),
    ...(commandMatches && argsMatch ? [] : ["process-seal-command-mismatch"]),
    ...(spawnPlan.shell === false && plannedInvocation.shell === false ? [] : ["process-seal-shell-enabled"]),
    ...(spawnPlan.detached === false && plannedInvocation.detached === false ? [] : ["process-seal-detached-enabled"]),
    ...(spawnPlan.windowsHide === true && plannedInvocation.windowsHide === true ? [] : ["process-seal-window-not-hidden"]),
    ...(stdioMatches ? [] : ["process-seal-stdio-log-mismatch"]),
    ...(finalizationMatches ? [] : ["process-seal-finalization-log-mismatch"]),
    ...(logPathsInsideRoot && finalizationPlan.pathsInsideRoot === true ? [] : ["process-seal-log-path-outside-root"]),
    ...(requiredPreparedFilesExist ? [] : ["process-seal-prepared-logs-missing"]),
    ...(envAllowlisted ? [] : ["process-seal-env-not-allowlisted"]),
    ...(timeoutBounded ? [] : ["process-seal-timeout-invalid"]),
    ...(mutationScopeMatchesStage ? [] : ["process-seal-mutation-scope-invalid"]),
    ...(processEntryReady ? [] : ["process-seal-process-entry-not-ready"]),
  ];
  const blockersWithoutExecutor = blockers.filter((blocker) => blocker !== "real-executor-not-implemented");

  return {
    mode: "guarded-real-command-process-seal",
    status: blockers.length === 0 ? "sealed" : "blocked",
    canSpawn: blockers.length === 0,
    willSpawn: blockers.length === 0,
    willMutateSystem: blockers.length === 0 && mutatingCommandStage,
    readyExceptExecutor: blockersWithoutExecutor.length === 0 && blockers.includes("real-executor-not-implemented"),
    processEntry,
    itemId: spawnGate.itemId || "",
    stage: spawnGate.stage || "",
    source: spawnGate.source || "",
    sourcePriority: spawnGate.sourcePriority || "",
    command: spawnGate.command || "",
    args,
    resolvedCommand: invocation.command || "",
    checks: {
      commandMatches,
      argsMatch,
      shellDisabled: spawnPlan.shell === false && plannedInvocation.shell === false,
      detachedDisabled: spawnPlan.detached === false && plannedInvocation.detached === false,
      windowHidden: spawnPlan.windowsHide === true && plannedInvocation.windowsHide === true,
      stdioMatches,
      finalizationMatches,
      logPathsInsideRoot,
      requiredPreparedFilesExist,
      envAllowlisted,
      timeoutBounded,
      mutationScopeMatchesStage,
      spawnGateClearOrExecutorOnly,
      processEntryReady,
    },
    logs: {
      root: logRoot,
      requiredPreparedFiles,
      finalizationFiles,
      stdoutFile: stdioPlan.stdoutFile || "",
      stderrFile: stdioPlan.stderrFile || "",
      eventsFile: stdioPlan.eventsFile || "",
      afterSnapshot: finalizationPlan.afterSnapshot || "",
      resumeHint: finalizationPlan.resumeHint || "",
    },
    envPlan,
    blockers,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: blockers.length === 0 && spawnGate.stage === "install",
      willRunNpmInstall: blockers.length === 0 && spawnGate.stage === "npm-install",
      willRepairPath: false,
      willSpawn: blockers.length === 0,
      willWriteInstallLogs: blockers.length === 0,
      willMutateSystem: blockers.length === 0 && mutatingCommandStage,
    },
    message: blockers.length === 0
      ? "Guarded real command process seal passed immediately before spawn."
      : "Guarded real command process seal blocked spawn before any process was created.",
  };
}

function envForGuardedRealCommandRunner(envPlan = {}, baseEnv = process.env) {
  const output = {};
  const allowed = Array.isArray(envPlan.allowedInheritedKeys) ? envPlan.allowedInheritedKeys : [];
  const keyMap = new Map(Object.keys(baseEnv || {}).map((key) => [key.toLowerCase(), key]));
  for (const key of allowed) {
    const actualKey = keyMap.get(String(key).toLowerCase());
    if (!actualKey) continue;
    output[actualKey] = baseEnv[actualKey];
  }
  for (const [key, value] of Object.entries(envPlan.injected || {})) {
    output[key] = String(value);
  }
  return output;
}

async function runGuardedRealCommandProcess(spawnGate = {}, runnerPlan = {}, options = {}) {
  const processSeal = buildGuardedRealCommandProcessSeal(spawnGate, runnerPlan, {
    ...options,
    processEntry: true,
  });
  if (processSeal.canSpawn !== true) {
    return {
      mode: "guarded-real-command-process-result",
      ok: false,
      willSpawn: false,
      reason: processSeal.blockers[0] || "guarded-real-command-process-seal-blocked",
      exitCode: null,
      stdoutBytes: 0,
      stderrBytes: 0,
      durationMs: 0,
      processSeal,
    };
  }
  const startedAt = Date.now();
  const spawnPlan = runnerPlan.spawnPlan || {};
  const invocation = spawnPlan.spawnInvocation || {};
  const logFiles = spawnPlan.stdioPlan || {};
  try {
    await appendJsonLine(logFiles.eventsFile, {
      time: new Date().toISOString(),
      mode: "guarded-real-command-runner",
      state: "spawn-started",
      itemId: spawnGate.itemId || "",
      stage: spawnGate.stage || "",
      source: spawnGate.source || "",
      sourcePriority: spawnGate.sourcePriority || "",
      processSeal: {
        mode: processSeal.mode,
        status: processSeal.status,
        canSpawn: processSeal.canSpawn,
      },
    });
  } catch (error) {
    return {
      mode: "guarded-real-command-process-result",
      ok: false,
      willSpawn: false,
      reason: "guarded-real-command-start-log-failed",
      exitCode: null,
      stdoutBytes: 0,
      stderrBytes: 0,
      durationMs: Date.now() - startedAt,
      processSeal,
      error: error.message,
    };
  }
  return new Promise((resolveResult) => {
    const child = spawn(invocation.command, invocation.args || [], {
      cwd: spawnPlan.cwd || undefined,
      env: envForGuardedRealCommandRunner(spawnPlan.envPlan || {}, options.baseEnv || process.env),
      shell: false,
      windowsHide: true,
      detached: false,
      windowsVerbatimArguments: invocation.windowsVerbatimArguments === true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolveResult({
        mode: "guarded-real-command-process-result",
        willSpawn: true,
        command: runnerPlan.command,
        args: runnerPlan.args || [],
        stdoutBytes,
        stderrBytes,
        durationMs: Date.now() - startedAt,
        exitCodePolicy: runnerPlan.exitCodePolicy || spawnPlan.exitCodePolicy || null,
        ...result,
      });
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Process may already be gone.
      }
      appendJsonLine(logFiles.eventsFile, {
        time: new Date().toISOString(),
        mode: "guarded-real-command-runner",
        state: "spawn-timeout",
        itemId: spawnGate.itemId || "",
        stage: spawnGate.stage || "",
        timeoutMs: spawnPlan.timeoutMs,
      }).catch(() => {});
      finish({
        ok: false,
        reason: "guarded-real-command-timeout",
        exitCode: null,
      });
    }, spawnPlan.timeoutMs || 300000);

    child.stdout.on("data", (chunk) => {
      stdoutBytes += chunk.length;
      appendFile(logFiles.stdoutFile, chunk).catch(() => {});
    });
    child.stderr.on("data", (chunk) => {
      stderrBytes += chunk.length;
      appendFile(logFiles.stderrFile, chunk).catch(() => {});
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      appendJsonLine(logFiles.eventsFile, {
        time: new Date().toISOString(),
        mode: "guarded-real-command-runner",
        state: "spawn-error",
        itemId: spawnGate.itemId || "",
        stage: spawnGate.stage || "",
        error: error.message,
      }).catch(() => {});
      finish({
        ok: false,
        reason: "guarded-real-command-error",
        exitCode: null,
        error: error.message,
      });
    });
    child.on("close", (exitCode, signal) => {
      clearTimeout(timer);
      finish({
        ok: exitCode === 0,
        reason: exitCode === 0 ? "guarded-real-command-exit-zero" : "guarded-real-command-exit-nonzero",
        exitCode,
        signal: signal || "",
      });
    });
  });
}

async function runGuardedRealCommandRunner(spawnGate = {}, options = {}) {
  const plan = buildGuardedRealCommandRunnerPlan(spawnGate, options);
  const startedAt = new Date().toISOString();
  if (plan.canRun === true) {
    const processResult = await runGuardedRealCommandProcess(spawnGate, plan, options);
    if (processResult.willSpawn !== true) {
      return {
        ok: false,
        mode: "guarded-real-command-runner",
        reason: processResult.reason || "guarded-real-command-process-did-not-spawn",
        canRun: true,
        willRun: false,
        willSpawn: false,
        willMutateSystem: false,
        startedAt,
        completedAt: new Date().toISOString(),
        plan,
        processResult,
        runtimeGuarantees: {
          willDownload: false,
          willRunInstaller: false,
          willRunNpmInstall: false,
          willRepairPath: false,
          willSpawn: false,
          willWriteInstallLogs: false,
          willMutateSystem: false,
        },
        message: "Guarded real command runner stopped before exit logging or finalization because the process helper did not create a child process.",
      };
    }
    await appendJsonLine(plan.stdioPlan.eventsFile, {
      time: new Date().toISOString(),
      mode: "guarded-real-command-runner",
      state: "spawn-exited",
      itemId: spawnGate.itemId || "",
      stage: spawnGate.stage || "",
      exitCode: processResult.exitCode,
      stdoutBytes: processResult.stdoutBytes,
      stderrBytes: processResult.stderrBytes,
    });
    const finalization = await finalizeGuardedRealCommandRunnerLogs(spawnGate, processResult, {
      ...options,
      commandResultFinalizationEnabled: true,
    });
    return {
      ok: finalization.ok === true,
      mode: "guarded-real-command-runner",
      reason: finalization.ok === true ? "guarded-real-command-finalized" : "guarded-real-command-finalized-failed",
      canRun: true,
      willRun: true,
      willSpawn: true,
      willMutateSystem: false,
      startedAt,
      completedAt: new Date().toISOString(),
      plan,
      processResult,
      finalization,
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: spawnGate.stage === "install",
        willRunNpmInstall: spawnGate.stage === "npm-install",
        willRepairPath: false,
        willSpawn: true,
        willWriteInstallLogs: true,
        willMutateSystem: false,
      },
      message: "Guarded real command runner completed through controlled spawn and finalization.",
    };
  }

  return {
    ok: false,
    mode: "guarded-real-command-runner",
    reason: plan.blockers[0] || "real-command-runner-blocked",
    canRun: false,
    willRun: false,
    willSpawn: false,
    willMutateSystem: false,
    startedAt,
    completedAt: new Date().toISOString(),
    plan,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    message: "Guarded real command runner is currently a fail-closed shell; no real MSI/EXE/npm command is spawned.",
  };
}

async function runControlledGuardedRealCommandRunnerResult(spawnGate = {}, options = {}) {
  const plan = buildGuardedRealCommandRunnerPlan(spawnGate, {
    ...options,
    realCommandRunnerEnabled: options.realCommandRunnerEnabled === true,
  });
  const controlledGateBlockers = [
    ...(plan.logsReady === true ? [] : ["controlled-runner-logs-not-ready"]),
    ...(plan.allowlist?.allowed === true ? [] : ["controlled-runner-allowlist-not-passed"]),
    ...(plan.spawnGateClearedExceptExecutor === true ? [] : ["controlled-runner-spawn-gate-not-cleared"]),
    ...(plan.executionAudit?.readyExceptExecutor === true || plan.executionAudit?.canRunNow === true ? [] : ["controlled-runner-execution-audit-blocked"]),
  ];
  if (controlledGateBlockers.length) {
    return {
      ok: false,
      mode: "controlled-guarded-real-command-runner-result",
      reason: controlledGateBlockers[0],
      canRun: false,
      willRun: false,
      willSpawn: false,
      willMutateSystem: false,
      controlledOnly: true,
      plan,
      blockers: controlledGateBlockers,
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
        willSpawn: false,
        willWriteInstallLogs: false,
        willMutateSystem: false,
      },
      message: "Controlled guarded command runner result was rejected because the spawn gate was not clear except the executor hard switch.",
    };
  }
  const controlled = options.controlledGuardedCommandRunnerResult || {};
  const exitCode = Number.isFinite(controlled.exitCode)
    ? controlled.exitCode
    : (controlled.ok === false ? 1 : 0);
  const processResult = {
    mode: "controlled-guarded-real-command-process-result",
    ok: controlled.ok === true || exitCode === 0,
    reason: controlled.reason || (exitCode === 0 ? "controlled-guarded-command-exit-zero" : "controlled-guarded-command-exit-nonzero"),
    exitCode,
    stdoutBytes: Number(controlled.stdoutBytes || 0),
    stderrBytes: Number(controlled.stderrBytes || 0),
    durationMs: Number(controlled.durationMs || 0),
    signal: controlled.signal || "",
    exitCodePolicy: controlled.exitCodePolicy || spawnGate.exitCodePolicy || plan.exitCodePolicy || null,
    willSpawn: false,
    controlledOnly: true,
  };
  const finalization = await finalizeGuardedRealCommandRunnerLogs(spawnGate, processResult, {
    ...options,
    commandResultFinalizationEnabled: true,
  });
  const finalized = finalization.finalized === true;
  const ok = finalization.ok === true;
  return {
    ok,
    mode: "controlled-guarded-real-command-runner-result",
    reason: finalized
      ? (ok ? "controlled-guarded-command-finalized" : "controlled-guarded-command-finalized-failed")
      : (finalization.reason || "controlled-guarded-command-finalization-blocked"),
    canRun: false,
    willRun: false,
    willSpawn: false,
    willMutateSystem: false,
    controlledOnly: true,
    plan,
    processResult,
    finalization,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willSpawn: false,
      willWriteInstallLogs: finalized,
      willMutateSystem: false,
    },
    message: "Controlled guarded command runner result finalized supplied process data without spawning a command.",
  };
}

function realInstallExecutionOptionsFromPayload(payload = {}) {
  const authorizationPreview = payload.authorizationPreview === true || payload.previewAuthorization === true;
  const explicitUserAuthorized = payload.userAuthorized === true || payload.userAuthorization === true;
  const explicitExecutorEnabled = payload.executorEnabled === true || payload.enableExecutor === true;
  const origin = typeof payload.origin === "string"
    ? payload.origin
    : (typeof payload.authorizationOrigin === "string" ? payload.authorizationOrigin : "");
  const desktopOneClick = payload.desktopOneClick === true ||
    payload.oneClickInstall === true ||
    payload.oneClick === true ||
    origin === REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN;
  const nowMs = Number.isFinite(payload.nowMs) ? payload.nowMs : Date.now();
  const issuedAtMs = Number.isFinite(payload.issuedAtMs) ? payload.issuedAtMs : nowMs;
  const expiresAtMs = Number.isFinite(payload.expiresAtMs)
    ? payload.expiresAtMs
    : issuedAtMs + REAL_INSTALL_AUTHORIZATION_TICKET_TTL_MS;
  const runId = typeof payload.runId === "string" ? payload.runId.trim() : "";
  return {
    authorizationPreview,
    authorizationMode: authorizationPreview
      ? "preview-only"
      : "none",
    authorizationOrigin: desktopOneClick ? REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN : origin,
    desktopOneClick,
    runId,
    issuedAtMs,
    expiresAtMs,
    nowMs,
    commandLogPreparationEnabled: payload.commandLogPreparationEnabled === true || payload.prepareCommandLogs === true,
    controlledRealRunLockEnabled: payload.controlledRealRunLockEnabled === true || payload.realRunLockEnabled === true,
    realRunLockRoot: typeof payload.realRunLockRoot === "string" ? payload.realRunLockRoot : "",
    realRunLockTtlMs: Number.isFinite(payload.realRunLockTtlMs) ? payload.realRunLockTtlMs : undefined,
    freshEnvironmentCheckRequired: true,
    freshEnvironmentCheckReady: payload.freshEnvironmentCheckReady === true,
    userAuthorized: authorizationPreview && explicitUserAuthorized,
    executorEnabled: authorizationPreview && explicitExecutorEnabled,
  };
}

function normalizeTargetIds(targetIds = []) {
  return Array.isArray(targetIds)
    ? [...new Set(targetIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))]
    : [];
}

function normalizeTicketTimestamp(value, fallback) {
  if (Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function buildRealInstallAuthorizationTicketBinding(manifest = {}, targetIds = [], options = {}) {
  const requestedTargetIds = normalizeTargetIds(targetIds);
  const expandedTargetIds = expandTargetIdsWithDependencies(manifest, requestedTargetIds);
  const sourceOrder = [manifest.defaultSource || "domestic", manifest.fallbackSource || "global"];
  const runId = typeof options.runId === "string" && options.runId.trim()
    ? options.runId.trim()
    : "preview-run";
  return {
    manifestVersion: manifest.version || "",
    schemaVersion: manifest.schemaVersion || "",
    runId,
    requestedTargetIds,
    expandedTargetIds,
    sourceOrder,
  };
}

function buildRealInstallAuthorizationTicket(manifest = {}, targetIds = [], options = {}) {
  const authorizationPreview = options.authorizationPreview === true;
  const binding = buildRealInstallAuthorizationTicketBinding(manifest, targetIds, options);
  const requestedTargetIds = binding.requestedTargetIds;
  const expandedTargetIds = binding.expandedTargetIds;
  const sourceOrder = binding.sourceOrder;
  const userAuthorized = authorizationPreview && options.userAuthorized === true;
  const executorEnabled = authorizationPreview && options.executorEnabled === true;
  const desktopOneClick = authorizationPreview && options.desktopOneClick === true;
  const authorizationOrigin = desktopOneClick
    ? REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN
    : (options.authorizationOrigin || "");
  const nowMs = normalizeTicketTimestamp(options.nowMs, Date.now());
  const issuedAtMs = normalizeTicketTimestamp(options.issuedAtMs, nowMs);
  const expiresAtMs = normalizeTicketTimestamp(
    options.expiresAtMs,
    issuedAtMs + REAL_INSTALL_AUTHORIZATION_TICKET_TTL_MS,
  );
  const expired = authorizationPreview && expiresAtMs <= nowMs;
  const hasRunId = Boolean(binding.runId && binding.runId !== "preview-run");
  const freshEnvironmentCheckReady = options.freshEnvironmentCheckReady === true;
  const canAuthorize = userAuthorized &&
    executorEnabled &&
    desktopOneClick &&
    hasRunId &&
    freshEnvironmentCheckReady &&
    !expired &&
    REAL_INSTALL_EXECUTOR_IMPLEMENTED;
  const blockers = [];

  if (!authorizationPreview) {
    blockers.push({
      type: "authorization-ticket-preview-missing",
      message: "No real-install authorization ticket preview was requested.",
    });
  }
  if (!userAuthorized) {
    blockers.push({
      type: "user-authorization-missing",
      message: "User has not explicitly authorized real download/install for this run.",
    });
  }
  if (!executorEnabled) {
    blockers.push({
      type: "real-executor-disabled",
      message: "Real install executor is disabled; normal one-click install remains dry-run.",
    });
  }
  if (!desktopOneClick) {
    blockers.push({
      type: "desktop-one-click-origin-missing",
      message: "Real install authorization must come from the desktop environment one-click button.",
    });
  }
  if (!hasRunId) {
    blockers.push({
      type: "authorization-run-id-missing",
      message: "Real install authorization must be bound to a one-time runId.",
    });
  }
  if (!freshEnvironmentCheckReady) {
    blockers.push({
      type: "fresh-environment-check-missing",
      message: "A fresh environment check must be attached before a real install ticket can execute.",
    });
  }
  if (expired) {
    blockers.push({
      type: "authorization-ticket-expired",
      message: "Real install authorization ticket expired before execution.",
    });
  }
  if (!REAL_INSTALL_EXECUTOR_IMPLEMENTED) {
    blockers.push({
      type: "real-executor-not-implemented",
      message: "Real install executor is not implemented, so the authorization ticket cannot execute.",
    });
  }

  return {
    mode: "real-install-authorization-ticket",
    authorizationMode: authorizationPreview ? (canAuthorize && blockers.length === 0 ? "executable" : "preview-only") : "none",
    previewOnly: !(canAuthorize && blockers.length === 0),
    issued: authorizationPreview,
    authorized: canAuthorize && blockers.length === 0,
    canExecute: canAuthorize && blockers.length === 0,
    willExecute: canAuthorize && blockers.length === 0,
    willDownload: canAuthorize && blockers.length === 0,
    willRunInstaller: canAuthorize && blockers.length === 0,
    willRunNpmInstall: canAuthorize && blockers.length === 0,
    willRepairPath: false,
    willMutateSystem: canAuthorize && blockers.length === 0,
    ticketId: authorizationPreview
      ? `preview-${createHash("sha256").update([
          binding.manifestVersion,
          binding.schemaVersion,
          binding.runId,
          expandedTargetIds.join(","),
          sourceOrder.join(","),
          issuedAtMs,
          expiresAtMs,
          authorizationOrigin,
        ].join("|")).digest("hex").slice(0, 16)}`
      : "",
    manifestVersion: binding.manifestVersion,
    schemaVersion: binding.schemaVersion,
    runId: binding.runId,
    requestedTargetIds,
    expandedTargetIds,
    sourceOrder,
    authorizationOrigin,
    desktopOneClick,
    issuedAtMs: authorizationPreview ? issuedAtMs : 0,
    issuedAt: authorizationPreview ? new Date(issuedAtMs).toISOString() : "",
    expiresAtMs: authorizationPreview ? expiresAtMs : 0,
    expiresAt: authorizationPreview ? new Date(expiresAtMs).toISOString() : "",
    expiresInMs: authorizationPreview ? Math.max(0, expiresAtMs - nowMs) : 0,
    expired,
    requiresFreshEnvCheck: true,
    freshEnvironmentCheckReady,
    requiresPerItemVerify: true,
    requiresChecksumBeforeInstall: manifest.installPolicy?.requireChecksumBeforeRealInstall !== false,
    requiresSilentArgs: true,
    requiresLogCapture: true,
    requiresDesktopOneClickOrigin: true,
    userAuthorized,
    executorEnabled,
    executorImplemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    blockers,
    binding,
    safetyInvariants: [
      "ticket is bound to manifest version, schema version, runId, source order, and expanded target ids",
      "ticket becomes executable only when the real executor is implemented and every per-run gate passes",
      "ticket must originate from the desktop environment one-click button",
      "ticket expires before execution and cannot be reused for another runId or target set",
      "ticket cannot run download, installer, npm, PATH, or system mutation while canExecute is false",
      "fresh environment check is required before any real install run",
      "each item must verify before the next item can start",
    ],
    message: canAuthorize && blockers.length === 0
      ? "Real install authorization ticket is ready, but execution still depends on the runner gate."
      : "Real install authorization ticket is preview-only and cannot execute.",
  };
}

function realInstallStage(name, label, ready, issues = [], payload = {}) {
  return {
    name,
    label,
    ready: ready === true,
    issues,
    willExecute: false,
    ...payload,
  };
}

function buildRealInstallStagePlan(operation = {}, commandPlan = {}, cachePlan = operation.cachePlan || {}) {
  if (operation.verifyOnly) {
    return [
      realInstallStage("verify", "Post-install verify", Boolean(operation.verify), [], {
        commandPlan,
        verify: operation.verify || {},
      }),
    ];
  }

  if (operation.type === "download") {
    const checksum = operation.download?.checksum || {};
    const checksumValue = normalizeChecksumValue(checksum);
    const commandReady = ["msi", "exe"].includes(commandPlan.kind) && Boolean(commandPlan.command);
    return [
      realInstallStage("download", "Download installer to cache", cachePlan.ready === true, cachePlan.issues || [], {
        url: cachePlan.url || operation.download?.url || "",
        filePath: cachePlan.filePath || "",
        cacheRoot: cachePlan.cacheRoot || "",
        cache: cachePlan,
      }),
      realInstallStage("checksum", "Verify sha256 before install", Boolean(checksumValue), checksumValue ? [] : ["checksum missing"], {
        checksum: {
          type: checksum.type || "sha256",
          value: checksumValue,
        },
        cache: cachePlan,
      }),
      realInstallStage("install", "Run silent installer", commandReady, commandReady ? [] : ["installer command not ready"], {
        commandPlan,
        exitCodePolicy: commandPlan.exitCodePolicy || buildInstallerExitCodePolicy(commandPlan, operation),
      }),
      realInstallStage("verify", "Post-install verify", Boolean(operation.verify), [], {
        verify: operation.verify || {},
      }),
    ];
  }

  if (operation.type === "npm") {
    const npmIssues = [];
    if (!operation.package) npmIssues.push("npm package missing");
    if (!operation.packageVersion) npmIssues.push("npm packageVersion missing");
    if (!operation.registry) npmIssues.push("npm registry missing");
    if (!operation.integrity) npmIssues.push("npm package integrity missing");
    return [
      realInstallStage("npm-install", "Run npm global install", npmIssues.length === 0, npmIssues, {
        commandPlan,
        exitCodePolicy: commandPlan.exitCodePolicy || buildInstallerExitCodePolicy(commandPlan, operation),
        package: operation.package || "",
        packageVersion: operation.packageVersion || "",
        registry: operation.registry || "",
      }),
      realInstallStage("verify", "Post-install verify", Boolean(operation.verify), [], {
        verify: operation.verify || {},
      }),
    ];
  }

  return [
    realInstallStage("blocked", "Unsupported install operation", false, [`unsupported operation type: ${operation.type || "unknown"}`], {
      operationType: operation.type || "",
      commandPlan,
    }),
  ];
}

function realInstallVerifyPlan(operation = {}, fallbackTimeoutMs = 30000) {
  const verify = operation.verify || {};
  const rawCommands = Array.isArray(verify.commands) && verify.commands.length
    ? verify.commands
    : [verify.command].filter(Boolean);
  return {
    type: verify.type || "",
    hint: verify.hint || "",
    timeoutMs: verify.timeoutMs || fallbackTimeoutMs || 30000,
    commands: rawCommands
      .map((raw) => {
        const [command, ...args] = splitCommand(raw);
        return command ? { raw, command, args } : null;
      })
      .filter(Boolean),
  };
}

function realInstallCacheWork(operation = {}) {
  const cachePlan = operation.cachePlan || {};
  const downloadRequest = buildHttpDownloadRequestPlan(cachePlan, {
    timeoutMs: operation.timeoutMs,
  });
  return {
    required: cachePlan.required === true,
    ready: cachePlan.ready === true,
    cacheRoot: cachePlan.cacheRoot || "",
    fileName: cachePlan.fileName || "",
    filePath: cachePlan.filePath || "",
    url: cachePlan.url || operation.download?.url || "",
    protocol: cachePlan.protocol || "",
    safePath: cachePlan.safePath === true,
    timeoutMs: operation.timeoutMs || cachePlan.timeoutMs || 600000,
    checksum: cachePlan.checksum || {
      type: operation.download?.checksum?.type || "sha256",
      value: normalizeChecksumValue(operation.download?.checksum || {}),
    },
    issues: cachePlan.issues || [],
    downloadRequest,
  };
}

function realInstallStageBlockers(stagePlan = []) {
  return stagePlan.flatMap((stage) => {
    if (stage.ready === true) return [];
    const issues = Array.isArray(stage.issues) && stage.issues.length
      ? stage.issues
      : ["stage not ready"];
    return issues.map((issue) => `${stage.name}: ${issue}`);
  });
}

function buildRealInstallWorkItem(step = {}, attempt = {}, attemptIndex = 0, attemptCount = 1) {
  const operation = attempt.operation || {};
  const stagePlan = Array.isArray(attempt.stagePlan) ? attempt.stagePlan : [];
  const sourceIssues = Array.isArray(attempt.issues) ? attempt.issues : [];
  const blockers = [
    ...sourceIssues.map((issue) => `source: ${issue}`),
    ...realInstallStageBlockers(stagePlan),
  ];
  if (!REAL_INSTALL_EXECUTOR_IMPLEMENTED) {
    blockers.push("executor: real-executor-not-implemented");
  }

  return {
    id: `${step.id || "item"}:${attempt.source || "source"}:${attemptIndex + 1}`,
    itemId: step.id || "",
    name: step.name || step.id || "",
    order: step.order || 0,
    attemptIndex,
    hasFallbackSource: attemptIndex === 0 && attemptCount > 1,
    source: attempt.source || "",
    sourceName: attempt.sourceName || "",
    sourcePriority: attemptIndex === 0 ? "primary" : "fallback",
    type: operation.type || attempt.type || "",
    status: blockers.length ? "blocked" : "ready",
    canExecute: false,
    willExecute: false,
    timeoutMs: operation.timeoutMs || attempt.timeoutMs || 900000,
    dependsOn: step.dependsOn || [],
    installScope: step.installScope || "",
    requiresAdmin: step.requiresAdmin ?? "",
    providerRepairRequired: step.providerRepairRequired === true,
    repairProviderFor: step.repairProviderFor || [],
    recovery: step.recovery || {},
    readyForRealInstall: attempt.readyForRealInstall === true && blockers.length === 0,
    missingBeforeRealInstall: step.missingBeforeRealInstall || [],
    blockers,
    cache: realInstallCacheWork(operation),
    command: attempt.commandPlan || {},
    verify: realInstallVerifyPlan(operation, operation.timeoutMs || attempt.timeoutMs || 30000),
    stages: stagePlan.map((stage) => ({
      name: stage.name,
      label: stage.label,
      ready: stage.ready === true,
      willExecute: false,
      issues: stage.issues || [],
      commandPlan: stage.commandPlan || null,
      exitCodePolicy: stage.exitCodePolicy || null,
      decisionPlan: stage.decisionPlan || null,
      verify: stage.verify || null,
      cache: stage.cache || null,
      checksum: stage.checksum || null,
      url: stage.url || "",
      filePath: stage.filePath || "",
      cacheRoot: stage.cacheRoot || "",
      verifyOnly: operation.verifyOnly === true,
      bundledProviderIds: operation.bundledProviderIds || [],
      verifyAfterPreviousMutationRequired: operation.verifyAfterPreviousMutationRequired !== false,
    })),
  };
}

function buildRealInstallWorkOrder(plan = {}) {
  const steps = Array.isArray(plan.steps) ? plan.steps : [];
  const workItems = steps.flatMap((step) => (
    (step.attempts || []).map((attempt, attemptIndex, attempts) => (
      buildRealInstallWorkItem(step, attempt, attemptIndex, attempts.length)
    ))
  ));
  return {
    mode: "real-install-work-order",
    willExecute: false,
    canExecute: false,
    itemCount: workItems.length,
    blockedCount: workItems.filter((item) => item.status === "blocked").length,
    sourceOrder: plan.sourceOrder || [],
    cacheRoot: plan.cacheRoot || "",
    executor: plan.executor || realInstallExecutorState(),
    gate: plan.gate || {},
    requestedTargetIds: plan.requestedTargetIds || [],
    expandedTargetIds: plan.expandedTargetIds || [],
    dependencyTargetIds: plan.dependencyTargetIds || [],
    items: workItems,
    message: "Work order is non-executing until the real executor, manifest safety fields, and user authorization gates are all complete.",
  };
}

function buildRealInstallFallbackPlan(plan = {}) {
  const workOrder = plan.workOrder || buildRealInstallWorkOrder(plan);
  const itemsById = new Map();
  for (const item of workOrder.items || []) {
    if (!itemsById.has(item.itemId)) {
      itemsById.set(item.itemId, []);
    }
    itemsById.get(item.itemId).push(item);
  }

  const items = Array.from(itemsById.entries()).map(([itemId, attempts]) => {
    const orderedAttempts = [...attempts].sort((a, b) => a.attemptIndex - b.attemptIndex);
    const primary = orderedAttempts[0] || null;
    const fallbackAttempts = orderedAttempts.slice(1);
    return {
      itemId,
      name: primary?.name || itemId,
      order: primary?.order || 0,
      mode: "primary-then-fallback",
      willExecute: false,
      canExecute: false,
      primarySource: primary?.source || "",
      fallbackSources: fallbackAttempts.map((item) => item.source).filter(Boolean),
      triggerFallbackOn: [
        "primary-source-not-ready",
        "download-failed",
        "checksum-failed",
        "installer-failed",
        "post-install-verify-failed",
      ],
      attempts: orderedAttempts.map((item, index) => ({
        workItemId: item.id,
        source: item.source,
        sourceName: item.sourceName,
        sourcePriority: item.sourcePriority,
        attemptIndex: item.attemptIndex,
        runAfter: index === 0 ? "start" : "previous-attempt-failed",
        canExecute: false,
        willExecute: false,
        status: item.status,
        blockers: item.blockers || [],
        downloadRequest: item.cache?.downloadRequest || {},
      })),
    };
  });

  return {
    mode: "real-install-fallback-plan",
    willExecute: false,
    canExecute: false,
    sourceOrder: workOrder.sourceOrder || plan.sourceOrder || [],
    itemCount: items.length,
    fallbackItemCount: items.filter((item) => item.fallbackSources.length > 0).length,
    items,
    message: "Fallback plan is non-executing: domestic source is primary and global source is only used after primary failure.",
  };
}

function buildRealInstallRunnerStep(workItem = {}, itemAttemptIndex = 0, globalAttemptIndex = 0) {
  const stages = Array.isArray(workItem.stages) ? workItem.stages : [];
  const hasFallbackSource = workItem.hasFallbackSource === true;
  const stageExecutions = stages.map((stage, stageIndex) => ({
    id: `${workItem.id || "item"}:${stage.name || "stage"}:${stageIndex + 1}`,
    name: stage.name || "",
    label: stage.label || stage.name || "",
    status: stage.ready === true ? "blocked-by-runner-gate" : "blocked-by-stage-readiness",
    ready: stage.ready === true,
    canExecute: false,
    willExecute: false,
    runAfter: stageIndex === 0 ? "source-attempt-start" : stages[stageIndex - 1]?.name || "previous-stage",
    fallbackTriggerOnFailure: ["download", "checksum", "install", "npm-install", "verify"].includes(stage.name || ""),
      issues: stage.issues || [],
      command: ["install", "npm-install"].includes(stage.name || "") ? workItem.command || {} : {},
      exitCodePolicy: ["install", "npm-install"].includes(stage.name || "")
        ? (stage.exitCodePolicy || workItem.command?.exitCodePolicy || buildInstallerExitCodePolicy(workItem.command || {}, { type: workItem.type || "" }))
        : null,
      decisionPlan: ["install", "npm-install"].includes(stage.name || "")
        ? buildRealInstallStageDecisionPlan(
            stage.exitCodePolicy || workItem.command?.exitCodePolicy || workItem.command || {},
            {
              stageName: stage.name || "",
              source: workItem.source || "",
              sourcePriority: workItem.sourcePriority || (itemAttemptIndex === 0 ? "primary" : "fallback"),
              hasFallbackSource,
              operation: { type: workItem.type || "" },
            },
          )
        : null,
      verify: stage.name === "verify" ? workItem.verify || {} : {},
      cache: ["download", "checksum"].includes(stage.name || "") ? workItem.cache || {} : {},
      verifyOnly: stage.verifyOnly === true,
      bundledProviderIds: stage.bundledProviderIds || [],
      verifyAfterPreviousMutationRequired: stage.verifyAfterPreviousMutationRequired !== false,
  }));

  const blockers = [
    ...(workItem.blockers || []),
    ...stageExecutions.flatMap((stage) => (
      stage.ready ? [] : stage.issues.map((issue) => `${stage.name}: ${issue}`)
    )),
  ];

  return {
    id: workItem.id || "",
    itemId: workItem.itemId || "",
    name: workItem.name || workItem.itemId || "",
    order: workItem.order || 0,
    attemptIndex: workItem.attemptIndex ?? itemAttemptIndex,
    globalAttemptIndex,
    source: workItem.source || "",
    sourceName: workItem.sourceName || "",
    sourcePriority: workItem.sourcePriority || (itemAttemptIndex === 0 ? "primary" : "fallback"),
    installScope: workItem.installScope || "",
    requiresAdmin: workItem.requiresAdmin ?? "",
    providerRepairRequired: workItem.providerRepairRequired === true,
    repairProviderFor: workItem.repairProviderFor || [],
    runAfter: itemAttemptIndex === 0 ? "start" : "previous-source-attempt-failed",
    triggerFallbackOn: [
      "download-failed",
      "checksum-failed",
      "installer-failed",
      "npm-install-failed",
      "post-install-verify-failed",
    ],
    status: "blocked",
    canExecute: false,
    willExecute: false,
    blockers,
    stages: stageExecutions,
    command: workItem.command || {},
    verify: workItem.verify || {},
    cache: workItem.cache || {},
  };
}

function buildRealInstallRunnerPlan(plan = {}) {
  const workOrder = plan.workOrder || buildRealInstallWorkOrder(plan);
  const orderedItems = [...(workOrder.items || [])].sort((a, b) => (
    (a.order || 0) - (b.order || 0) ||
    (a.attemptIndex || 0) - (b.attemptIndex || 0) ||
    String(a.itemId || "").localeCompare(String(b.itemId || ""))
  ));
  const itemGroups = new Map();
  for (const item of orderedItems) {
    if (!itemGroups.has(item.itemId)) itemGroups.set(item.itemId, []);
    itemGroups.get(item.itemId).push(item);
  }

  const items = Array.from(itemGroups.entries()).map(([itemId, attempts], itemGroupIndex) => {
    const orderedAttempts = [...attempts].sort((a, b) => (a.attemptIndex || 0) - (b.attemptIndex || 0));
    return {
      itemId,
      name: orderedAttempts[0]?.name || itemId,
      order: orderedAttempts[0]?.order || itemGroupIndex + 1,
      status: "blocked",
      canExecute: false,
      willExecute: false,
      runAfter: itemGroupIndex === 0 ? "runner-start" : "previous-item-verified",
      attempts: orderedAttempts.map((workItem, attemptIndex) => (
        buildRealInstallRunnerStep(workItem, attemptIndex, itemGroupIndex)
      )),
    };
  });

  const attemptCount = items.reduce((total, item) => total + item.attempts.length, 0);
  const stageCount = items.reduce((total, item) => (
    total + item.attempts.reduce((innerTotal, attempt) => innerTotal + attempt.stages.length, 0)
  ), 0);

  return {
    mode: "real-install-runner-plan",
    status: "blocked",
    canExecute: false,
    willExecute: false,
    sourceOrder: workOrder.sourceOrder || plan.sourceOrder || [],
    gate: plan.gate || {},
    executor: plan.executor || realInstallExecutorState(),
    workOrderItemCount: workOrder.itemCount || orderedItems.length,
    itemCount: items.length,
    attemptCount,
    stageCount,
    items,
    message: "Runner plan is a non-executing state machine: it preserves domestic-first order, global fallback, per-stage checksum/install/verify order, and the real executor gate.",
  };
}

function buildRealInstallTransactionPlan(plan = {}) {
  const workOrder = plan.workOrder || buildRealInstallWorkOrder(plan);
  const runnerPlan = plan.runnerPlan || buildRealInstallRunnerPlan({ ...plan, workOrder });
  const runId = plan.runId || "preview-run";
  const transactionRoot = join(String(plan.cacheRoot || workOrder.cacheRoot || "env/cache"), "transactions", runId);
  const items = (runnerPlan.items || []).map((item) => {
    const attempts = (item.attempts || []).map((attempt) => ({
      id: attempt.id || "",
      source: attempt.source || "",
      sourcePriority: attempt.sourcePriority || "",
      runAfter: attempt.runAfter || "",
      willExecute: false,
      canExecute: false,
      stages: (attempt.stages || []).map((stage) => ({
        name: stage.name || "",
        ready: stage.ready === true,
        willExecute: false,
        canExecute: false,
        snapshotBefore: stage.name === "install" || stage.name === "npm-install" || stage.name === "verify",
        logRequired: ["download", "checksum", "install", "npm-install", "verify"].includes(stage.name || ""),
        rollbackTriggerOnFailure: ["install", "npm-install", "verify"].includes(stage.name || ""),
        verifyAfterStage: stage.name === "install" || stage.name === "npm-install",
        cache: stage.cache || {},
        command: stage.command || {},
        exitCodePolicy: stage.exitCodePolicy || null,
        decisionPlan: stage.decisionPlan || null,
        verify: stage.verify || {},
        verifyOnly: stage.verifyOnly === true,
        bundledProviderIds: stage.bundledProviderIds || [],
        verifyAfterPreviousMutationRequired: stage.verifyAfterPreviousMutationRequired !== false,
        blockers: stage.ready === true
          ? ["transaction: real executor gate closed"]
          : (stage.issues || []).map((issue) => `transaction: ${stage.name}: ${issue}`),
      })),
    }));
    return {
      itemId: item.itemId || "",
      name: item.name || item.itemId || "",
      order: item.order || 0,
      providerRepairRequired: item.providerRepairRequired === true,
      repairProviderFor: item.repairProviderFor || [],
      willExecute: false,
      canExecute: false,
      runAfter: item.runAfter || "",
      transactionDir: join(transactionRoot, `${String(item.order || 0).padStart(3, "0")}-${safeFileNameForDownload(item.itemId || item.name || "item")}`),
      snapshot: {
        required: true,
        beforeInstall: true,
        afterInstall: true,
        captures: ["env-check-result", "PATH", "tool-version", "job-state"],
        willWrite: false,
      },
      logs: {
        required: true,
        stdout: "install.stdout.log",
        stderr: "install.stderr.log",
        events: "events.jsonl",
        willWrite: false,
      },
      rollback: {
        required: true,
        mode: "resume-and-retry-first",
        uninstallCommandPlanned: false,
        pathRepairPlanned: true,
        preserveDownloadedFile: true,
        triggerOn: [
          "download-failed",
          "checksum-failed",
          "installer-failed",
          "npm-install-failed",
          "post-install-verify-failed",
        ],
        willExecute: false,
      },
      verify: {
        required: true,
        plan: item.verify || {},
        mustPassBeforeNextItem: true,
        willExecute: false,
      },
      attempts,
    };
  });

  return {
    mode: "real-install-transaction-plan",
    status: "blocked",
    canExecute: false,
    willExecute: false,
    transactionRoot,
    runId,
    itemCount: items.length,
    stageCount: items.reduce((total, item) => (
      total + item.attempts.reduce((attemptTotal, attempt) => attemptTotal + attempt.stages.length, 0)
    ), 0),
    gate: plan.gate || {},
    executor: plan.executor || realInstallExecutorState(),
    safetyInvariants: [
      "no installer starts before checksum passes",
      "no next item starts before post-install verify passes",
      "global source runs only after domestic source failure",
      "installer exit code decision must happen before fallback, retry, or verify",
      "logs and snapshots are planned before mutation",
      "PATH repair is planned but not executed until the real executor is implemented and authorized",
    ],
    items,
    message: "Transaction plan is non-executing: it defines future snapshots, logs, rollback triggers, verification gates, and PATH safeguards before any real system mutation is allowed.",
  };
}

function buildRealInstallRunnerAudit(plan = {}) {
  const runnerPlan = plan.runnerPlan || buildRealInstallRunnerPlan(plan);
  const gateBlockers = plan.gate?.blockers || runnerPlan.gate?.blockers || [];
  const stageRows = [];
  for (const item of runnerPlan.items || []) {
    for (const attempt of item.attempts || []) {
      for (const stage of attempt.stages || []) {
        stageRows.push({
          itemId: item.itemId,
          name: item.name,
          source: attempt.source,
          sourcePriority: attempt.sourcePriority,
          stage: stage.name,
          ready: stage.ready === true,
          status: stage.status || "blocked",
          canExecute: stage.canExecute === true,
          willExecute: stage.willExecute === true,
          issues: stage.issues || [],
        });
      }
    }
  }

  const missingFields = (plan.steps || []).flatMap((step) => (
    (step.missingBeforeRealInstall || []).map((field) => ({
      itemId: step.id,
      name: step.name || step.id,
      field,
    }))
  ));
  const fallbackItems = (runnerPlan.items || []).filter((item) => (
    (item.attempts || []).some((attempt) => attempt.sourcePriority === "fallback")
  ));
  const blockedStages = stageRows.filter((stage) => stage.willExecute !== true);
  const readyButGatedStages = stageRows.filter((stage) => stage.ready === true && stage.willExecute !== true);
  const notReadyStages = stageRows.filter((stage) => stage.ready !== true);

  return {
    mode: "real-install-runner-audit",
    status: "blocked",
    canExecute: false,
    willExecute: false,
    generatedAt: new Date().toISOString(),
    summary: {
      itemCount: runnerPlan.itemCount || 0,
      attemptCount: runnerPlan.attemptCount || 0,
      stageCount: runnerPlan.stageCount || stageRows.length,
      blockedStageCount: blockedStages.length,
      readyButGatedStageCount: readyButGatedStages.length,
      notReadyStageCount: notReadyStages.length,
      gateBlockerCount: gateBlockers.length,
      missingFieldCount: missingFields.length,
      fallbackItemCount: fallbackItems.length,
    },
    gates: {
      realInstallEnabled: plan.realInstallEnabled === true,
      readyForRealInstall: plan.readyForRealInstall === true,
      executorImplemented: plan.executor?.implemented === true,
      executorEnabled: plan.executor?.enabled === true,
      userAuthorized: plan.executor?.userAuthorized === true,
      blockers: gateBlockers,
    },
    sourcePolicy: {
      sourceOrder: runnerPlan.sourceOrder || [],
      domesticFirst: (runnerPlan.sourceOrder || [])[0] === "domestic",
      fallbackAfterFailureOnly: (runnerPlan.items || []).every((item) => (
        (item.attempts || []).every((attempt, index) => (
          index === 0 || attempt.runAfter === "previous-source-attempt-failed"
        ))
      )),
      fallbackItems: fallbackItems.map((item) => ({
        itemId: item.itemId,
        name: item.name,
        fallbackSources: (item.attempts || [])
          .filter((attempt) => attempt.sourcePriority === "fallback")
          .map((attempt) => attempt.source),
      })),
    },
    missingFields,
    stageRows,
    nextRequiredWork: missingFields.length
      ? [
          "Keep gated real install enabled, but block execution until explicit desktop one-click authorization and manifest safety data are complete.",
          "Fill direct URLs, checksums, fixed versions, silent installer args, npm integrity, and post-install verification for every required item.",
          "Finish the guarded desktop one-click runner evidence, then verify it in a clean Windows VM before release.",
        ]
      : [
          "Keep gated real install enabled and block every non-desktop-one-click request before execution.",
          "Require user authorization, desktop one-click origin, runId, fresh environment check, logs, rollback evidence, and per-item verification before dispatch.",
          "Run the first real one-click install smoke only inside a clean Windows VM or disposable machine.",
        ],
    message: "Runner audit is non-executing: it explains why every future install stage is blocked before any system mutation can occur.",
  };
}

function executorAuditCheck(key, required, satisfied, detail = "", payload = {}) {
  return {
    key,
    required: required === true,
    satisfied: satisfied === true,
    detail,
    ...payload,
  };
}

function stageMutationKind(stageName = "") {
  if (stageName === "download") return "cache-write";
  if (stageName === "install") return "installer-system-mutation";
  if (stageName === "npm-install") return "npm-global-mutation";
  if (stageName === "checksum") return "cache-read";
  if (stageName === "verify") return "post-install-read";
  return "none";
}

function requiresAdminForAttempt(attempt = {}) {
  return attempt.requiresAdmin === true ||
    attempt.requiresAdmin === "true" ||
    attempt.requiresAdmin === "installer-dependent" ||
    attempt.installScope === "machine" ||
    attempt.installScope === "machine-or-bootstrapper";
}

function hasPinnedNpmPackageVersion(packageSpec = "") {
  const value = String(packageSpec || "");
  if (!value) return false;
  if (value.startsWith("@")) {
    return value.lastIndexOf("@") > 0;
  }
  return value.includes("@");
}

function buildExecutorStageChecks(plan = {}, item = {}, attempt = {}, stage = {}, transactionStage = {}, transactionItem = {}) {
  const stageName = stage.name || "";
  const command = stage.command || attempt.command || {};
  const cache = stage.cache || attempt.cache || {};
  const downloadRequest = cache.downloadRequest || {};
  const verify = stage.verify || attempt.verify || {};
  const checks = [
    executorAuditCheck("real-install-enabled", true, plan.realInstallEnabled === true, "manifest realInstallEnabled must be true"),
    executorAuditCheck("manifest-ready", true, plan.readyForRealInstall === true, "manifest safety data must be complete"),
    executorAuditCheck("executor-implemented", true, plan.executor?.implemented === true, "real executor code must exist"),
    executorAuditCheck("executor-enabled", true, plan.executor?.enabled === true, "executor must be explicitly enabled"),
    executorAuditCheck("user-authorized", true, plan.executor?.userAuthorized === true, "user must authorize this real install run"),
    executorAuditCheck(
      "authorization-ticket-executable",
      true,
      plan.authorizationTicket?.authorized === true && plan.authorizationTicket?.canExecute === true,
      "per-run ticket must be authorized and executable",
    ),
    executorAuditCheck("fresh-env-check", true, false, "a fresh environment check must run immediately before mutation"),
    executorAuditCheck("source-policy", true, attempt.sourcePriority !== "fallback" || attempt.runAfter === "previous-source-attempt-failed", "fallback source may run only after primary source failure"),
  ];

  if (stageName === "download") {
    checks.push(
      executorAuditCheck("direct-url-pinned", true, Boolean(downloadRequest.url || cache.url), "download URL must be pinned"),
      executorAuditCheck("cache-path-planned", true, Boolean(cache.filePath), "installer cache file path must be planned"),
      executorAuditCheck("download-disabled-until-gate", true, downloadRequest.willDownload === false, "current build must not download before the real gate opens"),
    );
  }

  if (stageName === "checksum") {
    checks.push(
      executorAuditCheck("sha256-pinned", true, Boolean(cache.checksum?.value), "sha256 must be pinned before install"),
      executorAuditCheck("downloaded-file-required", true, false, "checksum can only run after a downloaded cache file exists"),
    );
  }

  if (stageName === "install") {
    checks.push(
      executorAuditCheck("checksum-passed-before-install", true, false, "installer cannot start until sha256 verification passes"),
      executorAuditCheck("silent-install-args", true, Array.isArray(command.args) && command.args.length > 0, "silent install arguments must be planned"),
      executorAuditCheck("exit-code-policy", true, Boolean(stage.exitCodePolicy?.knownCodes || command.exitCodePolicy?.knownCodes), "installer exit codes must be classified"),
      executorAuditCheck("stage-decision-plan", true, stage.decisionPlan?.mode === "real-install-stage-decision-plan", "installer result must map to verify, fallback, retry, or stop"),
      executorAuditCheck("transaction-snapshot-before-mutation", true, transactionStage.snapshotBefore === true, "snapshot is required before mutating install stage"),
      executorAuditCheck("log-capture-ready", true, transactionStage.logRequired === true, "stdout/stderr/events logs must be captured"),
      executorAuditCheck("admin-policy-known", true, Object.hasOwn(attempt, "requiresAdmin"), "UAC/admin requirement must be known before install"),
    );
  }

  if (stageName === "npm-install") {
    checks.push(
      executorAuditCheck("package-version-pinned", true, hasPinnedNpmPackageVersion(command.packageSpec), "npm package version must be pinned"),
      executorAuditCheck("package-integrity-pinned", true, Boolean(command.integrity), "npm integrity must be pinned"),
      executorAuditCheck("registry-pinned", true, command.args?.some((arg) => String(arg).startsWith("--registry=")), "npm registry must be selected by the app"),
      executorAuditCheck("exit-code-policy", true, Boolean(stage.exitCodePolicy?.knownCodes || command.exitCodePolicy?.knownCodes), "npm exit codes must be classified"),
      executorAuditCheck("stage-decision-plan", true, stage.decisionPlan?.mode === "real-install-stage-decision-plan", "npm result must map to verify, fallback, retry, or stop"),
      executorAuditCheck("transaction-snapshot-before-mutation", true, transactionStage.snapshotBefore === true, "snapshot is required before npm global install"),
      executorAuditCheck("log-capture-ready", true, transactionStage.logRequired === true, "npm stdout/stderr/events logs must be captured"),
    );
  }

  if (stageName === "verify") {
    checks.push(
      executorAuditCheck("verify-plan-present", true, Boolean(verify.type || verify.hint || (verify.commands || []).length), "post-install verification must be defined"),
      executorAuditCheck("must-pass-before-next-item", true, transactionItem.verify?.mustPassBeforeNextItem === true, "verification result must gate the next item"),
      executorAuditCheck("verify-disabled-until-gate", true, stage.willExecute === false, "current build must not run real post-install verification from the real executor"),
    );
  }

  return checks;
}

function buildRealInstallExecutorStageAudit(plan = {}) {
  const runnerPlan = plan.runnerPlan || buildRealInstallRunnerPlan(plan);
  const transactionPlan = plan.transactionPlan || buildRealInstallTransactionPlan({ ...plan, runnerPlan });
  const transactionByItem = new Map((transactionPlan.items || []).map((item) => [item.itemId, item]));
  const gateBlockers = plan.gate?.blockers || runnerPlan.gate?.blockers || [];
  const stageRows = [];

  for (const item of runnerPlan.items || []) {
    const transactionItem = transactionByItem.get(item.itemId) || {};
    for (const attempt of item.attempts || []) {
      const transactionAttempt = (transactionItem.attempts || []).find((entry) => entry.id === attempt.id) || {};
      for (const stage of attempt.stages || []) {
        const transactionStage = (transactionAttempt.stages || []).find((entry) => entry.name === stage.name) || {};
        const checks = buildExecutorStageChecks(plan, item, attempt, stage, transactionStage, transactionItem);
        const failedChecks = checks.filter((check) => check.required && check.satisfied !== true);
        const mutationKind = stageMutationKind(stage.name || "");
        stageRows.push({
          itemId: item.itemId || "",
          name: item.name || item.itemId || "",
          order: item.order || 0,
          source: attempt.source || "",
          sourcePriority: attempt.sourcePriority || "",
          runAfter: attempt.runAfter || "",
          stage: stage.name || "",
          label: stage.label || stage.name || "",
          ready: stage.ready === true,
          status: "blocked-before-execution",
          canExecute: false,
          willExecute: false,
          mutationKind,
          wouldMutateSystem: ["installer-system-mutation", "npm-global-mutation"].includes(mutationKind),
          installScope: attempt.installScope || "",
          requiresAdmin: attempt.requiresAdmin ?? "",
          needsAdminOrUac: requiresAdminForAttempt(attempt) && ["install"].includes(stage.name || ""),
          command: ["install", "npm-install"].includes(stage.name || "") ? stage.command || attempt.command || {} : {},
          cache: ["download", "checksum"].includes(stage.name || "") ? stage.cache || attempt.cache || {} : {},
          verify: stage.name === "verify" ? stage.verify || attempt.verify || {} : {},
          exitCodePolicy: stage.exitCodePolicy || null,
          decisionPlan: stage.decisionPlan || null,
          preExecutionChecks: checks,
          failedCheckCount: failedChecks.length,
          blockers: [
            ...gateBlockers.map((blocker) => `gate: ${blocker.type || "blocked"}`),
            ...failedChecks.map((check) => `check: ${check.key}`),
            ...(stage.issues || []).map((issue) => `stage: ${issue}`),
          ],
        });
      }
    }
  }

  const requiredCheckCount = stageRows.reduce((total, row) => (
    total + row.preExecutionChecks.filter((check) => check.required).length
  ), 0);
  const failedCheckCount = stageRows.reduce((total, row) => total + row.failedCheckCount, 0);

  return {
    mode: "real-install-executor-stage-audit",
    status: "blocked",
    canExecute: false,
    willExecute: false,
    generatedAt: new Date().toISOString(),
    sourceOrder: runnerPlan.sourceOrder || plan.sourceOrder || [],
    gate: plan.gate || runnerPlan.gate || {},
    executor: plan.executor || runnerPlan.executor || realInstallExecutorState(),
    authorizationTicket: plan.authorizationTicket || null,
    summary: {
      itemCount: runnerPlan.itemCount || 0,
      attemptCount: runnerPlan.attemptCount || 0,
      stageCount: runnerPlan.stageCount || stageRows.length,
      blockedStageCount: stageRows.length,
      requiredCheckCount,
      failedCheckCount,
      mutationStageCount: stageRows.filter((row) => row.wouldMutateSystem).length,
      adminOrUacStageCount: stageRows.filter((row) => row.needsAdminOrUac).length,
      downloadStageCount: stageRows.filter((row) => row.stage === "download").length,
      verifyStageCount: stageRows.filter((row) => row.stage === "verify").length,
    },
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    invariants: [
      "fresh environment check must happen before any mutating stage",
      "authorization ticket must be bound to manifest version and expanded target ids",
      "domestic source must be attempted before global fallback",
      "checksum must pass before MSI/EXE install",
      "npm package version and integrity must be pinned before npm global install",
      "installer/npm exit code must be classified before fallback, retry, resume, or verify",
      "post-install verification must pass before the next item can start",
      "logs, snapshots, and resume hints must be planned before mutation",
      "PATH repair remains blocked until the real executor is implemented and authorized",
    ],
    stageRows,
    message: "Executor stage audit is non-executing: it lists the gates and checks every future real install stage must pass before it can touch the computer.",
  };
}

function buildRealExecutorTranscriptStage(base = {}) {
  return {
    id: base.id || "",
    itemId: base.itemId || "",
    name: base.name || base.itemId || "",
    order: base.order || 0,
    source: base.source || "",
    sourcePriority: base.sourcePriority || "",
    stage: base.stage || "",
    label: base.label || base.stage || "",
    runAfter: base.runAfter || "",
    status: "blocked",
    canExecute: false,
    willExecute: false,
    requires: base.requires || [],
    produces: base.produces || [],
    rollbackOnFailure: base.rollbackOnFailure === true,
    fallbackTriggerOnFailure: base.fallbackTriggerOnFailure === true,
    installScope: base.installScope || "",
    requiresAdmin: base.requiresAdmin ?? "",
    dependsOn: base.dependsOn || [],
    providerRepairRequired: base.providerRepairRequired === true,
    repairProviderFor: base.repairProviderFor || [],
    verifyOnly: base.verifyOnly === true,
    bundledProviderIds: base.bundledProviderIds || [],
    verifyAfterPreviousMutationRequired: base.verifyAfterPreviousMutationRequired !== false,
    command: base.command || {},
    cache: base.cache || {},
    verify: base.verify || {},
    decisionPlan: base.decisionPlan || null,
    exitCodePolicy: base.exitCodePolicy || null,
    blockers: base.blockers || [],
  };
}

function buildRealInstallExecutorTranscript(plan = {}) {
  const runnerPlan = plan.runnerPlan || buildRealInstallRunnerPlan(plan);
  const lockPlan = plan.lockPlan || buildRealInstallRunLockPlan(plan);
  const transcript = [];
  let sequence = 0;

  transcript.push(buildRealExecutorTranscriptStage({
    id: `${lockPlan.runId || plan.runId || "preview-run"}:lock`,
    stage: "lock",
    label: "Acquire single real install run lock",
    runAfter: "runner-start",
    requires: ["no active install job", "real install gate allowed", "authorization ticket executable"],
    produces: ["run.lock", "exclusive install session"],
    blockers: [
      ...(lockPlan.blockers || []).map((blocker) => `lock: ${blocker}`),
      ...(REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["executor: real-executor-not-implemented"]),
    ],
  }));
  transcript.push(buildRealExecutorTranscriptStage({
    id: `${lockPlan.runId || plan.runId || "preview-run"}:fresh-check`,
    stage: "fresh-check",
    label: "Run fresh environment check before mutation",
    runAfter: "lock",
    requires: ["run lock acquired"],
    produces: ["fresh env check snapshot", "skip already-installed items"],
    blockers: REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["executor: real-executor-not-implemented"],
  }));

  for (const item of runnerPlan.items || []) {
    for (const attempt of item.attempts || []) {
      for (const stage of attempt.stages || []) {
        const stageName = stage.name || "";
        sequence += 1;
        transcript.push(buildRealExecutorTranscriptStage({
          id: `${String(sequence).padStart(4, "0")}:${attempt.id || item.itemId}:${stageName}`,
          itemId: item.itemId || "",
          name: item.name || item.itemId || "",
          order: item.order || 0,
          source: attempt.source || "",
          sourcePriority: attempt.sourcePriority || "",
          stage: stageName,
          label: stage.label || stageName,
          runAfter: sequence === 1 ? "fresh-check" : (stage.runAfter || "previous-stage"),
          installScope: attempt.installScope || item.installScope || "",
          requiresAdmin: attempt.requiresAdmin ?? item.requiresAdmin ?? "",
          dependsOn: item.dependsOn || [],
          providerRepairRequired: item.providerRepairRequired === true,
          repairProviderFor: item.repairProviderFor || [],
          verifyOnly: stage.verifyOnly === true,
          bundledProviderIds: stage.bundledProviderIds || [],
          verifyAfterPreviousMutationRequired: stage.verifyAfterPreviousMutationRequired !== false,
          requires: [
            "run lock acquired",
            "fresh env check completed",
            ...(stageName === "download" ? ["source selected", "download URL pinned"] : []),
            ...(stageName === "checksum" ? ["download completed", "sha256 pinned"] : []),
            ...(stageName === "install" ? ["checksum passed", "silent args pinned"] : []),
            ...(stageName === "npm-install" ? ["npm available", "package version pinned", "package integrity pinned"] : []),
            ...(stageName === "verify" ? ["install or bundled dependency stage completed"] : []),
          ],
          produces: [
            ...(stageName === "download" ? ["cached installer file"] : []),
            ...(stageName === "checksum" ? ["verified installer checksum"] : []),
            ...(stageName === "install" ? ["installer exit code", "install stdout/stderr logs"] : []),
            ...(stageName === "npm-install" ? ["npm exit code", "npm stdout/stderr logs"] : []),
            ...(stageName === "verify" ? ["post-install verify result"] : []),
          ],
          rollbackOnFailure: ["install", "npm-install", "verify"].includes(stageName),
          fallbackTriggerOnFailure: stage.fallbackTriggerOnFailure === true,
          command: stage.command || {},
          cache: stage.cache || {},
          verify: stage.verify || {},
          decisionPlan: stage.decisionPlan || null,
          exitCodePolicy: stage.exitCodePolicy || null,
          blockers: [
            ...(stage.issues || []).map((issue) => `stage: ${issue}`),
            ...(attempt.blockers || []).map((blocker) => `attempt: ${blocker}`),
            ...(REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["executor: real-executor-not-implemented"]),
          ],
        }));
      }
    }
  }

  transcript.push(buildRealExecutorTranscriptStage({
    id: `${lockPlan.runId || plan.runId || "preview-run"}:completion-check`,
    stage: "completion-check",
    label: "Run completion environment check",
    runAfter: "all-items-verified-or-blocked",
    requires: ["all selected items verified or stopped with structured failure"],
    produces: ["completion check snapshot", "login gate decision"],
    blockers: REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["executor: real-executor-not-implemented"],
  }));
  transcript.push(buildRealExecutorTranscriptStage({
    id: `${lockPlan.runId || plan.runId || "preview-run"}:release-lock`,
    stage: "release-lock",
    label: "Release real install run lock",
    runAfter: "completion-check-or-failure",
    requires: ["transaction snapshot written"],
    produces: ["lock released"],
    blockers: REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["executor: real-executor-not-implemented"],
  }));

  return {
    mode: "real-install-executor-transcript",
    status: REAL_INSTALL_EXECUTOR_IMPLEMENTED ? "ready-after-gate" : "blocked",
    canExecute: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    willExecute: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    runId: lockPlan.runId || plan.runId || "preview-run",
    sourceOrder: runnerPlan.sourceOrder || plan.sourceOrder || [],
    stageCount: transcript.length,
    itemStageCount: transcript.filter((stage) => stage.itemId).length,
    lockStageCount: transcript.filter((stage) => stage.stage === "lock" || stage.stage === "release-lock").length,
    transcript,
    invariants: [
      "lock stage is first",
      "fresh-check runs before download/checksum/install/npm/verify",
      "download runs before checksum",
      "checksum runs before install",
      "install or npm-install runs before verify",
      "completion-check runs after selected items stop or verify",
      "release-lock runs last",
    ],
    runtimeGuarantees: {
      willDownload: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRunInstaller: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRunNpmInstall: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRepairPath: false,
      willWriteInstallLogs: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willMutateSystem: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    },
    message: REAL_INSTALL_EXECUTOR_IMPLEMENTED
      ? "Executor transcript is ready to execute after the real execution gate allows dispatch."
      : "Executor transcript is non-executing: it linearizes the future real install runner stages for implementation and verification.",
  };
}

function realInstallExecutorHandlerDefinitions() {
  return {
    lock: {
      stage: "lock",
      handlerName: "acquireRealInstallRunLockHandler",
      contract: "real-run-lock-acquire",
      implementationTarget: "acquire run.lock before any cache, installer, npm, PATH, log, or snapshot mutation",
      inputs: ["runId", "transactionRoot", "authorizationTicket", "activeJobs"],
      outputs: ["run.lock", "lockOwner", "exclusive install session"],
      mutates: ["transaction lock file"],
    },
    "fresh-check": {
      stage: "fresh-check",
      handlerName: "runFreshEnvironmentCheckHandler",
      contract: "fresh-env-check-before-mutation",
      implementationTarget: "rerun environment detection after the lock and skip items that became ready",
      inputs: ["manifest", "current PATH", "tool commands", "registry probes"],
      outputs: ["fresh env check snapshot", "selected missing or repair items"],
      mutates: [],
    },
    download: {
      stage: "download",
      handlerName: "downloadInstallerToCacheHandler",
      contract: "download-cache-write",
      implementationTarget: "download the selected source into the app cache with redirects, timeout, and source fallback metadata",
      inputs: ["source URL", "cachePlan", "timeoutMs", "sourcePriority"],
      outputs: ["cached installer file", "download log", "retry or fallback signal"],
      mutates: ["installer cache file"],
    },
    checksum: {
      stage: "checksum",
      handlerName: "verifyCachedInstallerChecksumHandler",
      contract: "sha256-before-install",
      implementationTarget: "calculate sha256 and fail before install when the cached file does not match the manifest",
      inputs: ["cached installer file", "sha256"],
      outputs: ["checksum result", "verified cache artifact"],
      mutates: [],
    },
    install: {
      stage: "install",
      handlerName: "runSilentInstallerHandler",
      contract: "msi-exe-silent-installer",
      implementationTarget: "run pinned MSI/EXE silent installer args, capture logs, and classify exit codes",
      inputs: ["commandPlan", "exitCodePolicy", "transaction snapshot", "admin policy"],
      outputs: ["installer exit code", "stdout log", "stderr log", "decision result"],
      mutates: ["system installation", "PATH candidate"],
    },
    "npm-install": {
      stage: "npm-install",
      handlerName: "runNpmGlobalInstallHandler",
      contract: "npm-global-install",
      implementationTarget: "run npm install -g with pinned package, registry, integrity, logs, and exit-code decisions",
      inputs: ["packageSpec", "registry", "integrity", "exitCodePolicy", "transaction snapshot"],
      outputs: ["npm exit code", "stdout log", "stderr log", "decision result"],
      mutates: ["global npm package", "npm prefix bin"],
    },
    verify: {
      stage: "verify",
      handlerName: "runPostInstallVerifyHandler",
      contract: "post-install-verify-gate",
      implementationTarget: "verify the installed tool before the next item can start",
      inputs: ["verify plan", "current PATH", "tool command"],
      outputs: ["post-install verify result", "next item gate decision"],
      mutates: [],
    },
    "completion-check": {
      stage: "completion-check",
      handlerName: "runCompletionEnvironmentCheckHandler",
      contract: "completion-env-check-login-gate",
      implementationTarget: "rerun the full environment check and unlock login only when every required item passes",
      inputs: ["manifest", "final tool checks", "job state"],
      outputs: ["completion check snapshot", "login gate decision"],
      mutates: ["job completion snapshot"],
    },
    "release-lock": {
      stage: "release-lock",
      handlerName: "releaseRealInstallRunLockHandler",
      contract: "real-run-lock-release",
      implementationTarget: "release run.lock after completion or structured failure",
      inputs: ["runId", "lockOwner", "transaction snapshot"],
      outputs: ["released run.lock", "final lock state"],
      mutates: ["transaction lock file"],
    },
  };
}

function normalizeRealInstallHandler(stage, definition = {}) {
  const mutates = Array.isArray(definition.mutates) ? definition.mutates : [];
  const implemented = REAL_INSTALL_EXECUTOR_IMPLEMENTED && Boolean(definition.handlerName);
  return {
    stage,
    handlerName: definition.handlerName || "unsupportedRealInstallStageHandler",
    contract: definition.contract || "unsupported-real-install-stage",
    implementationTarget: definition.implementationTarget || "No real executor handler is defined for this transcript stage.",
    implemented,
    canExecute: implemented,
    willExecute: implemented,
    canDispatch: implemented,
    inputs: definition.inputs || [],
    outputs: definition.outputs || [],
    mutates,
    wouldWriteCache: mutates.some((item) => String(item).includes("cache")),
    wouldMutateSystem: mutates.some((item) => String(item).includes("system") || String(item).includes("global npm")),
    blockers: implemented ? [] : ["executor: real-executor-not-implemented"],
    runtimeGuarantees: {
      willDownload: implemented && stage === "download",
      willRunInstaller: implemented && stage === "install",
      willRunNpmInstall: implemented && stage === "npm-install",
      willRepairPath: false,
      willWriteInstallLogs: implemented && ["install", "npm-install", "verify"].includes(stage),
      willMutateSystem: implemented && mutates.some((item) => String(item).includes("system") || String(item).includes("global npm")),
    },
  };
}

function buildRealInstallExecutorHandlerMap(plan = {}) {
  const definitions = realInstallExecutorHandlerDefinitions();
  const stageOrder = [
    "lock",
    "fresh-check",
    "download",
    "checksum",
    "install",
    "npm-install",
    "verify",
    "completion-check",
    "release-lock",
  ];
  const handlers = Object.fromEntries(stageOrder.map((stage) => [
    stage,
    normalizeRealInstallHandler(stage, definitions[stage]),
  ]));
  const requestedStageTypes = [...new Set((plan.executorTranscript?.transcript || [])
    .map((stage) => stage.stage)
    .filter(Boolean))];
  const missingHandlerStages = requestedStageTypes.filter((stage) => !handlers[stage]);

  return {
    mode: "real-install-executor-handler-map",
    status: REAL_INSTALL_EXECUTOR_IMPLEMENTED ? "implemented" : "blocked",
    implemented: true,
    canExecute: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    willExecute: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    canDispatch: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    stageOrder,
    handlerCount: Object.keys(handlers).length,
    requestedStageTypes,
    missingHandlerStages,
    handlers,
    invariants: [
      "every executor transcript stage must map to exactly one handler contract",
      "handler contracts require desktop one-click gates before real dispatch",
      "download, installer, npm, PATH, logs, snapshots, and lock writes remain disabled while handler willExecute is false",
      "login cannot unlock from the real executor until completion-check handler reports every required item passed",
    ],
    runtimeGuarantees: {
      willDownload: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRunInstaller: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRunNpmInstall: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRepairPath: false,
      willWriteInstallLogs: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willMutateSystem: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    },
    message: REAL_INSTALL_EXECUTOR_IMPLEMENTED
      ? "Handler map is implemented: every transcript stage can be dispatched when the real execution gate allows it."
      : "Handler map is non-executing: it names the future real executor handler for every transcript stage without dispatching any of them.",
  };
}

function buildRealInstallExecutorDispatchPlan(plan = {}) {
  const executorTranscript = plan.executorTranscript || buildRealInstallExecutorTranscript(plan);
  const handlerMap = plan.executorHandlerMap || buildRealInstallExecutorHandlerMap({ ...plan, executorTranscript });
  const handlers = handlerMap.handlers || {};
  const dispatchRows = (executorTranscript.transcript || []).map((stage, index) => {
    const handler = handlers[stage.stage] || normalizeRealInstallHandler(stage.stage || "unknown", {});
    return {
      sequence: index + 1,
      transcriptStageId: stage.id || "",
      itemId: stage.itemId || "",
      name: stage.name || "",
      source: stage.source || "",
      sourcePriority: stage.sourcePriority || "",
      stage: stage.stage || "",
      label: stage.label || stage.stage || "",
      handlerName: handler.handlerName,
      handlerContract: handler.contract,
      handlerImplemented: handler.implemented === true,
      handlerRegistered: true,
      canDispatch: REAL_INSTALL_EXECUTOR_IMPLEMENTED && handler.implemented === true,
      willExecute: REAL_INSTALL_EXECUTOR_IMPLEMENTED && handler.implemented === true,
      canExecute: REAL_INSTALL_EXECUTOR_IMPLEMENTED && handler.implemented === true,
      inputs: handler.inputs || [],
      outputs: handler.outputs || [],
      requires: stage.requires || [],
      produces: stage.produces || [],
      installScope: stage.installScope || "",
      requiresAdmin: stage.requiresAdmin ?? "",
      dependsOn: stage.dependsOn || [],
      providerRepairRequired: stage.providerRepairRequired === true,
      repairProviderFor: stage.repairProviderFor || [],
      verifyOnly: stage.verifyOnly === true,
      bundledProviderIds: stage.bundledProviderIds || [],
      verifyAfterPreviousMutationRequired: stage.verifyAfterPreviousMutationRequired !== false,
      cache: stage.cache || {},
      command: stage.command || {},
      verify: stage.verify || {},
      decisionPlan: stage.decisionPlan || null,
      exitCodePolicy: stage.exitCodePolicy || null,
      wouldWriteCache: handler.wouldWriteCache === true,
      wouldMutateSystem: handler.wouldMutateSystem === true,
      rollbackOnFailure: stage.rollbackOnFailure === true,
      fallbackTriggerOnFailure: stage.fallbackTriggerOnFailure === true,
      blockers: [
        ...(REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["dispatch: real-executor-not-implemented"]),
        ...(stage.blockers || []),
        ...(handler.blockers || []),
      ],
      runtimeGuarantees: handler.runtimeGuarantees || {},
    };
  });
  const uniqueHandlers = [...new Set(dispatchRows.map((row) => row.handlerName).filter(Boolean))];

  return {
    mode: "real-install-executor-dispatch-plan",
    status: REAL_INSTALL_EXECUTOR_IMPLEMENTED ? "ready-after-gate" : "blocked",
    implemented: true,
    canDispatch: REAL_INSTALL_EXECUTOR_IMPLEMENTED && handlerMap.missingHandlerStages?.length === 0,
    canExecute: REAL_INSTALL_EXECUTOR_IMPLEMENTED && handlerMap.missingHandlerStages?.length === 0,
    willExecute: REAL_INSTALL_EXECUTOR_IMPLEMENTED && handlerMap.missingHandlerStages?.length === 0,
    runId: executorTranscript.runId || plan.runId || "preview-run",
    sourceOrder: executorTranscript.sourceOrder || plan.sourceOrder || [],
    handlerMap,
    summary: {
      transcriptStageCount: executorTranscript.stageCount || dispatchRows.length,
      dispatchStageCount: dispatchRows.length,
      handlerCount: uniqueHandlers.length,
      missingHandlerStageCount: handlerMap.missingHandlerStages?.length || 0,
      unimplementedHandlerCount: dispatchRows.filter((row) => row.handlerImplemented !== true).length,
      registeredHandlerCount: dispatchRows.filter((row) => row.handlerRegistered === true).length,
      cacheWriteStageCount: dispatchRows.filter((row) => row.wouldWriteCache).length,
      systemMutationStageCount: dispatchRows.filter((row) => row.wouldMutateSystem).length,
    },
    dispatchRows,
    invariants: [
      "lock handler dispatch is first",
      "fresh-check handler dispatch runs before download/checksum/install/npm/verify handlers",
      "download handler dispatch runs before checksum handler dispatch",
      "checksum handler dispatch runs before MSI/EXE installer handler dispatch",
      "install or npm-install handler dispatch runs before post-install verify handler dispatch",
      "completion-check handler dispatch gates login unlock",
      "release-lock handler dispatch is last",
    ],
    runtimeGuarantees: {
      willDownload: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRunInstaller: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRunNpmInstall: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willRepairPath: false,
      willWriteInstallLogs: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      willMutateSystem: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
    },
    message: REAL_INSTALL_EXECUTOR_IMPLEMENTED
      ? "Dispatch plan is implemented and waits for the real execution gate before running handlers."
      : "Dispatch plan is non-executing: it binds each transcript stage to a future handler name but no handler can be dispatched while the real executor gate is closed.",
  };
}

function buildRealInstallExecutorRuntimeStage(row = {}, options = {}) {
  const canDispatch = options.canDispatch === true && row.canDispatch === true && row.handlerImplemented === true;
  const handlerRegistry = options.handlerRegistry || {};
  const handlerRegistered = row.handlerRegistered === true ||
    (Array.isArray(handlerRegistry.handlerStages) && handlerRegistry.handlerStages.includes(row.stage));
  const blockedReason = canDispatch ? "" : "real-executor-dispatch-blocked";
  return {
    sequence: row.sequence || 0,
    transcriptStageId: row.transcriptStageId || "",
    itemId: row.itemId || "",
    name: row.name || "",
    source: row.source || "",
    sourcePriority: row.sourcePriority || "",
    stage: row.stage || "",
    label: row.label || row.stage || "",
    handlerName: row.handlerName || "",
    handlerContract: row.handlerContract || "",
    status: canDispatch ? "ready-to-dispatch" : "blocked-before-dispatch",
    canDispatch,
    canExecute: canDispatch,
    willExecute: canDispatch,
    handlerImplemented: row.handlerImplemented === true,
    handlerRegistered,
      requires: row.requires || [],
      produces: row.produces || [],
      installScope: row.installScope || "",
      dependsOn: row.dependsOn || [],
      providerRepairRequired: row.providerRepairRequired === true,
      repairProviderFor: row.repairProviderFor || [],
      verifyOnly: row.verifyOnly === true,
      bundledProviderIds: row.bundledProviderIds || [],
      verifyAfterPreviousMutationRequired: row.verifyAfterPreviousMutationRequired !== false,
      cache: row.cache || {},
      command: row.command || {},
    verify: row.verify || {},
    decisionPlan: row.decisionPlan || null,
    exitCodePolicy: row.exitCodePolicy || null,
    wouldWriteCache: row.wouldWriteCache === true,
    wouldMutateSystem: row.wouldMutateSystem === true,
    rollbackOnFailure: row.rollbackOnFailure === true,
    fallbackTriggerOnFailure: row.fallbackTriggerOnFailure === true,
    blockedReason,
    blockers: [
      ...(row.blockers || []),
      ...(canDispatch ? [] : ["runtime: real executor dispatch is not enabled"]),
    ],
    result: null,
    runtimeGuarantees: {
      willDownload: canDispatch && row.stage === "download",
      willRunInstaller: canDispatch && row.stage === "install",
      willRunNpmInstall: canDispatch && row.stage === "npm-install",
      willRepairPath: false,
      willWriteInstallLogs: canDispatch && ["install", "npm-install", "verify"].includes(row.stage || ""),
      willMutateSystem: canDispatch && row.wouldMutateSystem === true,
    },
  };
}

function buildRealInstallExecutorRuntimePlan(plan = {}, options = {}) {
  const executorDispatchPlan = plan.executorDispatchPlan || buildRealInstallExecutorDispatchPlan(plan);
  const handlerRegistry = plan.executorHandlerRegistry || buildRealInstallExecutorHandlerRegistry(plan);
  const gateBlockers = plan.gate?.blockers || [];
  const canDispatch = options.executorRuntimeEnabled === true &&
    plan.allowed === true &&
    gateBlockers.length === 0 &&
    executorDispatchPlan.canDispatch === true;
  const runtimeStages = (executorDispatchPlan.dispatchRows || []).map((row) => (
    buildRealInstallExecutorRuntimeStage(row, { canDispatch, handlerRegistry })
  ));

  return {
    mode: "real-install-executor-runtime-plan",
    status: canDispatch ? "ready" : "blocked",
    runId: executorDispatchPlan.runId || plan.runId || "preview-run",
    canDispatch,
    canExecute: canDispatch,
    willExecute: canDispatch,
    executorImplemented: plan.executor?.implemented === true,
    executorEnabled: plan.executor?.enabled === true,
    userAuthorized: plan.executor?.userAuthorized === true,
    authorizationTicketIssued: plan.authorizationTicket?.issued === true,
    authorizationTicketExecutable: plan.authorizationTicket?.canExecute === true,
    gateBlockers,
    handlerRegistry,
    executorDispatchPlan,
    summary: {
      dispatchStageCount: runtimeStages.length,
      blockedStageCount: runtimeStages.filter((stage) => stage.canDispatch !== true).length,
      readyStageCount: runtimeStages.filter((stage) => stage.canDispatch === true).length,
      registeredHandlerStageCount: runtimeStages.filter((stage) => stage.handlerRegistered === true).length,
      cacheWriteStageCount: runtimeStages.filter((stage) => stage.wouldWriteCache).length,
      systemMutationStageCount: runtimeStages.filter((stage) => stage.wouldMutateSystem).length,
    },
    stages: runtimeStages,
    invariants: [
      "runtime dispatch cannot start until the real execution gate is allowed",
      "runtime dispatch cannot start until every handler is implemented and dispatch-enabled",
      "runtime dispatch cannot write cache, run installers, run npm, repair PATH, or write logs while willExecute is false",
      "runtime dispatch order must match executorDispatchPlan.dispatchRows exactly",
      "completion-check remains the login unlock gate",
    ],
    runtimeGuarantees: {
      willDownload: canDispatch && runtimeStages.some((stage) => stage.stage === "download"),
      willRunInstaller: canDispatch && runtimeStages.some((stage) => stage.stage === "install"),
      willRunNpmInstall: canDispatch && runtimeStages.some((stage) => stage.stage === "npm-install"),
      willRepairPath: false,
      willWriteInstallLogs: canDispatch,
      willMutateSystem: canDispatch && runtimeStages.some((stage) => stage.wouldMutateSystem === true),
    },
    message: canDispatch
      ? "Real executor runtime is ready to dispatch, but individual handlers still decide execution."
      : "Real executor runtime is blocked before dispatch; no real download, installer, npm, PATH, log, or system mutation will run.",
  };
}

function realExecutorHandlerRuntimeGuarantees(overrides = {}) {
  return {
    willDownload: false,
    willRunInstaller: false,
    willRunNpmInstall: false,
    willRepairPath: false,
    willWriteRunLock: false,
    willWriteInstallLogs: false,
    willMutateSystem: false,
    ...overrides,
  };
}

function realExecutorHandlerResult(stage = {}, patch = {}) {
  const ok = patch.ok === true;
  return {
    mode: "real-install-executor-handler-result",
    ok,
    status: patch.status || (ok ? "completed" : "blocked"),
    reason: patch.reason || (ok ? "handler-ok" : "handler-blocked"),
    stage: stage.stage || "",
    transcriptStageId: stage.transcriptStageId || "",
    itemId: stage.itemId || "",
    name: stage.name || "",
    source: stage.source || "",
    sourcePriority: stage.sourcePriority || "",
    handlerName: stage.handlerName || "",
    handlerContract: stage.handlerContract || "",
    canExecute: false,
    willExecute: false,
    result: patch.result || null,
    blockers: patch.blockers || [],
    runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(patch.runtimeGuarantees || {}),
    transactionLog: patch.transactionLog || null,
    message: patch.message || "Real executor handler is fail-closed; no system mutation was dispatched.",
  };
}

function buildRealExecutorHandlerTransactionLogPlan(stage = {}, context = {}) {
  const options = context.options || {};
  const enabled = options.handlerTransactionLoggingEnabled === true;
  const root = options.handlerTransactionRoot ? resolve(options.handlerTransactionRoot) : "";
  const runId = context.plan?.runId || context.runtimePlan?.runId || options.runId || "preview-run";
  const itemId = stage.itemId || "run";
  const stageName = stage.stage || "stage";
  const source = stage.source || "source";
  const transactionDir = root
    ? join(
        root,
        safeFileNameForDownload(runId || "preview-run"),
        `${String(stage.sequence || 0).padStart(4, "0")}-${safeFileNameForDownload(itemId)}-${safeFileNameForDownload(stageName)}-${safeFileNameForDownload(source)}`,
      )
    : "";
  const blockers = [];

  if (!enabled) blockers.push("handler-transaction-log: disabled");
  if (!root) blockers.push("handler-transaction-log: root missing");
  if (root && transactionDir && !isPathInside(root, transactionDir)) {
    blockers.push("handler-transaction-log: transaction dir must be inside root");
  }
  if (!stageName) blockers.push("handler-transaction-log: stage missing");

  const files = {
    beforeSnapshot: transactionDir ? join(transactionDir, "before-snapshot.json") : "",
    afterSnapshot: transactionDir ? join(transactionDir, "after-snapshot.json") : "",
    events: transactionDir ? join(transactionDir, "events.jsonl") : "",
    resumeHint: transactionDir ? join(transactionDir, "resume-hint.json") : "",
  };
  for (const filePath of Object.values(files)) {
    if (root && filePath && !isPathInside(root, filePath)) {
      blockers.push("handler-transaction-log: output file must be inside root");
      break;
    }
  }

  return {
    mode: "real-executor-handler-transaction-log-plan",
    controlledOnly: true,
    enabled,
    canWrite: blockers.length === 0,
    willWrite: blockers.length === 0 && enabled,
    willMutateSystem: false,
    root,
    runId,
    transactionDir,
    itemId,
    stageName,
    source,
    sourcePriority: stage.sourcePriority || "",
    files,
    blockers,
    message: blockers.length
      ? "Handler transaction logging is blocked; no handler transaction files will be written."
      : "Handler transaction logging may write controlled events and resume hints inside the transaction root.",
  };
}

function handlerTransactionSnapshot(stage = {}, result = null, state = "before") {
  return {
    mode: "real-executor-handler-transaction-snapshot",
    state,
    capturedAt: new Date().toISOString(),
    stage: stage.stage || "",
    transcriptStageId: stage.transcriptStageId || "",
    itemId: stage.itemId || "",
    name: stage.name || "",
    source: stage.source || "",
    sourcePriority: stage.sourcePriority || "",
    handlerName: stage.handlerName || "",
    handlerContract: stage.handlerContract || "",
    cache: stage.cache || {},
    command: stage.command || {},
    verify: stage.verify || {},
    result: result ? {
      ok: result.ok === true,
      reason: result.reason || "",
      status: result.status || "",
      runtimeGuarantees: result.runtimeGuarantees || {},
    } : null,
  };
}

function handlerFailureRetryable(stage = {}, result = {}) {
  const retryableStages = new Set(["download", "checksum", "install", "npm-install", "verify"]);
  const nonRetryableReasons = new Set([
    "real-installer-execution-blocked",
    "real-npm-global-install-blocked",
    "fresh-env-check-probe-only",
    "completion-env-check-probe-only",
    "post-install-verify-probe-only",
    "real-run-lock-acquire-blocked",
    "real-run-lock-release-blocked",
  ]);
  return retryableStages.has(stage.stage || "") && !nonRetryableReasons.has(result.reason || "");
}

async function startRealExecutorHandlerTransaction(stage = {}, context = {}) {
  const plan = buildRealExecutorHandlerTransactionLogPlan(stage, context);
  if (!plan.canWrite) return { plan, started: false };

  await mkdir(plan.transactionDir, { recursive: true });
  await writeJsonFile(plan.files.beforeSnapshot, handlerTransactionSnapshot(stage, null, "before"));
  await appendJsonLine(plan.files.events, {
    time: new Date().toISOString(),
    runId: plan.runId,
    itemId: plan.itemId,
    stage: plan.stageName,
    source: plan.source,
    state: "started",
  });
  return { plan, started: true };
}

async function finishRealExecutorHandlerTransaction(stage = {}, transaction = {}, result = {}) {
  const plan = transaction.plan || {};
  if (!transaction.started || !plan.canWrite) {
    return {
      plan,
      written: false,
      resumeHintWritten: false,
    };
  }

  await writeJsonFile(plan.files.afterSnapshot, handlerTransactionSnapshot(stage, result, "after"));
  await appendJsonLine(plan.files.events, {
    time: new Date().toISOString(),
    runId: plan.runId,
    itemId: plan.itemId,
    stage: plan.stageName,
    source: plan.source,
    state: result.ok === true ? "completed" : "failed",
    reason: result.reason || "",
    retryable: result.ok === true ? false : handlerFailureRetryable(stage, result),
  });

  const resumeHintWritten = result.ok !== true && handlerFailureRetryable(stage, result);
  if (resumeHintWritten) {
    const fallbackAction = stage.sourcePriority === "primary" && stage.fallbackTriggerOnFailure === true
      ? "try-fallback-source"
      : "";
    await writeJsonFile(plan.files.resumeHint, {
      mode: "real-executor-handler-resume-hint",
      controlledOnly: true,
      runId: plan.runId,
      itemId: plan.itemId,
      failedStage: plan.stageName,
      source: plan.source,
      sourcePriority: plan.sourcePriority,
      reason: result.reason || "handler-failed",
      retryable: true,
      action: fallbackAction,
      nextSource: fallbackAction ? "fallback" : "",
      resumeFrom: plan.transactionDir,
      createdAt: new Date().toISOString(),
      nextActions: [
        "retry the same handler after the blocking reason is resolved",
        "use the fallback source only after the primary source fails",
        "rerun checksum before any installer or npm mutation",
      ],
    });
  }

  return {
    plan,
    written: true,
    resumeHintWritten,
    files: plan.files,
  };
}

async function acquireRealInstallRunLockHandler(stage = {}, context = {}) {
  const plan = context.plan || {};
  const options = context.options || {};
  const runId = stage.runId || plan.runId || context.runtimePlan?.runId || options.runId || "preview-run";
  const lockPlan = buildRealInstallRunLockPlan(plan, { ...options, runId });
  if (options.controlledRealRunLockEnabled === true || options.realRunLockEnabled === true) {
    const result = await acquireRealInstallRunLock(plan, {
      ...options,
      runId,
      owner: options.realRunLockOwner || "desktop-env-one-click",
    });
    return realExecutorHandlerResult(stage, {
      ok: result.ok === true,
      status: result.ok ? "lock-acquired" : "blocked",
      reason: result.reason || "real-run-lock-acquire-blocked",
      blockers: result.ok ? [] : [result.reason || "real-run-lock-acquire-blocked"],
      result,
      runtimeGuarantees: {
        willWriteRunLock: result.acquired === true,
      },
      message: result.ok
        ? "Controlled real run lock was acquired; no installer, npm, PATH, download, or system mutation was dispatched."
        : "Controlled real run lock acquisition failed closed before any installer, npm, PATH, download, or system mutation.",
    });
  }

  return realExecutorHandlerResult(stage, {
    reason: "real-run-lock-acquire-blocked",
    blockers: ["real executor gate is closed"],
    result: lockPlan,
    message: "Run lock handler is registered, but it will not write run.lock until the real executor gate opens.",
  });
}

async function runFreshEnvironmentCheckHandler(stage = {}, context = {}) {
  const options = context.options || {};
  const runtimeState = context.runtimeState || {};
  const runId = context.plan?.runId || context.runtimePlan?.runId || options.runId || "preview-run";
  if (options.controlledFreshEnvironmentCheckEvidence === true || options.controlledFreshCheckEvidence === true) {
    if (runtimeState.runLockHeld !== true && options.runLockHeld !== true) {
      return realExecutorHandlerResult(stage, {
        reason: "fresh-env-check-run-lock-required",
        blockers: ["run lock must be held before fresh environment check evidence is accepted"],
        result: {
          runId,
          requiresRunLock: true,
          runLockHeld: false,
        },
        message: "Fresh environment check evidence was rejected because the real run lock is not held.",
      });
    }

    const evidence = options.freshEnvironmentCheckEvidence || {};
    return realExecutorHandlerResult(stage, {
      ok: true,
      status: "checked",
      reason: "fresh-env-check-evidence-attached",
      result: {
        mode: "controlled-fresh-environment-check-evidence",
        controlledOnly: true,
        runId,
        checkedAt: evidence.checkedAt || new Date().toISOString(),
        afterRunLock: true,
        runLockRunId: runtimeState.runLock?.runId || "",
        summary: evidence.summary || null,
        results: Array.isArray(evidence.results) ? evidence.results : [],
      },
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
      },
      message: "Controlled fresh environment check evidence was attached after the run lock; no installer, npm, PATH, download, or system mutation was dispatched.",
    });
  }

  if (context.ctx && context.options?.freshEnvironmentCheckEnabled === true) {
    const check = await checkAll(context.ctx);
    return realExecutorHandlerResult(stage, {
      ok: true,
      status: "checked",
      reason: "fresh-env-check-completed",
      result: {
        mode: "fresh-environment-check-result",
        checkedAt: new Date().toISOString(),
        afterRunLock: runtimeState.runLockHeld === true,
        runLockRunId: runtimeState.runLock?.runId || "",
        summary: check.summary,
        results: check.results,
      },
      message: "Fresh environment check completed without enabling installer, npm, PATH, or cache mutation.",
    });
  }

  return realExecutorHandlerResult(stage, {
    reason: "fresh-env-check-probe-only",
    blockers: ["fresh environment check disabled for this runtime probe"],
    result: {
      requiresContext: true,
      summary: null,
    },
    message: "Fresh environment check handler is registered; this probe did not run command detection.",
  });
}

async function downloadInstallerToCacheHandler(stage = {}, context = {}) {
  const options = context.options || {};
  const cachePlan = stage.cache || {};
  const allowCacheWrite = options.allowHandlerCacheWrite === true;
  const result = await downloadInstallerToCache(cachePlan, {
    downloadEnabled: options.downloadEnabled === true && allowCacheWrite,
    allowExternalNetwork: options.allowExternalNetwork === true && allowCacheWrite,
    timeoutMs: options.downloadTimeoutMs || cachePlan.timeoutMs,
    maxRedirects: options.maxRedirects,
    maxAttempts: options.maxAttempts,
  });
  return realExecutorHandlerResult(stage, {
    ok: result.ok === true,
    status: result.ok ? "downloaded" : "blocked",
    reason: result.reason || "download-handler-blocked",
    result,
    blockers: result.ok ? [] : [result.reason || "download-handler-blocked"],
    runtimeGuarantees: {
      willDownload: result.willDownload === true,
    },
    message: result.ok
      ? "Download handler cached and verified the installer; installer execution remains disabled."
      : "Download handler is registered but did not download in this runtime mode.",
  });
}

async function verifyCachedInstallerChecksumHandler(stage = {}, context = {}) {
  const options = context.options || {};
  const cachePlan = stage.cache || {};
  if (options.checksumVerificationEnabled !== true) {
    return realExecutorHandlerResult(stage, {
      reason: "checksum-handler-probe-only",
      blockers: ["checksum verification disabled for this runtime probe"],
      result: {
        filePath: cachePlan.filePath || "",
        checksum: cachePlan.checksum || null,
      },
      message: "Checksum handler is registered; this probe did not read the cache file.",
    });
  }

  const result = await verifyFileChecksum(cachePlan.filePath || "", cachePlan.checksum || {});
  return realExecutorHandlerResult(stage, {
    ok: result.ok === true,
    status: result.ok ? "verified" : "blocked",
    reason: result.reason,
    result,
    blockers: result.ok ? [] : [result.reason || "checksum-failed"],
    message: result.ok
      ? "Checksum handler verified the cached file without running an installer."
      : "Checksum handler failed closed before any installer execution.",
  });
}

function verifyCommandPlanFromStage(stage = {}) {
  const verify = stage.verify || {};
  const commands = normalizeFixtureVerifyCommands(verify);
  const firstCommand = commands[0] || {};
  return {
    kind: "verify",
    command: firstCommand.command || "",
    args: Array.isArray(firstCommand.args) ? firstCommand.args : [],
    timeoutMs: verify.timeoutMs || stage.command?.timeoutMs || 30000,
    verifyPlan: verify,
  };
}

function guardedRealCommandBoundaryRowForStage(stage = {}) {
  const stageName = stage.stage || "";
  const commandPlan = stageName === "verify"
    ? verifyCommandPlanFromStage(stage)
    : (stage.command || {});
  const allowlist = commandAllowlistDecision(commandPlan, stageName);
  return {
    itemId: stage.itemId || "",
    name: stage.name || stage.itemId || "",
    source: stage.source || "",
    sourcePriority: stage.sourcePriority || "",
    stage: stageName,
    commandKind: commandPlan.kind || "",
    command: commandPlan.command || "",
    args: Array.isArray(commandPlan.args) ? commandPlan.args : [],
    packageSpec: commandPlan.packageSpec || npmPackageSpec(commandPlan),
    registry: commandPlan.registry || "",
    registryPinned: Array.isArray(commandPlan.args) && commandPlan.args.some((arg) => String(arg).startsWith("--registry=")),
    integrityPinned: Boolean(commandPlan.integrity),
    integrity: commandPlan.integrity || "",
    requiresAdmin: stage.requiresAdmin ?? "",
    needsAdminOrUac: requiresAdminForAttempt(stage) && stageName === "install",
    allowlist,
    logCaptureReady: true,
    snapshotReady: true,
    pathRepairHandoffReady: true,
    verifyHandoffReady: stageName === "verify" || Boolean(stage.verify?.type || stage.verify?.hint || (stage.verify?.commands || []).length),
    canExecute: false,
    willExecute: false,
    failedGates: [],
  };
}

async function runGuardedRealCommandHandlerHandoff(stage = {}, context = {}, patch = {}) {
  const options = context.options || {};
  const runtimeState = context.runtimeState || {};
  const runId = context.plan?.runId || context.runtimePlan?.runId || options.runId || "handler-guarded-runner";
  const requiresRuntimeFreshCheck = ["download", "checksum", "install", "npm-install", "verify"].includes(stage.stage || "");
  const freshEnvironmentCheckReady = requiresRuntimeFreshCheck
    ? runtimeState.freshEnvironmentCheckAfterRunLock === true
    : (options.freshEnvironmentCheckReady === true || runtimeState.freshEnvironmentCheckReady === true);
  const checksumPassed = stage.stage === "install"
    ? runtimeState.checksumEvidence?.passed === true
    : (stage.stage !== "install" || options.checksumPassed === true || runtimeState.checksumPassed === true);
  const commandLogRoot = options.commandLogRoot
    ? resolve(options.commandLogRoot)
    : (options.handlerCommandLogRoot ? resolve(options.handlerCommandLogRoot) : "");
  const boundaryRow = guardedRealCommandBoundaryRowForStage(stage);
  const requiresRuntimeAuthorizationTicket = ["install", "npm-install", "verify"].includes(stage.stage || "");
  if (requiresRuntimeAuthorizationTicket) {
    runtimeState.authorizationTicketEvidence = buildRuntimeAuthorizationTicketEvidence(
      context.plan?.authorizationTicket || options.authorizationTicket || {},
      runtimeState,
      context.plan || {},
      stage,
      options,
    );
  }
  const authorizationTicketExecutable = requiresRuntimeAuthorizationTicket
    ? runtimeState.authorizationTicketEvidence?.readyExceptExecutor === true
    : options.authorizationTicketExecutable === true;
  if (stage.stage === "npm-install") {
    runtimeState.npmIntegrityEvidence = buildNpmRuntimeIntegrityEvidence(stage.command || {}, runtimeState, stage);
  }
  const preflight = buildGuardedRealCommandRunnerPreflight(boundaryRow, {
    commandLogRoot,
    commandLogPreparationEnabled: options.commandLogPreparationEnabled === true || options.prepareCommandLogs === true,
    runId,
    sequence: stage.sequence || 0,
    gateBlockers: [],
    executorEnabled: options.executorEnabled === true,
    userAuthorized: options.userAuthorized === true,
    authorizationTicketExecutable,
  });
  const prepared = await prepareGuardedRealCommandRunnerLogs(preflight, {
    commandLogPreparationEnabled: options.commandLogPreparationEnabled === true || options.prepareCommandLogs === true,
  });
  const spawnGateInput = prepared.ok === true ? prepared : buildGuardedRealCommandLogPreparation(preflight, {
    commandLogPreparationEnabled: options.commandLogPreparationEnabled === true || options.prepareCommandLogs === true,
  });
  const spawnGate = buildGuardedRealCommandSpawnGate(spawnGateInput, {
    executorEnabled: options.executorEnabled === true,
    userAuthorized: options.userAuthorized === true,
    authorizationTicketExecutable,
    manifestGateAllowed: options.manifestGateAllowed === true,
    runLockHeld: options.runLockHeld === true || runtimeState.runLockHeld === true,
    freshEnvironmentCheckReady,
    desktopOneClick: options.desktopOneClick === true,
    adminPolicyKnown: options.adminPolicyKnown === true || Object.hasOwn(stage, "requiresAdmin"),
    adminUacApproved: options.adminUacApproved === true,
    checksumPassed,
    previousMutationSucceeded: stage.stage !== "verify" || previousMutationEvidenceMatchesVerify(stage, runtimeState),
    postInstallVerifyReady: options.postInstallVerifyReady === true || stage.stage === "verify" || Boolean(stage.verify),
    pathRepairHandoffReady: options.pathRepairHandoffReady === true || stage.stage !== "verify",
    completionCheckReady: options.completionCheckReady === true,
  });
  if (stage.stage === "verify") {
    spawnGate.previousMutationEvidence = runtimeState.previousMutationEvidence || null;
    spawnGate.gates.previousMutationEvidenceReady = previousMutationEvidenceMatchesVerify(stage, runtimeState);
    if (!previousMutationEvidenceMatchesVerify(stage, runtimeState)) {
      spawnGate.blockers = [...new Set([...(spawnGate.blockers || []), "previous-mutation-evidence-missing"])];
      spawnGate.readyExceptExecutor = false;
      if (spawnGate.executionAudit) {
        spawnGate.executionAudit.blockers = [...new Set([...(spawnGate.executionAudit.blockers || []), "previous-mutation-evidence-missing"])];
        spawnGate.executionAudit.canRunNow = false;
        spawnGate.executionAudit.readyExceptExecutor = false;
      }
    }
  }
  if (requiresRuntimeAuthorizationTicket) {
    spawnGate.authorizationTicketEvidence = runtimeState.authorizationTicketEvidence || null;
    spawnGate.gates.authorizationTicketEvidenceReady = runtimeState.authorizationTicketEvidence?.readyExceptExecutor === true;
    if (runtimeState.authorizationTicketEvidence?.readyExceptExecutor !== true) {
      spawnGate.blockers = [...new Set([...(spawnGate.blockers || []), "authorization-ticket-evidence-missing"])];
      spawnGate.readyExceptExecutor = false;
      if (spawnGate.executionAudit) {
        spawnGate.executionAudit.blockers = [...new Set([...(spawnGate.executionAudit.blockers || []), "authorization-ticket-evidence-missing"])];
        spawnGate.executionAudit.canRunNow = false;
        spawnGate.executionAudit.readyExceptExecutor = false;
      }
    }
  }
  if (stage.stage === "npm-install" && runtimeState.npmIntegrityEvidence?.ready !== true) {
    spawnGate.npmIntegrityEvidence = runtimeState.npmIntegrityEvidence || null;
    spawnGate.blockers = [...new Set([...(spawnGate.blockers || []), "npm-integrity-evidence-missing"])];
    spawnGate.gates.npmIntegrityEvidenceReady = false;
    spawnGate.readyExceptExecutor = false;
    if (spawnGate.executionAudit) {
      spawnGate.executionAudit.blockers = [...new Set([...(spawnGate.executionAudit.blockers || []), "npm-integrity-evidence-missing"])];
      spawnGate.executionAudit.canRunNow = false;
      spawnGate.executionAudit.readyExceptExecutor = false;
    }
  } else if (stage.stage === "npm-install") {
    spawnGate.npmIntegrityEvidence = runtimeState.npmIntegrityEvidence || null;
    spawnGate.gates.npmIntegrityEvidenceReady = true;
  }
  await restorePersistedFallbackResumeEvidenceForStage(stage, runtimeState, {
    ...options,
    sourceOrder: context.plan?.sourceOrder || context.runtimePlan?.sourceOrder || options.sourceOrder || [],
  });
  if ((stage.sourcePriority || "") === "fallback") {
    spawnGate.fallbackResumeEvidence = runtimeState.fallbackResumeEvidence || null;
    spawnGate.gates.fallbackResumeEvidenceReady = fallbackResumeEvidenceMatchesStage(stage, runtimeState);
    if (!fallbackResumeEvidenceMatchesStage(stage, runtimeState)) {
      spawnGate.blockers = [...new Set([...(spawnGate.blockers || []), "fallback-resume-evidence-missing"])];
      spawnGate.readyExceptExecutor = false;
      if (spawnGate.executionAudit) {
        spawnGate.executionAudit.blockers = [...new Set([...(spawnGate.executionAudit.blockers || []), "fallback-resume-evidence-missing"])];
        spawnGate.executionAudit.canRunNow = false;
        spawnGate.executionAudit.readyExceptExecutor = false;
      }
    }
  }
  const runnerOptions = {
    realCommandRunnerEnabled: options.realCommandRunnerEnabled === true,
    executorEnabled: options.executorEnabled === true,
    userAuthorized: options.userAuthorized === true,
    authorizationTicketExecutable: authorizationTicketExecutable === true,
    manifestGateAllowed: options.manifestGateAllowed === true,
    runLockHeld: options.runLockHeld === true || runtimeState.runLockHeld === true,
    freshEnvironmentCheckReady,
    desktopOneClick: options.desktopOneClick === true,
    adminPolicyKnown: options.adminPolicyKnown === true || Object.hasOwn(stage, "requiresAdmin"),
    adminUacApproved: options.adminUacApproved === true,
    checksumPassed,
    previousMutationSucceeded: stage.stage !== "verify" || previousMutationEvidenceMatchesVerify(stage, runtimeState),
    postInstallVerifyReady: options.postInstallVerifyReady === true || stage.stage === "verify" || Boolean(stage.verify),
    pathRepairHandoffReady: options.pathRepairHandoffReady === true || stage.stage !== "verify",
    completionCheckReady: options.completionCheckReady === true,
    integrity: boundaryRow.integrity,
  };
  const runner = options.controlledGuardedCommandRunnerResult
    ? await runControlledGuardedRealCommandRunnerResult(spawnGate, {
        ...runnerOptions,
        controlledGuardedCommandRunnerResult: options.controlledGuardedCommandRunnerResult,
      })
    : await runGuardedRealCommandRunner(spawnGate, runnerOptions);
  const runnerOk = runner.ok === true;
  const runnerFinalized = runner.finalization?.finalized === true;
  const runnerReason = runner.reason || patch.reason || "guarded-real-command-runner-blocked";
  const runnerBlockers = runnerOk
    ? []
    : (runner.plan?.blockers || runner.finalization?.blockers || spawnGate.blockers || preflight.blockers || []);
  return realExecutorHandlerResult(stage, {
    ok: runnerOk,
    status: runnerOk ? "guarded-runner-completed" : "blocked",
    reason: runnerReason,
    blockers: runnerBlockers,
    result: {
      mode: "guarded-real-command-handler-handoff",
      stage: stage.stage || "",
      boundaryRow,
      preflight,
      logPreparation: prepared,
      spawnGate,
      runner,
    },
    runtimeGuarantees: {
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willWriteInstallLogs: prepared.ok === true || runnerFinalized,
      willMutateSystem: false,
    },
    message: runnerOk
      ? "Handler accepted a guarded command runner result and finalized command logs; post-install verification may proceed."
      : (patch.message || "Handler handed the real command path to the fail-closed guarded real command runner; no command was spawned."),
  });
}

async function runSilentInstallerHandler(stage = {}, context = {}) {
  const options = context.options || {};
  if (options.fixtureInstallerExecutionEnabled === true && options.fixtureRoot) {
    const result = await runInstallerSpawnFixture(stage.command || {}, {
      fixtureRoot: options.fixtureRoot,
      fixtureExecutionEnabled: options.fixtureInstallerExecutionEnabled === true,
      allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
      timeoutMs: options.installerTimeoutMs || stage.command?.timeoutMs,
    });
    const decision = decideRealInstallStageResult(
      { exitCode: result.exitCode, reason: result.reason },
      {
        name: "install",
        exitCodePolicy: stage.exitCodePolicy || stage.command?.exitCodePolicy || buildInstallerExitCodePolicy(stage.command || {}, { type: stage.command?.kind || "" }),
      },
      {
        source: stage.source || "",
        sourcePriority: stage.sourcePriority || "",
        hasFallbackSource: stage.fallbackTriggerOnFailure === true,
      },
    );
    return realExecutorHandlerResult(stage, {
      ok: result.ok === true,
      status: result.ok ? "fixture-installed" : "blocked",
      reason: result.ok ? "fixture-installer-executed" : `fixture-installer:${result.reason}`,
      result: {
        fixtureOnly: true,
        spawn: result,
        decision,
        exitCodePolicy: stage.exitCodePolicy || stage.command?.exitCodePolicy || null,
      },
      blockers: result.ok ? [] : [result.reason || "fixture-installer-failed"],
      runtimeGuarantees: {
        willRunInstaller: result.willExecute === true,
      },
      message: result.ok
        ? "Installer handler executed a fixture-only command inside the fixture root; no real MSI/EXE installer was run."
        : "Installer handler fixture path failed closed; no real MSI/EXE installer was run.",
    });
  }

  if (options.guardedRealCommandHandlerEnabled === true || options.realCommandRunnerHandoffEnabled === true) {
    return runGuardedRealCommandHandlerHandoff(stage, context, {
      reason: "guarded-real-installer-runner-blocked",
      message: "Silent installer handler now routes the real MSI/EXE path through the fail-closed guarded real command runner.",
    });
  }

  return realExecutorHandlerResult(stage, {
    reason: "real-installer-execution-blocked",
    blockers: ["real installer execution is not enabled"],
    result: {
      commandPlan: stage.command || {},
      exitCodePolicy: stage.exitCodePolicy || stage.command?.exitCodePolicy || null,
      decisionPlan: stage.decisionPlan || null,
    },
    message: "Silent installer handler is registered, but MSI/EXE execution remains blocked.",
  });
}

async function runNpmGlobalInstallHandler(stage = {}, context = {}) {
  const options = context.options || {};
  if (options.fixtureNpmExecutionEnabled === true && options.fixtureRoot) {
    const command = stage.command || {};
    const npmPlan = {
      package: command.package || "",
      packageVersion: command.packageVersion || "",
      packageSpec: command.packageSpec || "",
      registry: command.registry || "",
      integrity: command.integrity || "",
      commandPlan: command,
      verifyPlan: options.fixtureNpmVerifyPlan || stage.verify || {},
      timeoutMs: options.npmTimeoutMs || command.timeoutMs,
      verifyTimeoutMs: options.verifyTimeoutMs || stage.verify?.timeoutMs,
    };
    const result = await runFixtureNpmInstallPipeline(npmPlan, {
      fixtureRoot: options.fixtureRoot,
      fixtureNpmExecutionEnabled: options.fixtureNpmExecutionEnabled === true,
      fixtureNpmVerifyEnabled: options.fixtureNpmVerifyEnabled === true,
      allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
      timeoutMs: options.npmTimeoutMs || command.timeoutMs,
      verifyTimeoutMs: options.verifyTimeoutMs || stage.verify?.timeoutMs,
    });
    const installStage = (result.stages || []).find((entry) => entry.name === "npm-install") || {};
    const decision = decideRealInstallStageResult(
      { exitCode: installStage.result?.exitCode, reason: result.reason },
      {
        name: "npm-install",
        exitCodePolicy: stage.exitCodePolicy || command.exitCodePolicy || buildInstallerExitCodePolicy(command, { type: "npm" }),
      },
      {
        source: stage.source || "",
        sourcePriority: stage.sourcePriority || "",
        hasFallbackSource: stage.fallbackTriggerOnFailure === true,
      },
    );
    return realExecutorHandlerResult(stage, {
      ok: result.ok === true,
      status: result.ok ? "fixture-npm-installed" : "blocked",
      reason: result.ok ? "fixture-npm-install-verified" : `fixture-npm:${result.reason}`,
      result: {
        fixtureOnly: true,
        npm: result,
        decision,
        exitCodePolicy: stage.exitCodePolicy || command.exitCodePolicy || null,
      },
      blockers: result.ok ? [] : [result.reason || "fixture-npm-failed"],
      runtimeGuarantees: {
        willRunNpmInstall: result.willExecute === true,
      },
      message: result.ok
        ? "Npm handler executed a fixture-only npm command inside the fixture root; no real npm install -g was run."
        : "Npm handler fixture path failed closed; no real npm install -g was run.",
    });
  }

  if (options.guardedRealCommandHandlerEnabled === true || options.realCommandRunnerHandoffEnabled === true) {
    return runGuardedRealCommandHandlerHandoff(stage, context, {
      reason: "guarded-real-npm-runner-blocked",
      message: "Npm install handler now routes the real npm global install path through the fail-closed guarded real command runner.",
    });
  }

  return realExecutorHandlerResult(stage, {
    reason: "real-npm-global-install-blocked",
    blockers: ["real npm global install is not enabled"],
    result: {
      commandPlan: stage.command || {},
      exitCodePolicy: stage.exitCodePolicy || stage.command?.exitCodePolicy || null,
      decisionPlan: stage.decisionPlan || null,
    },
    message: "Npm install handler is registered, but npm install -g remains blocked.",
  });
}

async function runPostInstallVerifyHandler(stage = {}, context = {}) {
  const options = context.options || {};
  const runtimeState = context.runtimeState || {};
  const guardedHandoffEnabled = options.guardedRealCommandHandlerEnabled === true || options.realCommandRunnerHandoffEnabled === true;
  if ((options.controlledPreviousMutationEvidence === true || options.controlledMutationSuccessEvidence === true) && !guardedHandoffEnabled) {
    const evidenceStage = {
      ...stage,
      stage: options.previousMutationStage || options.mutationStage || "install",
      itemId: options.previousMutationItemId || stage.itemId || "",
      source: options.previousMutationSource || stage.source || "",
      sourcePriority: options.previousMutationSourcePriority || stage.sourcePriority || "",
    };
    runtimeState.previousMutationEvidence = buildRuntimePreviousMutationEvidence(
      evidenceStage,
      runtimeState,
      {
        ok: options.previousMutationSucceeded !== false,
        reason: options.previousMutationReason || "controlled-previous-mutation-succeeded",
        result: {
          mode: "controlled-previous-mutation-evidence",
        },
      },
      options,
    );
    runtimeState.previousMutationSucceeded = runtimeState.previousMutationEvidence.readyForVerify === true;
    return realExecutorHandlerResult(stage, {
      ok: runtimeState.previousMutationEvidence.readyForVerify === true,
      status: runtimeState.previousMutationEvidence.readyForVerify ? "previous-mutation-evidence-attached" : "blocked",
      reason: runtimeState.previousMutationEvidence.readyForVerify ? "previous-mutation-evidence-attached" : "previous-mutation-evidence-blocked",
      blockers: runtimeState.previousMutationEvidence.readyForVerify ? [] : runtimeState.previousMutationEvidence.blockers,
      result: runtimeState.previousMutationEvidence,
      runtimeGuarantees: {
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
      },
      message: "Controlled previous mutation evidence was attached for the next post-install verify handoff; no installer, npm, PATH, or system mutation was dispatched.",
    });
  }
  if (options.fixturePostInstallVerifyEnabled === true && options.fixtureRoot) {
    const result = await runFixtureCommandVerify(stage.verify || {}, {
      fixtureRoot: options.fixtureRoot,
      fixtureCommandVerifyEnabled: options.fixturePostInstallVerifyEnabled === true,
      allowFixtureRuntimeHost: options.allowFixtureRuntimeHost === true,
      verifyTimeoutMs: options.verifyTimeoutMs,
    });
    return realExecutorHandlerResult(stage, {
      ok: result.ok === true,
      status: result.ok ? "verified" : "blocked",
      reason: result.reason,
      result,
      blockers: result.ok ? [] : [result.reason || "post-install-verify-failed"],
      message: "Post-install verify handler ran in fixture-only mode; no real system mutation was dispatched.",
    });
  }

  if (guardedHandoffEnabled) {
    return runGuardedRealCommandHandlerHandoff(stage, context, {
      reason: "guarded-real-verify-runner-blocked",
      message: "Post-install verify handler now routes the real read-only verify path through the fail-closed guarded real command runner.",
    });
  }

  return realExecutorHandlerResult(stage, {
    reason: "post-install-verify-probe-only",
    blockers: ["real post-install verification disabled for this runtime probe"],
    result: {
      verify: stage.verify || {},
    },
    message: "Post-install verify handler is registered; this probe did not run system verification commands.",
  });
}

async function runCompletionEnvironmentCheckHandler(stage = {}, context = {}) {
  if (context.ctx && context.options?.completionEnvironmentCheckEnabled === true) {
    const check = await checkAll(context.ctx);
    return realExecutorHandlerResult(stage, {
      ok: check.summary?.ready === true,
      status: check.summary?.ready ? "login-gate-ready" : "blocked",
      reason: check.summary?.ready ? "completion-env-check-passed" : "completion-env-check-blocked",
      result: {
        summary: check.summary,
        results: check.results,
      },
      blockers: check.summary?.ready ? [] : (check.summary?.blockingIds || []),
      message: "Completion environment check completed; login may unlock only if every required item passes.",
    });
  }

  return realExecutorHandlerResult(stage, {
    reason: "completion-env-check-probe-only",
    blockers: ["completion environment check disabled for this runtime probe"],
    result: {
      loginGateDecision: "blocked-until-completion-check",
    },
    message: "Completion-check handler is registered; this probe did not unlock login.",
  });
}

async function releaseRealInstallRunLockHandler(stage = {}, context = {}) {
  const plan = context.plan || {};
  const options = context.options || {};
  const runId = stage.runId || plan.runId || context.runtimePlan?.runId || options.runId || "preview-run";
  if (options.controlledRealRunLockEnabled === true || options.realRunLockEnabled === true) {
    const result = await releaseRealInstallRunLock(plan, {
      ...options,
      runId,
    });
    return realExecutorHandlerResult(stage, {
      ok: result.ok === true,
      status: result.released ? "lock-released" : (result.ok ? "lock-not-present" : "blocked"),
      reason: result.reason || "real-run-lock-release-blocked",
      blockers: result.ok ? [] : [result.reason || "real-run-lock-release-blocked"],
      result,
      runtimeGuarantees: {
        willWriteRunLock: false,
      },
      message: result.ok
        ? "Controlled real run lock release completed; no installer, npm, PATH, download, or system mutation was dispatched."
        : "Controlled real run lock release failed closed without touching installers, npm, PATH, download, or system mutation.",
    });
  }

  return realExecutorHandlerResult(stage, {
    reason: "real-run-lock-release-blocked",
    blockers: ["real run lock was not acquired"],
    result: plan.lockPlan || null,
    message: "Release-lock handler is registered; no run.lock was written or removed in this probe.",
  });
}

function realInstallExecutorHandlerRegistryFunctions() {
  return {
    lock: acquireRealInstallRunLockHandler,
    "fresh-check": runFreshEnvironmentCheckHandler,
    download: downloadInstallerToCacheHandler,
    checksum: verifyCachedInstallerChecksumHandler,
    install: runSilentInstallerHandler,
    "npm-install": runNpmGlobalInstallHandler,
    verify: runPostInstallVerifyHandler,
    "completion-check": runCompletionEnvironmentCheckHandler,
    "release-lock": releaseRealInstallRunLockHandler,
  };
}

function buildRealInstallExecutorHandlerRegistry(plan = {}) {
  const definitions = realInstallExecutorHandlerDefinitions();
  const functionRegistry = realInstallExecutorHandlerRegistryFunctions();
  const stageOrder = [
    "lock",
    "fresh-check",
    "download",
    "checksum",
    "install",
    "npm-install",
    "verify",
    "completion-check",
    "release-lock",
  ];
  const handlers = Object.fromEntries(stageOrder.map((stage) => {
    const definition = definitions[stage] || {};
    return [stage, {
      stage,
      handlerName: definition.handlerName || "",
      contract: definition.contract || "",
      registered: typeof functionRegistry[stage] === "function",
      implemented: false,
      canDispatch: false,
      canExecute: false,
      willExecute: false,
      mutates: definition.mutates || [],
    }];
  }));
  const registeredStages = stageOrder.filter((stage) => handlers[stage]?.registered === true);

  return {
    mode: "real-install-executor-handler-registry",
    status: "registered-fail-closed",
    implemented: true,
    canDispatch: false,
    canExecute: false,
    willExecute: false,
    runId: plan.runId || "preview-run",
    handlerStages: stageOrder,
    registeredStages,
    missingRegisteredStages: stageOrder.filter((stage) => !registeredStages.includes(stage)),
    registeredHandlerCount: registeredStages.length,
    handlerNames: stageOrder.map((stage) => handlers[stage]?.handlerName).filter(Boolean),
    handlers,
    runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(),
    message: "Real executor handlers are registered behind the runtime dispatcher, but default dispatch remains fail-closed and non-mutating.",
  };
}

async function runRealInstallExecutorHandler(stage = {}, context = {}) {
  const functionRegistry = realInstallExecutorHandlerRegistryFunctions();
  const handler = functionRegistry[stage.stage];
  if (typeof handler !== "function") {
    return realExecutorHandlerResult(stage, {
      reason: "handler-not-registered",
      blockers: [`handler missing for stage: ${stage.stage || "unknown"}`],
    });
  }
  const transaction = await startRealExecutorHandlerTransaction(stage, context);
  const result = await handler(stage, context);
  const transactionLog = await finishRealExecutorHandlerTransaction(stage, transaction, result);
  return {
    ...result,
    transactionLog,
    runtimeGuarantees: realExecutorHandlerRuntimeGuarantees({
      ...(result.runtimeGuarantees || {}),
      willWriteInstallLogs: transactionLog.written === true,
    }),
  };
}

function realExecutorRuntimeStateSnapshot(state = {}) {
  return {
    runLockHeld: state.runLockHeld === true,
    runLockRunId: state.runLock?.runId || "",
    runLockFile: state.runLock?.lockFile || "",
    authorizationTicketReadyExceptExecutor: state.authorizationTicketEvidence?.readyExceptExecutor === true,
    authorizationTicketReady: state.authorizationTicketEvidence?.ready === true,
    authorizationTicketId: state.authorizationTicketEvidence?.ticketId || "",
    authorizationTicketRunId: state.authorizationTicketEvidence?.runId || "",
    authorizationTicketOrigin: state.authorizationTicketEvidence?.origin || "",
    freshEnvironmentCheckReady: state.freshEnvironmentCheckReady === true,
    freshEnvironmentCheckAfterRunLock: state.freshEnvironmentCheckAfterRunLock === true,
    freshEnvironmentCheckRunId: state.freshEnvironmentCheck?.runId || "",
    freshEnvironmentCheckCheckedAt: state.freshEnvironmentCheck?.checkedAt || "",
    downloadCached: state.downloadEvidence?.cached === true,
    downloadCacheFile: state.downloadEvidence?.filePath || "",
    checksumPassed: state.checksumPassed === true,
    checksumFile: state.checksumEvidence?.filePath || "",
    checksumValue: state.checksumEvidence?.checksum?.value || "",
    checksumAfterFreshCheck: state.checksumEvidence?.afterFreshCheck === true,
    npmIntegrityReady: state.npmIntegrityEvidence?.ready === true,
    npmPackageSpec: state.npmIntegrityEvidence?.packageSpec || "",
    npmRegistry: state.npmIntegrityEvidence?.registry || "",
    npmIntegrity: state.npmIntegrityEvidence?.integrity || "",
    fallbackResumeReady: state.fallbackResumeEvidence?.readyForFallback === true,
    fallbackResumeItemId: state.fallbackResumeEvidence?.itemId || "",
    fallbackResumeStage: state.fallbackResumeEvidence?.stage || "",
    fallbackResumeFailedSource: state.fallbackResumeEvidence?.failedSource || "",
    fallbackResumeNextSource: state.fallbackResumeEvidence?.nextSource || "",
    fallbackResumeAction: state.fallbackResumeEvidence?.action || "",
    previousMutationSucceeded: state.previousMutationSucceeded === true,
    previousMutationItemId: state.previousMutationEvidence?.itemId || "",
    previousMutationStage: state.previousMutationEvidence?.stage || "",
    previousMutationSource: state.previousMutationEvidence?.source || "",
    previousMutationReadyForVerify: state.previousMutationEvidence?.readyForVerify === true,
    stageResultCount: Array.isArray(state.stageResults) ? state.stageResults.length : 0,
  };
}

function realExecutorRuntimeOptionsForStage(options = {}, runtimeState = {}) {
  return {
    ...options,
    runLockHeld: options.runLockHeld === true || runtimeState.runLockHeld === true,
    authorizationTicketEvidenceReady: runtimeState.authorizationTicketEvidence?.readyExceptExecutor === true,
    authorizationTicketExecutable: runtimeState.authorizationTicketEvidence?.readyExceptExecutor === true,
    freshEnvironmentCheckReady: options.freshEnvironmentCheckReady === true || runtimeState.freshEnvironmentCheckReady === true,
    freshEnvironmentCheckAfterRunLock: options.freshEnvironmentCheckAfterRunLock === true || runtimeState.freshEnvironmentCheckAfterRunLock === true,
    checksumPassed: options.checksumPassed === true || runtimeState.checksumPassed === true,
    checksumEvidenceReady: options.checksumEvidenceReady === true || runtimeState.checksumEvidence?.passed === true,
    npmIntegrityEvidenceReady: runtimeState.npmIntegrityEvidence?.ready === true,
    fallbackResumeEvidenceReady: runtimeState.fallbackResumeEvidence?.readyForFallback === true,
    previousMutationSucceeded: runtimeState.previousMutationEvidence?.readyForVerify === true,
    previousMutationEvidenceReady: runtimeState.previousMutationEvidence?.readyForVerify === true,
  };
}

function sameStringArray(left = [], right = []) {
  return JSON.stringify(Array.isArray(left) ? left : []) === JSON.stringify(Array.isArray(right) ? right : []);
}

function buildRuntimeAuthorizationTicketEvidence(ticket = {}, runtimeState = {}, plan = {}, stage = {}, options = {}) {
  const sourceOrder = plan.sourceOrder || ticket.sourceOrder || [];
  const expectedRunId = runtimeState.runLock?.runId || plan.runId || options.runId || "";
  const ticketRunId = ticket.runId || "";
  const stageItemId = stage.itemId || "";
  const issued = ticket.mode === "real-install-authorization-ticket" && ticket.issued === true;
  const desktopOneClick = ticket.desktopOneClick === true && ticket.authorizationOrigin === REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN;
  const runIdBound = Boolean(ticketRunId && ticketRunId !== "preview-run");
  const runIdMatches = Boolean(!expectedRunId || ticketRunId === expectedRunId);
  const targetCovered = !stageItemId || (Array.isArray(ticket.expandedTargetIds) && ticket.expandedTargetIds.includes(stageItemId));
  const sourceOrderMatches = !sourceOrder.length || sameStringArray(ticket.sourceOrder || [], sourceOrder);
  const freshAfterRunLock = runtimeState.freshEnvironmentCheckAfterRunLock === true;
  const heldAfterRunLock = runtimeState.runLockHeld === true;
  const ticketFreshReady = ticket.freshEnvironmentCheckReady === true;
  const ticketUsableExceptExecutor = issued &&
    ticket.userAuthorized === true &&
    ticket.executorEnabled === true &&
    desktopOneClick &&
    runIdBound &&
    runIdMatches &&
    ticket.expired !== true &&
    ticketFreshReady &&
    targetCovered &&
    sourceOrderMatches &&
    heldAfterRunLock &&
    freshAfterRunLock;
  const ready = ticketUsableExceptExecutor && REAL_INSTALL_EXECUTOR_IMPLEMENTED === true && ticket.canExecute === true;
  const blockers = [
    ...(issued ? [] : ["authorization-ticket-missing"]),
    ...(ticket.userAuthorized === true ? [] : ["user-authorization-missing"]),
    ...(ticket.executorEnabled === true ? [] : ["real-executor-disabled"]),
    ...(desktopOneClick ? [] : ["desktop-one-click-origin-missing"]),
    ...(runIdBound ? [] : ["authorization-run-id-missing"]),
    ...(runIdMatches ? [] : ["authorization-run-id-mismatch"]),
    ...(ticket.expired === true ? ["authorization-ticket-expired"] : []),
    ...(ticketFreshReady ? [] : ["authorization-ticket-fresh-check-missing"]),
    ...(targetCovered ? [] : ["authorization-ticket-target-mismatch"]),
    ...(sourceOrderMatches ? [] : ["authorization-ticket-source-order-mismatch"]),
    ...(heldAfterRunLock ? [] : ["run-lock-not-held"]),
    ...(freshAfterRunLock ? [] : ["fresh-environment-check-missing"]),
    ...(REAL_INSTALL_EXECUTOR_IMPLEMENTED ? [] : ["real-executor-not-implemented"]),
  ];
  return {
    mode: "runtime-authorization-ticket-evidence",
    ready,
    readyExceptExecutor: ticketUsableExceptExecutor,
    runId: ticketRunId,
    expectedRunId,
    ticketId: ticket.ticketId || "",
    origin: ticket.authorizationOrigin || "",
    desktopOneClick: ticket.desktopOneClick === true,
    issued,
    previewOnly: ticket.previewOnly === true,
    userAuthorized: ticket.userAuthorized === true,
    executorEnabled: ticket.executorEnabled === true,
    canExecute: ticket.canExecute === true,
    expired: ticket.expired === true,
    freshEnvironmentCheckReady: ticketFreshReady,
    afterRunLock: heldAfterRunLock,
    afterFreshCheck: freshAfterRunLock,
    requestedTargetIds: ticket.requestedTargetIds || [],
    expandedTargetIds: ticket.expandedTargetIds || [],
    sourceOrder: ticket.sourceOrder || [],
    stageItemId,
    targetCovered,
    sourceOrderMatches,
    blockers,
    ticketBlockers: Array.isArray(ticket.blockers) ? ticket.blockers.map((blocker) => blocker.type || blocker) : [],
  };
}

function buildNpmRuntimeIntegrityEvidence(command = {}, runtimeState = {}, stage = {}) {
  const packageSpec = command.packageSpec || npmPackageSpec(command);
  const registry = command.registry || "";
  const integrity = command.integrity || "";
  const args = Array.isArray(command.args) ? command.args.map((arg) => String(arg)) : [];
  const packageVersionPinned = hasPinnedNpmPackageVersion(packageSpec);
  const packageSpecPinnedInArgs = Boolean(packageSpec) && args.includes(packageSpec);
  const registryArg = registry ? `--registry=${registry}` : "";
  const registryPinned = Boolean(registryArg) && args.includes(registryArg);
  const ready = Boolean(packageSpec) &&
    packageVersionPinned &&
    packageSpecPinnedInArgs &&
    Boolean(registry) &&
    registryPinned &&
    Boolean(integrity) &&
    runtimeState.runLockHeld === true &&
    runtimeState.freshEnvironmentCheckAfterRunLock === true;
  return {
    mode: "runtime-npm-integrity-evidence",
    ready,
    runId: runtimeState.runLock?.runId || "",
    afterRunLock: runtimeState.runLockHeld === true,
    afterFreshCheck: runtimeState.freshEnvironmentCheckAfterRunLock === true,
    package: command.package || "",
    packageVersion: command.packageVersion || "",
    packageSpec,
    registry,
    registryPinned,
    packageSpecPinnedInArgs,
    integrity,
    source: stage.source || "",
    sourcePriority: stage.sourcePriority || "",
    blockers: [
      ...(packageSpec && packageVersionPinned ? [] : ["npm-package-version-not-pinned"]),
      ...(packageSpecPinnedInArgs ? [] : ["npm-package-spec-not-pinned-in-args"]),
      ...(registry ? [] : ["npm-registry-missing"]),
      ...(registryPinned ? [] : ["npm-registry-not-pinned-in-args"]),
      ...(integrity ? [] : ["npm-integrity-missing"]),
      ...(runtimeState.runLockHeld === true ? [] : ["run-lock-not-held"]),
      ...(runtimeState.freshEnvironmentCheckAfterRunLock === true ? [] : ["fresh-environment-check-missing"]),
    ],
  };
}

function buildRuntimePreviousMutationEvidence(stage = {}, runtimeState = {}, handlerResult = {}, options = {}) {
  const stageName = stage.stage || "";
  const result = handlerResult.result || {};
  const ok = handlerResult.ok === true;
  const source = stage.source || "";
  const sourcePriority = stage.sourcePriority || "";
  const readyForVerify = ok && ["install", "npm-install"].includes(stageName);
  return {
    mode: "runtime-previous-mutation-evidence",
    readyForVerify,
    itemId: stage.itemId || "",
    stage: stageName,
    source,
    sourcePriority,
    reason: handlerResult.reason || "",
    resultMode: result.mode || "",
    afterRunLock: runtimeState.runLockHeld === true,
    afterFreshCheck: runtimeState.freshEnvironmentCheckAfterRunLock === true,
    verified: false,
    fixtureOnly: result.fixtureOnly === true,
    controlledOnly: options.controlledPreviousMutationEvidence === true || options.fixtureInstallerExecutionEnabled === true || options.fixtureNpmExecutionEnabled === true,
    blockers: [
      ...(readyForVerify ? [] : ["previous-mutation-not-successful"]),
      ...(runtimeState.runLockHeld === true ? [] : ["run-lock-not-held"]),
      ...(runtimeState.freshEnvironmentCheckAfterRunLock === true ? [] : ["fresh-environment-check-missing"]),
    ],
  };
}

function previousMutationProviderMatchesVerify(stage = {}, evidence = {}) {
  const itemId = stage.itemId || "";
  const providerIds = new Set([
    itemId,
    ...(
      Array.isArray(stage.dependsOn)
        ? stage.dependsOn
        : []
    ),
    ...(
      Array.isArray(stage.bundledProviderIds)
        ? stage.bundledProviderIds
        : []
    ),
  ].filter(Boolean));
  return !itemId || providerIds.has(evidence.itemId || "");
}

function verifyStageRequiresPreviousMutationEvidence(stage = {}) {
  if ((stage.verifyAfterPreviousMutationRequired ?? stage.requiresPreviousMutation) === false) return false;
  if (stage.verifyOnly === true) return false;
  if (stage.installScope === "bundled-with-node") return false;
  if (Array.isArray(stage.bundledProviderIds) && stage.bundledProviderIds.length) return false;
  return true;
}

function previousMutationEvidenceMatchesVerify(stage = {}, runtimeState = {}) {
  if (!verifyStageRequiresPreviousMutationEvidence(stage)) return true;
  const evidence = runtimeState.previousMutationEvidence || {};
  return evidence.readyForVerify === true &&
    previousMutationProviderMatchesVerify(stage, evidence) &&
    evidence.afterRunLock === true &&
    evidence.afterFreshCheck === true;
}

function buildRuntimeFallbackResumeEvidence(stage = {}, runtimeState = {}, handlerResult = {}) {
  const finalization = handlerResult.result?.runner?.finalization || {};
  const resumeHint = finalization.resumeHint || {};
  const result = finalization.result || {};
  const decision = result.decision || {};
  const sourcePriority = stage.sourcePriority || "";
  const source = stage.source || "";
  const action = resumeHint.action || decision.action || "";
  const nextSource = resumeHint.nextSource || "";
  const readyForFallback = handlerResult.ok !== true &&
    finalization.resumeHintWritten === true &&
    sourcePriority === "primary" &&
    action === "try-fallback-source" &&
    nextSource === "fallback";
  return {
    mode: "runtime-fallback-resume-evidence",
    readyForFallback,
    itemId: stage.itemId || "",
    stage: stage.stage || "",
    failedSource: source,
    failedSourcePriority: sourcePriority,
    nextSource,
    action,
    exitCode: result.exitCode ?? resumeHint.exitCode ?? null,
    reason: handlerResult.reason || "",
    resumeHintFile: finalization.files?.resumeHint || "",
    afterRunLock: runtimeState.runLockHeld === true,
    afterFreshCheck: runtimeState.freshEnvironmentCheckAfterRunLock === true,
    blockers: [
      ...(handlerResult.ok !== true ? [] : ["fallback-source-requires-failed-primary"]),
      ...(finalization.resumeHintWritten === true ? [] : ["fallback-resume-hint-missing"]),
      ...(sourcePriority === "primary" ? [] : ["fallback-source-previous-attempt-not-primary"]),
      ...(action === "try-fallback-source" ? [] : ["fallback-action-not-selected"]),
      ...(nextSource === "fallback" ? [] : ["fallback-next-source-not-selected"]),
      ...(runtimeState.runLockHeld === true ? [] : ["run-lock-not-held"]),
      ...(runtimeState.freshEnvironmentCheckAfterRunLock === true ? [] : ["fresh-environment-check-missing"]),
    ],
  };
}

function persistedResumeHintRoots(options = {}) {
  const roots = [];
  const addRoot = (value) => {
    if (Array.isArray(value)) {
      for (const entry of value) addRoot(entry);
      return;
    }
    if (typeof value === "string" && value.trim()) {
      roots.push(resolve(value));
    }
  };

  addRoot(options.resumeHintRoot);
  addRoot(options.resumeHintRoots);
  addRoot(options.commandLogRoot);
  addRoot(options.handlerCommandLogRoot);
  addRoot(options.handlerTransactionRoot);
  addRoot(options.transactionRoot);
  addRoot(options.realTransactionRoot);
  addRoot(options.installLogRoot);

  return [...new Set(roots)];
}

function blockedPersistedFallbackResumeEvidence(stage = {}, runtimeState = {}, patch = {}) {
  return {
    mode: "runtime-fallback-resume-evidence",
    readyForFallback: false,
    persisted: true,
    itemId: patch.itemId || stage.itemId || "",
    stage: patch.stage || stage.stage || "",
    failedSource: patch.failedSource || "",
    failedSourcePriority: patch.failedSourcePriority || "",
    nextSource: patch.nextSource || "",
    action: patch.action || "",
    exitCode: patch.exitCode ?? null,
    reason: patch.reason || "persisted-resume-hint-blocked",
    resumeHintFile: patch.resumeHintFile || "",
    resumeHintMode: patch.resumeHintMode || "",
    afterRunLock: runtimeState.runLockHeld === true,
    afterFreshCheck: runtimeState.freshEnvironmentCheckAfterRunLock === true,
    blockers: [...new Set(patch.blockers || ["fallback-resume-hint-invalid"])],
  };
}

function buildRuntimeFallbackResumeEvidenceFromResumeHint(stage = {}, runtimeState = {}, resumeHint = {}, options = {}) {
  const supportedModes = new Set([
    "guarded-real-command-resume-hint",
    "real-executor-handler-resume-hint",
  ]);
  const mode = resumeHint.mode || "";
  const itemId = resumeHint.itemId || "";
  const failedStage = resumeHint.stage || resumeHint.failedStage || "";
  const failedSource = resumeHint.source || "";
  const failedSourcePriority = resumeHint.sourcePriority || "";
  const action = resumeHint.action || "";
  const nextSource = resumeHint.nextSource || "";
  const resumeHintFile = options.resumeHintFile ? resolve(options.resumeHintFile) : "";
  const sourceOrder = Array.isArray(options.sourceOrder) ? options.sourceOrder : [];
  const primarySourceName = sourceOrder[0] || "domestic";
  const primaryOrDomesticFailure = failedSourcePriority === "primary" &&
    (!failedSource || failedSource === primarySourceName || failedSource === "domestic");
  const expectedRunId = runtimeState.runLock?.runId || options.runId || "";
  const hintRunId = resumeHint.runId || "";
  const runIdMatches = !hintRunId || !expectedRunId || hintRunId === expectedRunId;
  const stageItemId = stage.itemId || "";
  const stageName = stage.stage || "";
  const itemMatches = Boolean(itemId) && (!stageItemId || itemId === stageItemId);
  const stageMatches = Boolean(failedStage) && (!stageName || failedStage === stageName);
  const retryable = resumeHint.retryable === true;
  const resumeFrom = resumeHint.resumeFrom || "";
  const resumeFromInsideRoot = !resumeFrom || !options.resumeHintRoots?.length ||
    options.resumeHintRoots.some((root) => isPathInside(root, resumeFrom));
  const afterRunLock = runtimeState.runLockHeld === true;
  const afterFreshCheck = runtimeState.freshEnvironmentCheckAfterRunLock === true;
  const blockers = [
    ...(supportedModes.has(mode) ? [] : ["fallback-resume-hint-mode-unsupported"]),
    ...(itemMatches ? [] : ["fallback-resume-hint-item-mismatch"]),
    ...(stageMatches ? [] : ["fallback-resume-hint-stage-mismatch"]),
    ...(retryable ? [] : ["fallback-resume-hint-not-retryable"]),
    ...(primaryOrDomesticFailure ? [] : ["fallback-resume-hint-not-primary-domestic-source"]),
    ...(action === "try-fallback-source" ? [] : ["fallback-resume-hint-action-mismatch"]),
    ...(nextSource === "fallback" ? [] : ["fallback-resume-hint-next-source-mismatch"]),
    ...(runIdMatches ? [] : ["fallback-resume-hint-run-id-mismatch"]),
    ...(resumeFromInsideRoot ? [] : ["fallback-resume-hint-resume-from-outside-root"]),
    ...(afterRunLock ? [] : ["fallback-resume-hint-run-lock-not-held"]),
    ...(afterFreshCheck ? [] : ["fallback-resume-hint-stale-fresh-check"]),
  ];
  const readyForFallback = blockers.length === 0;

  return {
    mode: "runtime-fallback-resume-evidence",
    readyForFallback,
    persisted: true,
    itemId,
    stage: failedStage,
    failedSource,
    failedSourcePriority,
    nextSource,
    action,
    exitCode: resumeHint.exitCode ?? null,
    reason: resumeHint.reason || "persisted-resume-hint",
    resumeHintFile,
    resumeHintMode: mode,
    resumeFrom,
    failedAt: resumeHint.failedAt || resumeHint.createdAt || "",
    runId: hintRunId,
    expectedRunId,
    afterRunLock,
    afterFreshCheck,
    blockers,
  };
}

async function collectPersistedResumeHintFiles(root, options = {}, depth = 0, found = []) {
  const maxDepth = Number(options.maxPersistedResumeHintDepth || 6);
  const maxFiles = Number(options.maxPersistedResumeHintFiles || 80);
  if (!root || depth > maxDepth || found.length >= maxFiles) return found;

  let entries = [];
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return found;
  }

  for (const entry of entries) {
    if (found.length >= maxFiles) break;
    const filePath = join(root, entry.name);
    if (entry.isFile() && entry.name === "resume-hint.json") {
      found.push(filePath);
      continue;
    }
    if (entry.isDirectory()) {
      await collectPersistedResumeHintFiles(filePath, options, depth + 1, found);
    }
  }

  return found;
}

async function persistedResumeHintCandidates(options = {}) {
  const roots = persistedResumeHintRoots(options);
  const candidates = [];
  const addCandidate = (value) => {
    if (typeof value === "string" && value.trim()) candidates.push(resolve(value));
  };

  addCandidate(options.resumeHintFile);
  addCandidate(options.persistedResumeHintFile);
  addCandidate(options.persistedFallbackResumeHintFile);

  if (options.scanPersistedResumeHints === true || (options.persistedResumeHintRecoveryEnabled === true && candidates.length === 0)) {
    for (const root of roots) {
      const scanned = await collectPersistedResumeHintFiles(root, options);
      for (const filePath of scanned) candidates.push(resolve(filePath));
    }
  }

  return {
    roots,
    candidates: [...new Set(candidates)],
  };
}

async function restoreRuntimeFallbackResumeEvidenceFromResumeHint(stage = {}, runtimeState = {}, options = {}) {
  const { roots, candidates } = await persistedResumeHintCandidates(options);
  const rootsReady = roots.length > 0;
  if (!candidates.length) {
    return blockedPersistedFallbackResumeEvidence(stage, runtimeState, {
      reason: "persisted-resume-hint-missing",
      blockers: [
        ...(rootsReady ? [] : ["fallback-resume-hint-root-missing"]),
        "fallback-resume-hint-file-missing",
      ],
    });
  }

  let firstBlocked = null;
  for (const candidate of candidates) {
    const resumeHintFile = resolve(candidate);
    const insideRoot = rootsReady && roots.some((root) => isPathInside(root, resumeHintFile));
    if (!insideRoot) {
      const blocked = blockedPersistedFallbackResumeEvidence(stage, runtimeState, {
        reason: "persisted-resume-hint-outside-root",
        resumeHintFile,
        blockers: [
          ...(rootsReady ? [] : ["fallback-resume-hint-root-missing"]),
          "fallback-resume-hint-file-outside-root",
        ],
      });
      firstBlocked = firstBlocked || blocked;
      continue;
    }

    if (!isFile(resumeHintFile)) {
      const blocked = blockedPersistedFallbackResumeEvidence(stage, runtimeState, {
        reason: "persisted-resume-hint-file-missing",
        resumeHintFile,
        blockers: ["fallback-resume-hint-file-missing"],
      });
      firstBlocked = firstBlocked || blocked;
      continue;
    }

    let resumeHint = null;
    try {
      resumeHint = JSON.parse(await readFile(resumeHintFile, "utf8"));
    } catch {
      const blocked = blockedPersistedFallbackResumeEvidence(stage, runtimeState, {
        reason: "persisted-resume-hint-json-invalid",
        resumeHintFile,
        blockers: ["fallback-resume-hint-json-invalid"],
      });
      firstBlocked = firstBlocked || blocked;
      continue;
    }

    const evidence = buildRuntimeFallbackResumeEvidenceFromResumeHint(stage, runtimeState, resumeHint, {
      ...options,
      resumeHintFile,
      resumeHintRoots: roots,
    });
    if (evidence.readyForFallback === true) return evidence;
    firstBlocked = firstBlocked || evidence;
  }

  return firstBlocked || blockedPersistedFallbackResumeEvidence(stage, runtimeState, {
    reason: "persisted-resume-hint-blocked",
    blockers: ["fallback-resume-hint-invalid"],
  });
}

function shouldRestorePersistedFallbackResumeEvidence(stage = {}, runtimeState = {}, options = {}) {
  return (stage.sourcePriority || "") === "fallback" &&
    runtimeState.fallbackResumeEvidence?.readyForFallback !== true &&
    (
      options.persistedResumeHintRecoveryEnabled === true ||
      options.scanPersistedResumeHints === true ||
      Boolean(options.resumeHintFile || options.persistedResumeHintFile || options.persistedFallbackResumeHintFile)
    );
}

async function restorePersistedFallbackResumeEvidenceForStage(stage = {}, runtimeState = {}, options = {}) {
  if (!shouldRestorePersistedFallbackResumeEvidence(stage, runtimeState, options)) {
    return runtimeState.fallbackResumeEvidence || null;
  }

  const restored = await restoreRuntimeFallbackResumeEvidenceFromResumeHint(stage, runtimeState, options);
  if (restored?.readyForFallback === true || runtimeState.fallbackResumeEvidence?.readyForFallback !== true) {
    runtimeState.fallbackResumeEvidence = restored;
  }
  return runtimeState.fallbackResumeEvidence || restored;
}

function fallbackResumeEvidenceMatchesStage(stage = {}, runtimeState = {}) {
  if ((stage.sourcePriority || "") !== "fallback") return true;
  const evidence = runtimeState.fallbackResumeEvidence || {};
  const itemId = stage.itemId || "";
  return evidence.readyForFallback === true &&
    (!itemId || evidence.itemId === itemId) &&
    evidence.afterRunLock === true &&
    evidence.afterFreshCheck === true &&
    evidence.nextSource === "fallback";
}

function updateRealExecutorRuntimeStateFromHandler(runtimeState = {}, stage = {}, handlerResult = {}) {
  const stageName = stage.stage || "";
  const result = handlerResult.result || {};

  if (stageName === "lock" && handlerResult.ok === true && result.acquired === true) {
    runtimeState.runLockHeld = true;
    runtimeState.runLock = result.lock || null;
  }

  if (stageName === "release-lock" && handlerResult.ok === true) {
    runtimeState.runLockHeld = false;
    runtimeState.runLock = null;
  }

  if (stageName === "fresh-check" && handlerResult.ok === true) {
    runtimeState.freshEnvironmentCheckReady = true;
    runtimeState.freshEnvironmentCheck = result;
    runtimeState.freshEnvironmentCheckAfterRunLock = result.afterRunLock === true && runtimeState.runLockHeld === true;
  }

  if (stageName === "download" && handlerResult.ok === true) {
    runtimeState.downloadEvidence = {
      mode: "runtime-download-cache-evidence",
      cached: true,
      runId: runtimeState.runLock?.runId || "",
      afterRunLock: runtimeState.runLockHeld === true,
      afterFreshCheck: runtimeState.freshEnvironmentCheckAfterRunLock === true,
      filePath: result.prepared?.filePath || result.requestPlan?.filePath || "",
      cacheRoot: result.requestPlan?.cacheRoot || "",
      checksum: result.requestPlan?.checksum || result.checksum?.expected || null,
      source: stage.source || "",
      sourcePriority: stage.sourcePriority || "",
      completedAt: result.prepared?.completedAt || new Date().toISOString(),
    };
    if (result.checksum?.ok === true) {
      runtimeState.checksumPassed = true;
      runtimeState.checksumEvidence = {
        mode: "runtime-checksum-evidence",
        passed: true,
        runId: runtimeState.runLock?.runId || "",
        afterRunLock: runtimeState.runLockHeld === true,
        afterFreshCheck: runtimeState.freshEnvironmentCheckAfterRunLock === true,
        filePath: result.checksum.filePath || runtimeState.downloadEvidence.filePath,
        checksum: result.requestPlan?.checksum || null,
        actual: result.checksum.actual || "",
        source: stage.source || "",
        sourcePriority: stage.sourcePriority || "",
        checkedAt: new Date().toISOString(),
      };
    }
  }

  if (stageName === "checksum" && handlerResult.ok === true) {
    runtimeState.checksumPassed = true;
    runtimeState.checksumEvidence = {
      mode: "runtime-checksum-evidence",
      passed: true,
      runId: runtimeState.runLock?.runId || "",
      afterRunLock: runtimeState.runLockHeld === true,
      afterFreshCheck: runtimeState.freshEnvironmentCheckAfterRunLock === true,
      filePath: result.filePath || stage.cache?.filePath || runtimeState.downloadEvidence?.filePath || "",
      checksum: stage.cache?.checksum || null,
      actual: result.actual || "",
      source: stage.source || runtimeState.downloadEvidence?.source || "",
      sourcePriority: stage.sourcePriority || runtimeState.downloadEvidence?.sourcePriority || "",
      checkedAt: new Date().toISOString(),
    };
  }

  if ((stageName === "install" || stageName === "npm-install") && handlerResult.ok === true) {
    runtimeState.previousMutationSucceeded = true;
    runtimeState.previousMutationEvidence = buildRuntimePreviousMutationEvidence(stage, runtimeState, handlerResult);
  }

  if ((stageName === "install" || stageName === "npm-install" || stageName === "verify") && handlerResult.ok !== true) {
    const fallbackEvidence = buildRuntimeFallbackResumeEvidence(stage, runtimeState, handlerResult);
    if (fallbackEvidence.readyForFallback === true || runtimeState.fallbackResumeEvidence?.readyForFallback !== true) {
      runtimeState.fallbackResumeEvidence = fallbackEvidence;
    }
  }

  if (handlerResult.ok !== true &&
    (stage.sourcePriority || "") === "primary" &&
    stage.fallbackTriggerOnFailure === true) {
    runtimeState.fallbackResumeEvidence = {
      mode: "runtime-fallback-resume-evidence",
      readyForFallback: true,
      itemId: stage.itemId || "",
      stage: stageName,
      failedSource: stage.source || "",
      failedSourcePriority: "primary",
      nextSource: "fallback",
      action: "try-fallback-source",
      reason: handlerResult.reason || "primary-source-failed",
      afterRunLock: runtimeState.runLockHeld === true,
      afterFreshCheck: runtimeState.freshEnvironmentCheckAfterRunLock === true,
      blockers: [],
    };
  }

  runtimeState.stageResults = Array.isArray(runtimeState.stageResults) ? runtimeState.stageResults : [];
  runtimeState.stageResults.push({
    sequence: stage.sequence || 0,
    stage: stageName,
    ok: handlerResult.ok === true,
    reason: handlerResult.reason || "",
  });

  return runtimeState;
}

async function runRealInstallExecutorDispatchRuntime(plan = {}, options = {}) {
  const runtimePlan = buildRealInstallExecutorRuntimePlan(plan, options);
  const startedAt = new Date().toISOString();
  const executedStages = [];
  const controlledProbe = options.controlledProbe === true || options.probeHandlers === true;
  const realDispatch = runtimePlan.canDispatch === true && controlledProbe !== true;
  const runtimeState = {
    runLockHeld: options.runLockHeld === true || plan.lockPlan?.acquired === true,
    runLock: plan.lockPlan?.lock || null,
    authorizationTicketEvidence: null,
    freshEnvironmentCheckReady: options.freshEnvironmentCheckReady === true || plan.authorizationTicket?.freshEnvironmentCheckReady === true,
    freshEnvironmentCheckAfterRunLock: false,
    freshEnvironmentCheck: null,
    downloadEvidence: null,
    checksumPassed: options.checksumPassed === true,
    checksumEvidence: null,
    npmIntegrityEvidence: null,
    previousMutationSucceeded: options.previousMutationSucceeded === true,
    previousMutationEvidence: null,
    stageResults: [],
  };
  const skippedAttemptKeys = new Set();
  const verifiedItems = new Set();
  let fatalFailure = null;

  const attemptKeyForStage = (stage = {}) => [
    stage.itemId || "",
    stage.source || "",
    stage.sourcePriority || "",
  ].join("|");

  for (const stage of runtimePlan.stages || []) {
    if (controlledProbe === true || realDispatch === true) {
      const attemptKey = attemptKeyForStage(stage);
      const shouldSkipForFallback = realDispatch === true &&
        stage.itemId &&
        skippedAttemptKeys.has(attemptKey);
      const shouldSkipCompletedFallback = realDispatch === true &&
        stage.itemId &&
        stage.sourcePriority === "fallback" &&
        verifiedItems.has(stage.itemId);
      const shouldSkipAfterFatalFailure = realDispatch === true &&
        fatalFailure &&
        !["completion-check", "release-lock"].includes(stage.stage || "");
      if (shouldSkipForFallback || shouldSkipCompletedFallback || shouldSkipAfterFatalFailure) {
        const runtimeStateBefore = realExecutorRuntimeStateSnapshot(runtimeState);
        const skippedStage = {
          ...stage,
          status: shouldSkipAfterFatalFailure ? "skipped-after-failure" : "skipped",
          ok: true,
          willExecute: false,
          runtimeStateBefore,
          runtimeStateAfter: runtimeStateBefore,
          result: {
            ok: true,
            reason: shouldSkipForFallback
              ? "skipped-failed-primary-attempt-stage"
              : (shouldSkipCompletedFallback ? "skipped-fallback-after-primary-verified" : "skipped-after-fatal-failure"),
            runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(),
          },
        };
        executedStages.push(skippedStage);
        if (typeof options.onStageSkipped === "function") {
          await options.onStageSkipped(skippedStage, { runtimeState });
        }
        continue;
      }

      if (stage.stage === "verify" && (options.controlledPreviousMutationEvidence === true || options.controlledMutationSuccessEvidence === true)) {
        const evidenceStage = {
          ...stage,
          stage: options.previousMutationStage || options.mutationStage || "install",
          itemId: options.previousMutationItemId || stage.itemId || "",
          source: options.previousMutationSource || stage.source || "",
          sourcePriority: options.previousMutationSourcePriority || stage.sourcePriority || "",
        };
        runtimeState.previousMutationEvidence = buildRuntimePreviousMutationEvidence(
          evidenceStage,
          runtimeState,
          {
            ok: options.previousMutationSucceeded !== false,
            reason: options.previousMutationReason || "controlled-previous-mutation-succeeded",
            result: {
              mode: "controlled-previous-mutation-evidence",
            },
          },
          options,
        );
        runtimeState.previousMutationSucceeded = runtimeState.previousMutationEvidence.readyForVerify === true;
      }
      await restorePersistedFallbackResumeEvidenceForStage(stage, runtimeState, {
        ...options,
        sourceOrder: runtimePlan.sourceOrder || plan.sourceOrder || options.sourceOrder || [],
      });
      const runtimeStateBefore = realExecutorRuntimeStateSnapshot(runtimeState);
      if (typeof options.onStageStart === "function") {
        await options.onStageStart(stage, { runtimeStateBefore, runtimeState });
      }
      const handlerContext = {
        plan,
        runtimePlan,
        options: realExecutorRuntimeOptionsForStage(options, runtimeState),
        runtimeState,
        ctx: options.ctx || null,
      };
      let handlerResult = null;
      try {
        handlerResult = await runRealInstallExecutorHandler(stage, handlerContext);
      } catch (error) {
        handlerResult = realExecutorHandlerResult(stage, {
          ok: false,
          status: "handler-threw",
          reason: "real-executor-handler-threw",
          blockers: [errorMessage(error)],
          result: {
            mode: "real-executor-handler-exception",
            stage: stage.stage || "",
            itemId: stage.itemId || "",
            message: errorMessage(error),
          },
          runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(),
          message: "Real executor handler threw; runtime converted it to a failed stage so cleanup and retry state can continue.",
        });
      }
      updateRealExecutorRuntimeStateFromHandler(runtimeState, stage, handlerResult);
      const runtimeStateAfter = realExecutorRuntimeStateSnapshot(runtimeState);
      const executedStage = {
        ...stage,
        status: controlledProbe === true
          ? "handler-probed-fail-closed"
          : (handlerResult.ok === true ? "handler-completed" : "handler-failed"),
        ok: handlerResult.ok === true,
        willExecute: realDispatch === true || handlerResult.willExecute === true,
        runtimeStateBefore,
        runtimeStateAfter,
        result: handlerResult,
      };
      executedStages.push(executedStage);
      if (typeof options.onStageComplete === "function") {
        await options.onStageComplete(executedStage, { runtimeStateBefore, runtimeStateAfter, runtimeState });
      }
      if (realDispatch === true && handlerResult.ok === true && stage.stage === "verify" && stage.itemId) {
        verifiedItems.add(stage.itemId);
      }
      if (realDispatch === true && handlerResult.ok !== true) {
        if ((stage.sourcePriority || "") === "primary" && stage.fallbackTriggerOnFailure === true) {
          skippedAttemptKeys.add(attemptKey);
          continue;
        }
        fatalFailure = fatalFailure || executedStage;
      }
      continue;
    }

    executedStages.push({
      ...stage,
      status: stage.canDispatch ? "not-executed-handler-missing" : "blocked-before-dispatch",
      ok: false,
      willExecute: false,
      result: stage.canDispatch
        ? { ok: false, reason: "handler-not-implemented" }
        : { ok: false, reason: stage.blockedReason || "runtime-blocked" },
    });
    if (stage.canDispatch !== true) break;
  }

  return {
    mode: "real-install-executor-runtime-result",
    ok: realDispatch === true &&
      executedStages.length === (runtimePlan.stages || []).length &&
      executedStages.every((stage) => stage.ok === true),
    status: controlledProbe
      ? "handler-probe-completed"
      : (realDispatch
        ? (executedStages.every((stage) => stage.ok === true) ? "completed" : "failed")
        : "blocked"),
    reason: controlledProbe
      ? "controlled-handler-probe-completed"
      : (realDispatch
        ? (executedStages.every((stage) => stage.ok === true) ? "real-install-runtime-completed" : "real-install-runtime-failed")
        : (runtimePlan.canDispatch ? "handler-not-implemented" : "runtime-dispatch-blocked")),
    runId: runtimePlan.runId,
    startedAt,
    completedAt: new Date().toISOString(),
    canDispatch: runtimePlan.canDispatch === true,
    canExecute: realDispatch,
    willExecute: realDispatch,
    runtimePlan,
    executedStageCount: executedStages.length,
    stages: executedStages,
    runtimeState: realExecutorRuntimeStateSnapshot(runtimeState),
    runtimeGuarantees: {
      willDownload: executedStages.some((stage) => stage.result?.runtimeGuarantees?.willDownload === true),
      willRunInstaller: executedStages.some((stage) => stage.result?.runtimeGuarantees?.willRunInstaller === true),
      willRunNpmInstall: executedStages.some((stage) => stage.result?.runtimeGuarantees?.willRunNpmInstall === true),
      willRepairPath: false,
      willWriteRunLock: executedStages.some((stage) => stage.stage === "lock" && stage.result?.runtimeGuarantees?.willWriteRunLock === true),
      willWriteInstallLogs: executedStages.some((stage) => stage.result?.runtimeGuarantees?.willWriteInstallLogs === true),
      willMutateSystem: executedStages.some((stage) => (
        stage.result?.runtimeGuarantees?.willRunInstaller === true ||
        stage.result?.runtimeGuarantees?.willRunNpmInstall === true ||
        stage.result?.runtimeGuarantees?.willDownload === true
      )),
    },
    message: controlledProbe
      ? "Runtime controlled probe invoked registered handlers in order; handlers remained fail-closed and non-mutating."
      : (realDispatch
        ? "Runtime dispatched registered real executor handlers in order."
        : "Runtime result is fail-closed: real executor handlers are structured but no real system mutation is dispatched."),
  };
}

function buildRealInstallBlockedSnapshot(plan = {}, options = {}) {
  const workOrder = plan.workOrder || buildRealInstallWorkOrder(plan);
  const runnerPlan = plan.runnerPlan || buildRealInstallRunnerPlan({ ...plan, workOrder });
  const transactionPlan = plan.transactionPlan || buildRealInstallTransactionPlan({ ...plan, workOrder, runnerPlan });
  const runnerAudit = plan.runnerAudit || buildRealInstallRunnerAudit({ ...plan, workOrder, runnerPlan, transactionPlan });
  const executorStageAudit = plan.executorStageAudit || buildRealInstallExecutorStageAudit({ ...plan, workOrder, runnerPlan, transactionPlan });
  const executorTranscript = plan.executorTranscript || buildRealInstallExecutorTranscript({ ...plan, workOrder, runnerPlan });
  const executorHandlerMap = plan.executorHandlerMap || buildRealInstallExecutorHandlerMap({ ...plan, executorTranscript });
  const executorDispatchPlan = plan.executorDispatchPlan || buildRealInstallExecutorDispatchPlan({
    ...plan,
    workOrder,
    runnerPlan,
    executorTranscript,
    executorHandlerMap,
  });
  const executorHandlerRegistry = plan.executorHandlerRegistry || buildRealInstallExecutorHandlerRegistry({
    ...plan,
    executorTranscript,
    executorHandlerMap,
    executorDispatchPlan,
  });
  const executorRuntimePlan = plan.executorRuntimePlan || buildRealInstallExecutorRuntimePlan({
    ...plan,
    workOrder,
    runnerPlan,
    executorTranscript,
    executorHandlerMap,
    executorDispatchPlan,
    executorHandlerRegistry,
  });
  const commandExecutionBoundaryPlan = plan.commandExecutionBoundaryPlan || buildRealCommandExecutionBoundaryPlan({
    ...plan,
    workOrder,
    runnerPlan,
    transactionPlan,
    executorStageAudit,
  });
  const commandRunnerPreflightPlan = plan.commandRunnerPreflightPlan || buildGuardedRealCommandRunnerPreflightPlan({
    ...plan,
    workOrder,
    runnerPlan,
    transactionPlan,
    executorStageAudit,
    commandExecutionBoundaryPlan,
  }, {
    commandLogRoot: join(String(plan.cacheRoot || "env/cache"), "command-logs"),
    runId: options.runId || plan.runId || "preview-run",
    commandLogPreparationEnabled: plan.commandLogPreparationEnabled === true,
  });
  const commandLogPreparationPlan = plan.commandLogPreparationPlan || buildGuardedRealCommandLogPreparationPlan(
    commandRunnerPreflightPlan,
    {
      commandLogPreparationEnabled: plan.commandLogPreparationEnabled === true,
    },
  );
  const commandSpawnGatePlan = plan.commandSpawnGatePlan || buildGuardedRealCommandSpawnGatePlan({
    ...plan,
    commandLogPreparationPlan,
  });
  const gateBlockers = plan.gate?.blockers || runnerAudit.gates?.blockers || [];
  const blockedStageCount = runnerAudit.summary?.blockedStageCount ?? runnerPlan.stageCount ?? 0;
  const reason = gateBlockers.some((blocker) => blocker.type === "real-executor-not-implemented")
    ? "real-executor-not-implemented"
    : (gateBlockers[0]?.type || "real-install-blocked");

  const items = (runnerPlan.items || []).map((item) => ({
    itemId: item.itemId || "",
    name: item.name || item.itemId || "",
    order: item.order || 0,
    status: "blocked-before-start",
    canExecute: false,
    willExecute: false,
    runAfter: item.runAfter || "",
    attempts: (item.attempts || []).map((attempt) => ({
      id: attempt.id || "",
      source: attempt.source || "",
      sourceName: attempt.sourceName || "",
      sourcePriority: attempt.sourcePriority || "",
      runAfter: attempt.runAfter || "",
      status: "blocked-before-start",
      canExecute: false,
      willExecute: false,
      blockers: attempt.blockers || [],
      stages: (attempt.stages || []).map((stage) => ({
        name: stage.name || "",
        label: stage.label || stage.name || "",
        ready: stage.ready === true,
        status: stage.status || "blocked",
        canExecute: false,
        willExecute: false,
        issues: stage.issues || [],
        exitCodePolicy: stage.exitCodePolicy || null,
        decisionPlan: stage.decisionPlan || null,
      })),
    })),
  }));

  return {
    mode: "real-install-blocked-snapshot",
    status: "blocked-before-start",
    realInstallBlocked: true,
    reason,
    blockedAt: new Date().toISOString(),
    runId: options.runId || plan.runId || "",
    canExecute: false,
    willExecute: false,
    requestedTargetIds: plan.requestedTargetIds || [],
    expandedTargetIds: plan.expandedTargetIds || [],
    dependencyTargetIds: plan.dependencyTargetIds || [],
    summary: {
      itemCount: runnerPlan.itemCount || items.length,
      attemptCount: runnerPlan.attemptCount || items.reduce((total, item) => total + item.attempts.length, 0),
      stageCount: runnerPlan.stageCount || 0,
      blockedStageCount,
      gateBlockerCount: gateBlockers.length,
      readyButGatedStageCount: runnerAudit.summary?.readyButGatedStageCount || 0,
      notReadyStageCount: runnerAudit.summary?.notReadyStageCount || 0,
      executorAuditFailedCheckCount: executorStageAudit.summary?.failedCheckCount || 0,
      executorAuditMutationStageCount: executorStageAudit.summary?.mutationStageCount || 0,
      executorTranscriptStageCount: executorTranscript.stageCount || 0,
      executorDispatchStageCount: executorDispatchPlan.summary?.dispatchStageCount || 0,
      executorDispatchMissingHandlerStageCount: executorDispatchPlan.summary?.missingHandlerStageCount || 0,
      executorHandlerRegistryStageCount: executorHandlerRegistry.handlerStages?.length || 0,
      executorHandlerRegistryMissingStageCount: executorHandlerRegistry.missingRegisteredStages?.length || 0,
      executorRuntimeStageCount: executorRuntimePlan.summary?.dispatchStageCount || 0,
      executorRuntimeBlockedStageCount: executorRuntimePlan.summary?.blockedStageCount || 0,
      commandBoundaryRowCount: commandExecutionBoundaryPlan.summary?.rowCount || 0,
      commandBoundaryFailedGateCount: commandExecutionBoundaryPlan.summary?.failedGateCount || 0,
      commandRunnerPreflightRowCount: commandRunnerPreflightPlan.summary?.rowCount || 0,
      commandRunnerPreflightBlockerCount: commandRunnerPreflightPlan.summary?.blockerCount || 0,
      commandLogPreparationRowCount: commandLogPreparationPlan.summary?.rowCount || 0,
      commandLogPreparationReadyRowCount: commandLogPreparationPlan.summary?.readyRowCount || 0,
      commandLogPreparationBlockerCount: commandLogPreparationPlan.summary?.blockerCount || 0,
      commandSpawnGateRowCount: commandSpawnGatePlan.summary?.rowCount || 0,
      commandSpawnGateBlockerCount: commandSpawnGatePlan.summary?.blockerCount || 0,
    },
    gates: {
      realInstallEnabled: plan.realInstallEnabled === true,
      readyForRealInstall: plan.readyForRealInstall === true,
      executorImplemented: plan.executor?.implemented === true,
      executorEnabled: plan.executor?.enabled === true,
      userAuthorized: plan.executor?.userAuthorized === true,
      authorizationTicketIssued: plan.authorizationTicket?.issued === true,
      blockers: gateBlockers,
    },
    authorizationTicket: plan.authorizationTicket || null,
    sourcePolicy: runnerAudit.sourcePolicy || {
      sourceOrder: runnerPlan.sourceOrder || [],
      domesticFirst: false,
      fallbackAfterFailureOnly: false,
      fallbackItems: [],
    },
    guarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    resume: {
      resumable: false,
      state: "blocked-before-start",
      reason: "真实安装尚未开始；必须先实现真实执行器、获得用户授权，并保持所有安全闸门通过。",
      retryAfter: [
        "real executor implemented",
        "user authorized",
        "executor enabled",
        "manifest gate passed",
      ],
    },
    transaction: {
      planned: true,
      willWrite: false,
      transactionRoot: transactionPlan.transactionRoot || "",
      itemCount: transactionPlan.itemCount || 0,
      stageCount: transactionPlan.stageCount || 0,
      rollbackPlanned: true,
      rollbackWillExecute: false,
    },
    executorStageAudit,
    executorTranscript,
    executorHandlerMap,
    executorDispatchPlan,
    executorHandlerRegistry,
    executorRuntimePlan,
    commandExecutionBoundaryPlan,
    commandRunnerPreflightPlan,
    commandLogPreparationPlan,
    commandSpawnGatePlan,
    items,
    nextRequiredWork: runnerAudit.nextRequiredWork || [],
    message: "真实安装被安全阻止，尚未开始任何下载、安装器、npm、PATH 或系统环境修改。",
  };
}

function realInstallOperationForSource(item, sourceName, source = {}, manifest = {}) {
  const timeoutMs = source.timeoutMs || manifest.defaults?.installTimeoutMs || 900000;
  const base = {
    source: sourceName,
    sourceName: source.source || sourceName,
    type: source.type || "unsupported",
    timeoutMs,
    verify: item.verify || {},
  };

  if (source.type === "download") {
    return {
      ...base,
      stages: ["download", "checksum", "install", "verify"],
      download: {
        url: source.directUrl || "",
        fileName: source.fileName || "",
        checksum: source.checksum || {},
      },
      installer: {
        type: source.installer?.type || "",
        args: Array.isArray(source.installer?.args) ? source.installer.args : [],
      },
    };
  }

  if (source.type === "npm") {
    return {
      ...base,
      stages: ["npm-install", "verify"],
      command: "npm",
      args: ["install", "-g", npmPackageSpec(source), `--registry=${source.registry}`].filter(Boolean),
      package: source.package || "",
      packageVersion: source.packageVersion || "",
      registry: source.registry || "",
      integrity: source.integrity || "",
    };
  }

  if (source.type === "bundled-with-node") {
    return {
      ...base,
      timeoutMs: source.timeoutMs || manifest.defaults?.verifyTimeoutMs || 30000,
      stages: ["verify"],
      verifyOnly: true,
      bundledProviderIds: bundledInstallProviderIds(item),
      verifyAfterPreviousMutationRequired: false,
    };
  }

  return {
    ...base,
    stages: ["blocked"],
  };
}

function buildInstallPreflight(manifest, results = [], targetIds = []) {
  const requestedTargetIds = Array.isArray(targetIds)
    ? [...new Set(targetIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))]
    : [];
  const expandedTargetIds = expandTargetIdsWithDependencies(manifest, requestedTargetIds);
  const requestedSet = new Set(requestedTargetIds);
  const dependencyTargetIds = requestedTargetIds.length
    ? expandedTargetIds.filter((id) => !requestedSet.has(id))
    : [];
  const expandedSet = new Set(expandedTargetIds);
  const resultMap = new Map(results.map((item) => [item.id, item]));
  const selectedItems = (manifest.items || []).filter((item) => expandedSet.has(item.id));
  const providerRepairIds = new Set();
  const itemById = new Map((manifest.items || []).map((item) => [item.id, item]));
  for (const item of selectedItems) {
    const current = resultMap.get(item.id) || {};
    if (current.state !== "passed") {
      for (const providerId of bundledInstallProviderIds(item)) {
        if (expandedSet.has(providerId)) providerRepairIds.add(providerId);
      }
    }
  }
  const items = selectedItems.map((item) => {
    const current = resultMap.get(item.id) || {};
    const providerRepairRequired = providerRepairIds.has(item.id);
    const alreadyReady = current.state === "passed" && providerRepairRequired !== true;
    const plan = installPlanForItem(manifest, item);
    return {
      id: item.id,
      name: item.name,
      order: item.order,
      required: item.required !== false,
      currentState: current.state || "unknown",
      currentDetail: current.detail || "",
      action: alreadyReady ? "skip" : "install",
      providerRepairRequired,
      repairProviderFor: providerRepairRequired
        ? selectedItems
            .filter((candidate) => bundledInstallProviderIds(candidate).includes(item.id))
            .map((candidate) => candidate.id)
        : [],
      installScope: item.installScope || "",
      requiresAdmin: item.requiresAdmin ?? "",
      dependsOn: item.dependsOn || [],
      source: plan.source,
      fallbackSource: plan.fallbackSource,
      sourceAttempts: plan.sourceAttempts,
      readyForRealInstall: plan.validation.readyForRealInstall,
      missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
      recovery: plan.recovery,
    };
  });
  const installItems = items.filter((item) => item.action === "install");
  const skippedItems = items.filter((item) => item.action === "skip");
  const readiness = validateManifestForRealInstall(manifest);
  return {
    manifestVersion: manifest.version,
    schemaVersion: manifest.schemaVersion || "",
    requestedTargetIds,
    expandedTargetIds,
    dependencyTargetIds,
    realInstallEnabled: manifest.realInstallEnabled === true,
    readyForRealInstall: readiness.readyForRealInstall,
    readiness,
    summary: {
      total: items.length,
      installCount: installItems.length,
      skipCount: skippedItems.length,
      dependencyCount: dependencyTargetIds.length,
      blockingRealInstallCount: items.filter((item) => item.required && !item.readyForRealInstall).length,
    },
    items,
  };
}

function buildInstallCapabilities(manifest = {}, options = {}) {
  const validation = validateManifestForRealInstall(manifest);
  const authorizationTicket = buildRealInstallAuthorizationTicket(manifest, [], {});
  const executionGate = buildRealInstallExecutionGate(manifest, { authorizationTicket });
  const realExecutorFlipChecklist = buildRealExecutorFlipChecklist(manifest, {
    root: options.root || process.env.AI_TOOLBOX_APP_ROOT || join(__dirname, ".."),
  });
  const installerExecution = buildInstallerExecutionContract();
  const npmExecution = buildNpmExecutionContract();
  const pathRepair = buildPathRepairContract();
  const transactionLogging = buildTransactionLogContract();
  const commandExecutionBoundary = buildRealCommandExecutionBoundaryContract();
  const commandRunnerPreflight = buildGuardedRealCommandRunnerPreflightPlan({
    runId: "capability-preview",
    commandExecutionBoundaryPlan: {
      rows: [],
      gateBlockers: [],
    },
    executor: realInstallExecutorState(),
    authorizationTicket,
  });
  const commandLogPreparation = buildGuardedRealCommandLogPreparationPlan(commandRunnerPreflight);
  const commandSpawnGate = buildGuardedRealCommandSpawnGatePlan(commandLogPreparation);
  return {
    mode: "install-capabilities",
    defaultMode: "dry-run",
    generatedAt: new Date().toISOString(),
    dryRun: {
      enabled: true,
      requestPayload: {},
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willMutateSystem: false,
      description: "Default one-click install mode for normal desktop UI until explicit authorization exists.",
    },
    downloadOnly: {
      implemented: REAL_HTTP_DOWNLOAD_IMPLEMENTED,
      enabled: false,
      requestPayload: { mode: "download-only" },
      requiresExplicitDownloadEnabled: true,
      externalNetworkEnabled: false,
      loopbackFixtureOnlyByDefault: true,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willMutateSystem: false,
      description: "Download-to-cache and sha256 verification are implemented, but normal UI must not use them unless an explicit guarded stage enables them.",
    },
    installerExecution,
    npmExecution,
    pathRepair,
    transactionLogging,
    commandExecutionBoundary,
    commandRunnerPreflight,
    commandLogPreparation,
    commandSpawnGate,
    realExecutorFlipChecklist,
    executorStageAudit: {
      mode: "real-install-executor-stage-audit",
      implemented: true,
      canExecute: false,
      willExecute: false,
      stageChecks: [
        "real-install-enabled",
        "manifest-ready",
        "executor-implemented",
        "executor-enabled",
        "user-authorized",
        "authorization-ticket-executable",
        "fresh-env-check",
        "source-policy",
        "checksum-passed-before-install",
        "post-install-verify",
      ],
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
        willWriteInstallLogs: false,
        willMutateSystem: false,
      },
      description: "Every future real install stage must pass this non-executing audit before the executor can touch the computer.",
    },
    realInstallRunLock: {
      mode: "real-install-run-lock-plan",
      implemented: true,
      canAcquire: false,
      willAcquire: false,
      lockScope: "single-env-install-run",
      activeStates: ["queued", "running"],
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
        willWriteInstallLogs: false,
        willMutateSystem: false,
      },
      description: "Future real install runs must acquire a single-run lock before any cache write, installer, npm, PATH, log, or snapshot mutation.",
    },
    executorTranscript: {
      mode: "real-install-executor-transcript",
      implemented: true,
      canExecute: false,
      willExecute: false,
      stageOrder: ["lock", "fresh-check", "download", "checksum", "install|npm-install", "verify", "completion-check", "release-lock"],
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
        willWriteInstallLogs: false,
        willMutateSystem: false,
      },
      description: "Future real executor stages are linearized into a non-executing transcript before implementation.",
    },
    executorDispatch: {
      mode: "real-install-executor-dispatch-plan",
      implemented: true,
      canDispatch: false,
      canExecute: false,
      willExecute: false,
      handlerStages: ["lock", "fresh-check", "download", "checksum", "install", "npm-install", "verify", "completion-check", "release-lock"],
      requiredHandlers: [
        "acquireRealInstallRunLockHandler",
        "runFreshEnvironmentCheckHandler",
        "downloadInstallerToCacheHandler",
        "verifyCachedInstallerChecksumHandler",
        "runSilentInstallerHandler",
        "runNpmGlobalInstallHandler",
        "runPostInstallVerifyHandler",
        "runCompletionEnvironmentCheckHandler",
        "releaseRealInstallRunLockHandler",
      ],
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
        willWriteInstallLogs: false,
        willMutateSystem: false,
      },
      description: "Transcript stages are mapped to guarded executor handler names; runtime dispatch stays closed until desktop one-click gates are satisfied.",
    },
    executorHandlerRegistry: buildRealInstallExecutorHandlerRegistry({ runId: "capability-preview" }),
    executorRuntime: {
      mode: "real-install-executor-runtime-plan",
      implemented: true,
      canDispatch: false,
      canExecute: false,
      willExecute: false,
      stageOrder: ["lock", "fresh-check", "download", "checksum", "install|npm-install", "verify", "completion-check", "release-lock"],
      runtimeGuarantees: {
        willDownload: false,
        willRunInstaller: false,
        willRunNpmInstall: false,
        willRepairPath: false,
        willWriteInstallLogs: false,
        willMutateSystem: false,
      },
      description: "Real executor runtime skeleton exists and fails closed before dispatch until guarded handlers are implemented and enabled.",
    },
    fixtureRunLock: {
      mode: "fixture-run-lock-contract",
      fixtureOnly: true,
      implemented: true,
      enabledByDefault: false,
      requiresExplicitEnablement: true,
      canMutateSystem: false,
      allowedStages: ["plan", "acquire", "reject-duplicate", "release", "recover-stale"],
      description: "Fixture run lock proves single-run behavior in a local runtime directory without running real installers or changing the computer.",
    },
    stageDecisionPolicy: buildRealInstallStageDecisionPlan(buildInstallerExitCodePolicy("msi"), {
      sourcePriority: "primary",
      hasFallbackSource: true,
    }),
    authorizationTicket,
    realInstall: {
      implemented: REAL_INSTALL_EXECUTOR_IMPLEMENTED,
      enabled: false,
      realInstallEnabled: manifest.realInstallEnabled === true,
      readyForRealInstall: validation.readyForRealInstall === true,
      executorImplemented: executionGate.executorImplemented === true,
      requestPayload: { realInstall: true },
      blockers: executionGate.blockers || [],
      authorizationTicket,
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willMutateSystem: false,
      description: "Real installation remains blocked until manifest, user authorization, and executor gates all pass.",
    },
  };
}

function cacheRootForRealInstallPlan(manifest = {}, options = {}) {
  return resolve(options.cacheRoot || manifest.defaults?.cacheDir || "env/cache");
}

function buildRealInstallExecutionPlan(manifest, results = [], targetIds = [], options = {}) {
  const preflight = buildInstallPreflight(manifest, results, targetIds);
  const authorizationTicket = buildRealInstallAuthorizationTicket(manifest, targetIds, options);
  const executionOptions = { ...options, targetIds, authorizationTicket };
  const gate = buildRealInstallExecutionGate(manifest, executionOptions);
  const cacheRoot = cacheRootForRealInstallPlan(manifest, options);
  const itemById = new Map((manifest.items || []).map((item) => [item.id, item]));
  const steps = preflight.items
    .filter((item) => item.action === "install")
    .map((preflightItem) => {
      const item = itemById.get(preflightItem.id) || preflightItem;
      const plan = installPlanForItem(manifest, item);
      const attempts = plan.sourceAttempts.map((attempt) => {
        const sourceConfig = installSourceForName(item, attempt.source);
        const operation = realInstallOperationForSource(item, attempt.source, sourceConfig, manifest);
        const cachePlan = buildDownloadCachePlan(operation, cacheRoot);
        const commandPlan = installerCommandForOperation(
          operation,
          cachePlan.filePath || sourceConfig.fileName || sourceConfig.installerFileName || "",
        );
        return {
          ...attempt,
          operation: {
            ...operation,
            cachePlan,
          },
          commandPlan,
          stagePlan: buildRealInstallStagePlan(operation, commandPlan, cachePlan),
        };
      });
      return {
        id: item.id,
        name: item.name,
        order: item.order,
        dependsOn: item.dependsOn || [],
        installScope: item.installScope || "",
        requiresAdmin: item.requiresAdmin ?? "",
        providerRepairRequired: preflightItem.providerRepairRequired === true,
        repairProviderFor: preflightItem.repairProviderFor || [],
        recovery: item.recovery || {},
        verify: item.verify || {},
        readyForRealInstall: plan.validation.readyForRealInstall,
        missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
        attempts,
      };
    });

  const result = {
    mode: "real-install-plan",
    runId: options.runId || "",
    willExecute: gate.allowed,
    commandLogPreparationEnabled: executionOptions.commandLogPreparationEnabled === true,
    realInstallEnabled: gate.realInstallEnabled,
    readyForRealInstall: gate.readyForRealInstall,
    allowed: gate.allowed,
    executor: realInstallExecutorState(executionOptions),
    authorizationTicket,
    sourceOrder: [manifest.defaultSource || "domestic", manifest.fallbackSource || "global"],
    cacheRoot,
    requestedTargetIds: preflight.requestedTargetIds,
    expandedTargetIds: preflight.expandedTargetIds,
    dependencyTargetIds: preflight.dependencyTargetIds,
    summary: {
      ...preflight.summary,
      executableStepCount: steps.length,
    },
    gate,
    steps,
    message: gate.allowed
      ? "真实安装执行条件已满足。"
      : gate.message,
  };
  result.workOrder = buildRealInstallWorkOrder(result);
  result.fallbackPlan = buildRealInstallFallbackPlan(result);
  result.runnerPlan = buildRealInstallRunnerPlan(result);
  result.transactionPlan = buildRealInstallTransactionPlan(result);
  result.runnerAudit = buildRealInstallRunnerAudit(result);
  result.executorStageAudit = buildRealInstallExecutorStageAudit(result);
  result.lockPlan = buildRealInstallRunLockPlan(result, { runId: result.runId || "preview-run" });
  result.executorTranscript = buildRealInstallExecutorTranscript(result);
  result.executorHandlerMap = buildRealInstallExecutorHandlerMap(result);
  result.executorDispatchPlan = buildRealInstallExecutorDispatchPlan(result);
  result.executorHandlerRegistry = buildRealInstallExecutorHandlerRegistry(result);
  result.executorRuntimePlan = buildRealInstallExecutorRuntimePlan(result, executionOptions);
  result.commandExecutionBoundaryPlan = buildRealCommandExecutionBoundaryPlan(result);
  result.commandRunnerPreflightPlan = buildGuardedRealCommandRunnerPreflightPlan(result, {
    commandLogRoot: join(result.cacheRoot || "env/cache", "command-logs"),
    runId: result.runId || "preview-run",
    commandLogPreparationEnabled: result.commandLogPreparationEnabled === true,
  });
  result.commandLogPreparationPlan = buildGuardedRealCommandLogPreparationPlan(
    result.commandRunnerPreflightPlan,
    {
      commandLogPreparationEnabled: result.commandLogPreparationEnabled === true,
    },
  );
  result.commandSpawnGatePlan = buildGuardedRealCommandSpawnGatePlan(result, executionOptions);
  if (options.skipFlipChecklist !== true) {
    result.realExecutorFlipChecklist = buildRealExecutorFlipChecklist(manifest, {
      ...executionOptions,
      results,
      targetIds,
      root: options.root || process.env.AI_TOOLBOX_APP_ROOT || join(__dirname, ".."),
    });
  }
  return result;
}

function buildRealInstallRunLockPlan(plan = {}, options = {}) {
  const runId = options.runId || plan.runId || "preview-run";
  const transactionRoot = resolve(options.transactionRoot || plan.transactionPlan?.transactionRoot ||
    join(String(plan.cacheRoot || "env/cache"), "transactions", runId));
  const lockRoot = resolve(options.lockRoot || options.realRunLockRoot || join(transactionRoot, ".."));
  const globalLockFile = resolve(lockRoot, options.globalLockFile || "real-install.run.lock");
  const transactionLockFile = resolve(options.transactionLockFile || join(transactionRoot, "run.lock"));
  const ttlMs = Number(options.ttlMs || options.realRunLockTtlMs || 30 * 60 * 1000);
  const enabled = options.controlledRealRunLockEnabled === true || options.realRunLockEnabled === true;
  const gateBlockers = (plan.gate?.blockers || []).map((blocker) => blocker.type || "real-install-blocked");
  const localBlockers = [
    ...(enabled ? [] : ["real-run-lock-disabled"]),
    ...(runId && runId !== "preview-run" ? [] : ["real-run-lock-run-id-missing"]),
    ...(isPathInside(lockRoot, globalLockFile) ? [] : ["real-run-lock-file-outside-root"]),
    ...(isPathInside(lockRoot, transactionLockFile) ? [] : ["real-run-lock-transaction-file-outside-root"]),
    ...(Number.isFinite(ttlMs) && ttlMs >= 1000 && ttlMs <= 24 * 60 * 60 * 1000 ? [] : ["real-run-lock-ttl-invalid"]),
  ];
  const blockers = [...localBlockers, ...gateBlockers];
  const canAcquire = enabled && localBlockers.length === 0;
  return {
    mode: "real-install-run-lock-plan",
    runId,
    status: canAcquire ? "ready-to-acquire" : "blocked-before-acquire",
    canAcquire,
    willAcquire: canAcquire,
    acquired: false,
    enabled,
    lockFile: globalLockFile,
    globalLockFile,
    transactionLockFile,
    lockRoot,
    transactionRoot,
    ttlMs: Number.isFinite(ttlMs) ? ttlMs : 30 * 60 * 1000,
    staleAfterMs: Number.isFinite(ttlMs) ? ttlMs : 30 * 60 * 1000,
    snapshotPath: options.snapshotPath || "",
    activeStates: ["queued", "running"],
    lockScope: "single-env-install-run",
    protects: [
      "download cache writes",
      "installer execution",
      "npm global install",
      "PATH repair",
      "transaction logs and snapshots",
    ],
    localBlockers,
    gateBlockers,
    blockers,
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willWriteRunLock: canAcquire,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    message: canAcquire
      ? "Controlled real run lock can be acquired inside the runtime lock root; no installer, npm, PATH, or system mutation is allowed."
      : "Run lock is planned but not acquired because the real install executor or lock gate is blocked before start.",
  };
}

async function readRealInstallRunLock(lockFile) {
  try {
    return JSON.parse(await readFile(lockFile, "utf8"));
  } catch {
    return null;
  }
}

function realInstallRunLockExpired(lockPayload = {}, nowMs = Date.now()) {
  const acquiredAtMs = Date.parse(lockPayload.acquiredAt || "");
  const ttlMs = Number(lockPayload.ttlMs || 0);
  return Number.isFinite(acquiredAtMs) && Number.isFinite(ttlMs) && ttlMs > 0
    ? nowMs - acquiredAtMs > ttlMs
    : false;
}

async function acquireRealInstallRunLock(lock = {}, options = {}) {
  const plan = buildRealInstallRunLockPlan(lock.plan || lock, options);
  if (!plan.canAcquire) {
    return {
      ok: false,
      reason: plan.blockers[0] || "real-run-lock-blocked",
      willAcquire: false,
      acquired: false,
      plan,
      existing: null,
    };
  }

  await mkdir(resolve(plan.lockFile, ".."), { recursive: true });
  await mkdir(resolve(plan.transactionLockFile, ".."), { recursive: true });
  const now = new Date().toISOString();
  const payload = {
    mode: "real-install-run-lock",
    runId: plan.runId || randomUUID(),
    owner: options.owner || lock.owner || "desktop-env-one-click",
    acquiredAt: now,
    updatedAt: now,
    ttlMs: plan.ttlMs,
    lockFile: plan.lockFile,
    globalLockFile: plan.globalLockFile,
    transactionLockFile: plan.transactionLockFile,
    lockScope: plan.lockScope,
    controlledOnly: true,
    willMutateSystem: false,
  };

  try {
    const handle = await open(plan.lockFile, "wx");
    try {
      await handle.writeFile(`${JSON.stringify(payload, null, 2)}\n`, "utf8");
    } finally {
      await handle.close();
    }
    await writeJsonFile(plan.transactionLockFile, {
      ...payload,
      mode: "real-install-transaction-run-lock",
    });
    return {
      ok: true,
      reason: "real-run-lock-acquired",
      willAcquire: true,
      acquired: true,
      plan: {
        ...plan,
        acquired: true,
      },
      lock: payload,
      existing: null,
      runtimeGuarantees: realExecutorHandlerRuntimeGuarantees({
        willWriteRunLock: true,
      }),
    };
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    const existing = await readRealInstallRunLock(plan.lockFile);
    if (existing && realInstallRunLockExpired(existing, options.nowMs || Date.now())) {
      await unlink(plan.lockFile).catch(() => {});
      await unlink(plan.transactionLockFile).catch(() => {});
      const retry = await acquireRealInstallRunLock(lock, {
        ...options,
        recoveredStaleLock: true,
      });
      return {
        ...retry,
        reason: retry.ok ? "stale-real-run-lock-recovered" : retry.reason,
        recoveredStaleLock: retry.ok === true,
        staleLock: existing,
      };
    }
    return {
      ok: false,
      reason: "real-run-lock-already-held",
      willAcquire: false,
      acquired: false,
      plan,
      existing,
      runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(),
    };
  }
}

async function releaseRealInstallRunLock(lock = {}, options = {}) {
  if (options.controlledRealRunLockEnabled !== true && options.realRunLockEnabled !== true) {
    const plan = buildRealInstallRunLockPlan(lock.plan || lock, options);
    return {
      ok: false,
      reason: "real-run-lock-release-disabled",
      willRelease: false,
      released: false,
      plan,
      existing: null,
      runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(),
    };
  }

  const plan = buildRealInstallRunLockPlan(lock.plan || lock, {
    ...options,
    controlledRealRunLockEnabled: options.controlledRealRunLockEnabled === true || options.realRunLockEnabled === true,
  });
  if (!plan.lockRoot || !isPathInside(plan.lockRoot, plan.lockFile)) {
    return {
      ok: false,
      reason: "real-run-lock-file-outside-root",
      willRelease: false,
      released: false,
      plan,
    };
  }
  if (!isPathInside(plan.lockRoot, plan.transactionLockFile)) {
    return {
      ok: false,
      reason: "real-run-lock-transaction-file-outside-root",
      willRelease: false,
      released: false,
      plan,
    };
  }

  const existing = await readRealInstallRunLock(plan.lockFile);
  if (!existing) {
    await unlink(plan.transactionLockFile).catch(() => {});
    return {
      ok: true,
      reason: "real-run-lock-not-present",
      willRelease: false,
      released: false,
      plan,
      existing: null,
      runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(),
    };
  }

  if (lock.runId && existing.runId && lock.runId !== existing.runId && options.force !== true) {
    return {
      ok: false,
      reason: "real-run-lock-owned-by-another-run",
      willRelease: false,
      released: false,
      plan,
      existing,
      runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(),
    };
  }

  await unlink(plan.lockFile);
  await unlink(plan.transactionLockFile).catch(() => {});
  return {
    ok: true,
    reason: "real-run-lock-released",
    willRelease: true,
    released: true,
    plan,
    existing,
    runtimeGuarantees: realExecutorHandlerRuntimeGuarantees(),
  };
}

function buildRealInstallAdmission(manifest = {}, results = [], targetIds = [], options = {}) {
  const runId = options.runId || "admission-preview-run";
  const plan = options.plan || buildRealInstallExecutionPlan(manifest, results, targetIds, {
    ...options,
    runId,
    freshEnvironmentCheckReady: options.freshEnvironmentCheckReady === true,
  });
  const preflight = buildInstallPreflight(manifest, results, targetIds);
  const lockPlan = plan.lockPlan || buildRealInstallRunLockPlan(plan, { runId });
  const blockedSnapshot = options.includeBlockedSnapshot === false
    ? null
    : buildRealInstallBlockedSnapshot(plan, { runId });
  const checklist = plan.realExecutorFlipChecklist || buildRealExecutorFlipChecklist(manifest, {
    ...options,
    results,
    targetIds,
    runId,
  });
  const installQueue = (preflight.items || []).filter((item) => item.action === "install");
  const skipQueue = (preflight.items || []).filter((item) => item.action === "skip");
  const gateBlockers = (plan.gate?.blockers || []).map((blocker) => blocker.type || "real-install-blocked");
  const checklistBlockers = checklist.blockers || [];
  const blockers = [...new Set([...gateBlockers, ...checklistBlockers])];
  const freshCheckSummary = summarizeCheckResults(results, manifest.items || []);
  const canStart = plan.allowed === true &&
    checklist.canFlipExecutorConstant === true &&
    lockPlan.acquired === true &&
    preflight.realInstallEnabled === true;

  return {
    mode: "real-install-admission",
    status: canStart ? "ready-to-start" : "blocked-before-start",
    runId,
    canStart,
    willExecute: false,
    willDownload: false,
    willRunInstaller: false,
    willRunNpmInstall: false,
    willRepairPath: false,
    willMutateSystem: false,
    requestedTargetIds: preflight.requestedTargetIds,
    expandedTargetIds: preflight.expandedTargetIds,
    dependencyTargetIds: preflight.dependencyTargetIds,
    sourceOrder: plan.sourceOrder || [manifest.defaultSource || "domestic", manifest.fallbackSource || "global"],
    sourcePolicy: plan.runnerAudit?.sourcePolicy || {
      sourceOrder: plan.sourceOrder || [],
      domesticFirst: false,
      fallbackAfterFailureOnly: false,
    },
    queues: {
      installCount: installQueue.length,
      skipCount: skipQueue.length,
      installIds: installQueue.map((item) => item.id),
      skipIds: skipQueue.map((item) => item.id),
      dependencyIds: preflight.dependencyTargetIds || [],
    },
    freshEnvironmentCheck: {
      required: true,
      attached: options.freshEnvironmentCheckReady === true || plan.authorizationTicket?.freshEnvironmentCheckReady === true,
      summary: freshCheckSummary,
      checkedItemCount: Array.isArray(results) ? results.length : 0,
      blockingIds: freshCheckSummary.blockingIds || [],
    },
    runLock: {
      required: true,
      mode: lockPlan.mode,
      acquired: lockPlan.acquired === true,
      willAcquire: lockPlan.willAcquire === true,
      lockFile: lockPlan.lockFile || "",
      blockers: lockPlan.blockers || [],
    },
    authorizationTicket: plan.authorizationTicket || null,
    gate: plan.gate || null,
    checklist,
    preflight,
    plan,
    blockedSnapshot,
    blockers,
    summary: {
      blockerCount: blockers.length,
      gateBlockerCount: gateBlockers.length,
      checklistBlockerCount: checklistBlockers.length,
      installCount: installQueue.length,
      skipCount: skipQueue.length,
    },
    runtimeGuarantees: {
      willDownload: false,
      willRunInstaller: false,
      willRunNpmInstall: false,
      willRepairPath: false,
      willWriteInstallLogs: false,
      willMutateSystem: false,
    },
    nextRequiredWork: blockers.map((blocker) => ({ blocker })),
    message: canStart
      ? "Real install admission is ready, but this builder does not execute anything by itself."
      : "Real install admission is blocked before start; no download, installer, npm, PATH, or system mutation is allowed.",
  };
}

async function runRealInstallJob(ctx, job, targetIds, options = {}) {
  const { manifest, results } = await checkAll(ctx);
  const plan = buildRealInstallExecutionPlan(manifest, results, targetIds, {
    ...options,
    runId: job.runId,
    freshEnvironmentCheckReady: true,
  });
  const admission = buildRealInstallAdmission(manifest, results, targetIds, {
    ...options,
    runId: job.runId,
    plan,
    freshEnvironmentCheckReady: true,
  });
  const blockedSnapshot = buildRealInstallBlockedSnapshot(plan, { runId: job.runId });
  job.status = "failed";
  job.resumeState = "not-started";
  job.progress = 0;
  job.currentItem = null;
  job.currentItemName = "";
  job.error = "Real install executor is not implemented; refusing to download, install, or mutate this computer.";
  job.realInstallBlocked = true;
  job.realInstallAdmission = admission;
  job.realInstallPlan = plan;
  job.blockedSnapshot = blockedSnapshot;
  job.realInstallLockPlan = buildRealInstallRunLockPlan(plan, {
    runId: job.runId,
    snapshotPath: job.snapshotPath || "",
  });
  job.completedAt = new Date().toISOString();
  pushJobEvent(ctx, job, "真实安装执行器未实现，已安全阻止真实下载和安装", {
    state: "blocked",
    realInstallBlocked: true,
    blockers: plan.gate.blockers,
    executor: plan.executor,
    admission,
  });
  await persistJobSnapshot(ctx, job);
  return job;
}

async function runExecutableRealInstallJob(ctx, job, targetIds, options = {}) {
  const realRunLockRoot = join(ctx.runtimeDir, "real-run-locks");
  const forceReleaseJobLock = async (reason = "real-install-job-cleanup") => {
    const lockPlan = job.realInstallLockPlan || {
      runId: job.runId,
      lockRoot: realRunLockRoot,
      transactionLockFile: join(realRunLockRoot, job.runId, "run.lock"),
    };
    const release = await releaseRealInstallRunLock(lockPlan, {
      ...options,
      runId: job.runId,
      realRunLockRoot,
      transactionLockFile: join(realRunLockRoot, job.runId, "run.lock"),
      controlledRealRunLockEnabled: true,
      realRunLockEnabled: true,
      force: true,
    }).catch((error) => ({
      ok: false,
      reason: "real-run-lock-cleanup-threw",
      error: errorMessage(error),
    }));
    job.realInstallCleanup = {
      mode: "real-install-job-cleanup",
      reason,
      at: new Date().toISOString(),
      release,
    };
    return release;
  };

  try {
    const runtimeOptions = {
      ...options,
      runId: job.runId,
      root: ctx.root,
      freshEnvironmentCheckReady: true,
      commandLogPreparationEnabled: true,
      executorRuntimeEnabled: true,
      controlledRealRunLockEnabled: true,
      realRunLockEnabled: true,
      handlerTransactionLoggingEnabled: true,
      allowHandlerCacheWrite: true,
      downloadEnabled: true,
      allowExternalNetwork: true,
      checksumVerificationEnabled: true,
      guardedRealCommandHandlerEnabled: true,
      realCommandRunnerEnabled: true,
      executorEnabled: options.executorEnabled === true,
      userAuthorized: options.userAuthorized === true,
      desktopOneClick: options.desktopOneClick === true,
      origin: options.authorizationOrigin || options.origin || "",
      manifestGateAllowed: true,
      adminPolicyKnown: true,
      adminUacApproved: true,
      postInstallVerifyReady: true,
      pathRepairHandoffReady: true,
      completionCheckReady: true,
      skipFlipChecklist: true,
    };
    job.mode = "real-install";
    job.status = "running";
    job.resumeState = "running";
    job.realInstallEnabled = true;
    job.realInstallBlocked = false;
    job.progress = 0;
    pushJobEvent(ctx, job, "Real one-click install started: domestic source first, global fallback, verify after each item.", {
      state: "real-install-started",
      realInstallEnabled: true,
    });

    const initial = await checkAll(ctx);
    const plan = buildRealInstallExecutionPlan(initial.manifest, initial.results, targetIds, {
      ...runtimeOptions,
    });
    const admission = buildRealInstallAdmission(initial.manifest, initial.results, targetIds, {
      ...runtimeOptions,
      plan,
      includeBlockedSnapshot: false,
    });

    job.realInstallAdmission = admission;
    job.realInstallPlan = plan;
    job.realInstallLockPlan = buildRealInstallRunLockPlan(plan, {
      ...options,
      runId: job.runId,
      snapshotPath: job.snapshotPath || "",
    });
    job.requestedTargetIds = plan.requestedTargetIds || [];
    job.expandedTargetIds = plan.expandedTargetIds || [];
    job.dependencyTargetIds = plan.dependencyTargetIds || [];
    job.sourceOrder = plan.sourceOrder || [];

    if (plan.allowed !== true || plan.executorRuntimePlan?.canDispatch !== true) {
      const blockedSnapshot = buildRealInstallBlockedSnapshot(plan, { runId: job.runId });
      job.status = "failed";
      job.resumeState = "not-started";
      job.realInstallBlocked = true;
      job.blockedSnapshot = blockedSnapshot;
      job.error = plan.gate?.message || "Real install is blocked before execution.";
      job.completedAt = new Date().toISOString();
      pushJobEvent(ctx, job, "Real install gate failed before execution; no install command was started.", {
        state: "blocked",
        realInstallBlocked: true,
        blockers: plan.gate?.blockers || [],
        admission,
      });
      await persistJobSnapshot(ctx, job);
      return job;
    }

    const totalStages = Math.max(1, plan.executorRuntimePlan?.stages?.length || 1);
    let completedStages = 0;
    const itemById = new Map((initial.manifest.items || []).map((item) => [item.id, item]));
    const commandLogRoot = join(ctx.runtimeDir, "command-logs");
    const handlerTransactionRoot = join(ctx.runtimeDir, "handler-transactions");

    const runtimeResult = await runRealInstallExecutorDispatchRuntime(plan, {
      ...runtimeOptions,
      ctx,
      realRunLockRoot,
      transactionLockFile: join(realRunLockRoot, job.runId, "run.lock"),
      freshEnvironmentCheckEnabled: true,
      commandLogRoot,
      handlerTransactionRoot,
      onStageStart: async (stage) => {
        const item = itemById.get(stage.itemId) || {
          id: stage.itemId || stage.stage || "real-install",
          name: stage.name || stage.itemId || stage.stage || "Real install",
          order: stage.sequence || 0,
        };
        const stateByStage = {
          download: "downloading",
          checksum: "verifying",
          install: "installing",
          "npm-install": "installing",
          verify: "verifying",
        };
        if (!stage.itemId) {
          pushJobEvent(ctx, job, `${stage.label || stage.stage} started`, {
            state: stage.stage || "running",
            stage: stage.stage,
          });
          return;
        }
        updateJobItem(job, item, stateByStage[stage.stage] || "installing", `${item.name || item.id}: ${stage.label || stage.stage}`, {
          activeSource: stage.source || "",
          source: stage.source || "",
          sourcePriority: stage.sourcePriority || "",
          realInstallEnabled: true,
        });
        pushJobEvent(ctx, job, `${item.name || item.id} ${stage.stage} started`, {
          itemId: item.id,
          state: stateByStage[stage.stage] || "installing",
          stage: stage.stage,
          source: stage.source || "",
          sourcePriority: stage.sourcePriority || "",
        });
      },
      onStageComplete: async (stageResult) => {
        completedStages += 1;
        job.progress = Math.min(99, Math.round((completedStages / totalStages) * 100));
        const stageName = stageResult.stage || "";
        const item = itemById.get(stageResult.itemId) || {
          id: stageResult.itemId || stageName || "real-install",
          name: stageResult.name || stageResult.itemId || stageName || "Real install",
          order: stageResult.sequence || 0,
        };
        const ok = stageResult.ok === true;
        const reason = stageResult.result?.reason || "";
        if (stageResult.itemId) {
          if (stageName === "verify" && ok) {
            updateJobItem(job, item, "installed_verified", `${item.name || item.id} installed and verified`, {
              activeSource: stageResult.source || "",
              source: stageResult.source || "",
              sourcePriority: stageResult.sourcePriority || "",
              verifyResult: buildVerifyResult(item, true, "real-install", `${item.name || item.id} verified after real install`),
              realInstallEnabled: true,
            });
          } else if (!ok) {
            updateJobItem(job, item, "failed", `${item.name || item.id} ${stageName} failed: ${reason}`, {
              activeSource: stageResult.source || "",
              source: stageResult.source || "",
              sourcePriority: stageResult.sourcePriority || "",
              verifyResult: buildVerifyResult(item, false, "real-install", reason),
              realInstallEnabled: true,
            });
          }
        }
        pushJobEvent(ctx, job, `${stageResult.name || stageResult.itemId || stageName} ${stageName} ${ok ? "completed" : "failed"}`, {
          itemId: stageResult.itemId || "",
          state: ok ? "stage-completed" : "failed",
          stage: stageName,
          ok,
          reason,
          progress: job.progress,
          source: stageResult.source || "",
          sourcePriority: stageResult.sourcePriority || "",
        });
      },
      onStageSkipped: async (stageResult) => {
        completedStages += 1;
        job.progress = Math.min(99, Math.round((completedStages / totalStages) * 100));
        pushJobEvent(ctx, job, `${stageResult.name || stageResult.itemId || stageResult.stage} ${stageResult.stage} skipped`, {
          itemId: stageResult.itemId || "",
          state: "skipped",
          stage: stageResult.stage,
          reason: stageResult.result?.reason || "skipped",
          progress: job.progress,
          source: stageResult.source || "",
          sourcePriority: stageResult.sourcePriority || "",
        });
      },
    });

    job.realInstallRuntimeResult = runtimeResult;
    if (runtimeResult.ok !== true || runtimeResult.runtimeState?.runLockHeld === true) {
      await forceReleaseJobLock("real-install-runtime-finalize");
    }
    job.progress = 100;
    job.currentItem = null;
    job.currentItemName = "";
    const completionCheck = await checkAll(ctx);
    job.completionCheck = {
      checkedAt: new Date().toISOString(),
      manifestVersion: completionCheck.manifest.version,
      summary: completionCheck.summary,
      results: completionCheck.results,
    };
    const success = runtimeResult.ok === true && completionCheck.summary?.ready === true;
    job.status = success ? "completed" : "failed";
    job.resumeState = success ? "completed" : "retryable";
    job.error = success ? "" : (runtimeResult.reason || "real-install-runtime-failed");
    job.completedAt = new Date().toISOString();
    pushJobEvent(ctx, job, success ? "Real install completed and final environment check passed." : "Real install did not finish or final environment check still has blockers.", {
      state: "completion-check",
      ok: success,
      ready: completionCheck.summary?.ready === true,
      blockingIds: completionCheck.summary?.blockingIds || [],
      runtimeReason: runtimeResult.reason || "",
    });
    await persistJobSnapshot(ctx, job);
    return job;
  } catch (error) {
    const message = errorMessage(error);
    await forceReleaseJobLock("real-install-job-catch");
    job.status = "failed";
    job.resumeState = "retryable";
    job.progress = Math.min(Number(job.progress || 0), 99);
    job.currentItem = null;
    job.currentItemName = "";
    job.error = message;
    job.completedAt = new Date().toISOString();
    pushJobEvent(ctx, job, `Real install job failed: ${message}`, {
      state: "failed",
      retryable: true,
      cleanup: job.realInstallCleanup || null,
    });
    await persistJobSnapshot(ctx, job);
    return job;
  }
}

function expandTargetIdsWithDependencies(manifest, targetIds = []) {
  const items = manifest.items || [];
  if (!Array.isArray(targetIds) || targetIds.length === 0) {
    return items.map((item) => item.id).filter(Boolean);
  }

  const itemById = new Map(items.map((item) => [item.id, item]));
  const expanded = new Set();
  const visiting = new Set();

  function visit(id) {
    if (!id || expanded.has(id) || visiting.has(id)) return;
    const item = itemById.get(id);
    if (!item) return;
    visiting.add(id);
    for (const dependencyId of item.dependsOn || []) {
      visit(dependencyId);
    }
    visiting.delete(id);
    expanded.add(id);
  }

  for (const id of targetIds) {
    visit(id);
  }

  return items
    .filter((item) => expanded.has(item.id))
    .map((item) => item.id);
}

function detailForMissing(item) {
  return `未检测到 ${item.name}，将按环境清单加入一键安装队列`;
}

function detailForInstalled(item, output, version) {
  if (version && item.minimumVersion) return `已安装 ${item.name} ${version}，满足最低要求 ${item.minimumVersion}`;
  if (version) return `已安装 ${item.name} ${version}`;
  return output || `已安装 ${item.name}`;
}

function detectTimeoutForItem(item, defaults = {}) {
  const timeout = Number(item.detect?.timeoutMs || defaults.detectTimeoutMs || 12000);
  return Number.isFinite(timeout) && timeout > 0 ? timeout : 12000;
}

function runCommand(command, args, timeoutMs = 12000) {
  return new Promise((resolveResult) => {
    if (!command) {
      resolveResult({ ok: false, output: "缺少检测命令" });
      return;
    }

    const invocation = buildSpawnInvocation(command, args);
    const child = spawn(invocation.command, invocation.args, {
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments: invocation.windowsVerbatimArguments === true,
    });
    let output = "";
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolveResult(result);
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Process may already be gone.
      }
      finish({ ok: false, output: "检测超时" });
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      finish({ ok: false, output: error.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      finish({ ok: code === 0, output: output.trim(), code });
    });
  });
}

function webView2RegistryQueries() {
  const runtimeGuid = "{F1E7D36B-991A-4358-88B1-5B6EBEC8A3F1}";
  const roots = [
    "HKCU\\Software\\Microsoft\\EdgeUpdate",
    "HKLM\\Software\\Microsoft\\EdgeUpdate",
    "HKLM\\Software\\WOW6432Node\\Microsoft\\EdgeUpdate",
  ];
  const keys = roots.flatMap((root) => [
    `${root}\\Clients\\${runtimeGuid}`,
    `${root}\\ClientState\\${runtimeGuid}`,
  ]);
  return [
    ...keys.map((key) => ["reg", ["query", key, "/v", "pv"]]),
    ...keys.map((key) => ["reg", ["query", key]]),
    ["reg", ["query", "HKCU\\Software\\Microsoft\\EdgeUpdate\\Clients", "/s", "/f", "WebView2"]],
    ["reg", ["query", "HKLM\\Software\\Microsoft\\EdgeUpdate\\Clients", "/s", "/f", "WebView2"]],
    ["reg", ["query", "HKLM\\Software\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients", "/s", "/f", "WebView2"]],
  ];
}

async function detectRegistryItem(item, defaults = {}) {
  if (item.id !== "webview2") {
    return {
      id: item.id,
      name: item.name,
      order: item.order,
      state: "manual",
      detail: `${item.name} 暂未接入注册表检测`,
    };
  }

  if (process.platform !== "win32") {
    return {
      id: item.id,
      name: item.name,
      order: item.order,
      state: "install",
      detail: detailForMissing(item),
    };
  }

  const commands = webView2RegistryQueries();
  const timeoutMs = detectTimeoutForItem(item, defaults);

  for (const [command, args] of commands) {
    const result = await runCommand(command, args, timeoutMs);
    if (result.ok) {
      return {
        id: item.id,
        name: item.name,
        order: item.order,
        state: "passed",
        detail: "已安装 WebView2 Runtime",
      };
    }
  }

  return {
    id: item.id,
    name: item.name,
    order: item.order,
    state: "install",
    detail: detailForMissing(item),
  };
}

async function checkOne(item, defaults = {}) {
  if (item.detect?.type === "registry") {
    return detectRegistryItem(item, defaults);
  }

  const commands = commandsForItem(item);
  const timeoutMs = detectTimeoutForItem(item, defaults);
  let lastResult = { ok: false, output: "缺少检测命令" };
  for (const command of commands) {
    const result = await runCommand(command.command, command.args || [], timeoutMs);
    lastResult = result;
    if (!result.ok) continue;

    const version = extractVersion(result.output, item.detect?.versionPattern);
    const versionStatus = versionRequirementStatus(item, version);
    if (!versionStatus.ok) {
      return {
        id: item.id,
        name: item.name,
        order: item.order,
        state: "repair",
        version,
        minimumVersion: item.minimumVersion || null,
        versionStatus: versionStatus.reason,
        detail: versionStatus.detail,
      };
    }
    return {
      id: item.id,
      name: item.name,
      order: item.order,
      state: "passed",
      version,
      minimumVersion: item.minimumVersion || null,
      versionStatus: versionStatus.reason,
      detail: detailForInstalled(item, result.output, version),
    };
  }

  const missing = isMissingCommand(lastResult.output);
  return {
    id: item.id,
    name: item.name,
    order: item.order,
    state: missing ? "install" : "repair",
    detail: missing ? detailForMissing(item) : lastResult.output || `${item.name} 检测失败`,
  };
}

async function checkAll(ctx) {
  const manifest = await loadManifest(ctx);
  const results = [];
  for (const item of manifest.items) {
    const result = await checkOne(item, manifest.defaults || {});
    results.push({ ...result, required: item.required !== false });
  }
  const summary = summarizeCheckResults(results);
  rememberLog(ctx, "完成环境检测", { count: results.length, ready: summary.ready, failedCount: summary.failedCount });
  return { manifest, results, summary };
}

function summarizeCheckResults(results = []) {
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

  for (const item of results) {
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
        name: item.name,
        state: item.state,
        detail: item.detail || "",
      });
    }
  }

  summary.ready = summary.requiredTotal > 0 &&
    summary.requiredPassedCount === summary.requiredTotal &&
    summary.blockingIds.length === 0;
  return summary;
}

function resumableItemsFromRun(run) {
  if (run?.mode === "real-install-blocked" || run?.realInstallBlocked === true) {
    return [];
  }
  const repairStates = new Set(["failed", "install", "repair", "manual", "queued", "downloading", "installing", "verifying"]);
  const items = Array.isArray(run?.items) ? run.items : [];
  return items.filter((item) => repairStates.has(item.state));
}

function recoveryItemSummary(item = {}) {
  return {
    id: item.id || "",
    name: item.name || item.id || "",
    state: item.state || "",
    detail: item.detail || "",
    retryable: item.recovery?.retryable !== false,
    source: item.source || "",
    fallbackSource: item.fallbackSource || "",
    activeSource: item.activeSource || "",
  };
}

function buildSnapshotRecoveryAvailability(run = {}, patch = {}) {
  const repairItems = resumableItemsFromRun(run);
  const targetIds = [...new Set([
    ...repairItems.map((item) => item.id).filter(Boolean),
    ...((patch.targetIds || []).filter(Boolean)),
  ])];
  const blocked = run?.mode === "real-install-blocked" || run?.realInstallBlocked === true;
  const available = blocked ? false : targetIds.length > 0;
  return {
    mode: "env-install-recovery-availability",
    available,
    resumable: available,
    reason: blocked
      ? "real-install-blocked-before-start"
      : (available ? "resumable-items-found" : "no-resumable-items"),
    blockers: blocked ? ["real-install-blocked-before-start"] : [],
    runId: run?.runId || "",
    resumeState: run?.resumeState || "not-resumable",
    status: run?.status || "",
    targetIds,
    itemCount: targetIds.length,
    items: repairItems.map(recoveryItemSummary),
    persistedResume: patch.persistedResume || {
      available: false,
      count: 0,
      itemIds: [],
      evidenceSummary: [],
      reason: "not-scanned",
      blockers: [],
      scannedRoots: 0,
      exposesLocalPaths: false,
    },
  };
}

function recoveryResumeHintRootsForContext(ctx) {
  const runtimeRoot = ctx?.runtimeDir ? resolve(ctx.runtimeDir) : "";
  const roots = [
    runtimeRoot ? join(runtimeRoot, "command-logs") : "",
    runtimeRoot ? join(runtimeRoot, "handler-transactions") : "",
    runtimeRoot ? join(runtimeRoot, "transactions") : "",
  ].filter(Boolean).map((root) => resolve(root));
  return [...new Set(roots)];
}

async function buildPersistedResumeAvailabilityForRun(ctx, run = {}, targetIds = []) {
  const roots = recoveryResumeHintRootsForContext(ctx);
  const targetSet = new Set((targetIds || []).filter(Boolean));
  const evidenceSummary = [];
  const blockedReasons = new Set();
  const sourceOrder = run.sourceOrder || run.realInstallPlan?.sourceOrder || ["domestic", "global"];

  for (const root of roots) {
    const files = await collectPersistedResumeHintFiles(root, {
      maxPersistedResumeHintDepth: 6,
      maxPersistedResumeHintFiles: 80,
    });
    for (const filePath of files) {
      let resumeHint = null;
      try {
        resumeHint = JSON.parse(await readFile(filePath, "utf8"));
      } catch {
        blockedReasons.add("fallback-resume-hint-json-invalid");
        continue;
      }

      const itemId = resumeHint.itemId || "";
      if (targetSet.size && !targetSet.has(itemId)) continue;
      const stageName = resumeHint.stage || resumeHint.failedStage || "install";
      const evidence = buildRuntimeFallbackResumeEvidenceFromResumeHint(
        {
          itemId,
          stage: stageName,
          sourcePriority: "fallback",
        },
        {
          runLockHeld: true,
          runLock: { runId: run.runId || "" },
          freshEnvironmentCheckAfterRunLock: true,
        },
        resumeHint,
        {
          resumeHintFile: filePath,
          resumeHintRoots: roots,
          sourceOrder,
          runId: run.runId || "",
        },
      );

      if (evidence.readyForFallback === true) {
        evidenceSummary.push({
          itemId: evidence.itemId,
          stage: evidence.stage,
          failedSource: evidence.failedSource,
          failedSourcePriority: evidence.failedSourcePriority,
          nextSource: evidence.nextSource,
          action: evidence.action,
          persisted: true,
          resumeHintMode: evidence.resumeHintMode,
          hasResumeHintFile: Boolean(evidence.resumeHintFile),
          requiresRunLock: true,
          requiresFreshEnvironmentCheck: true,
        });
      } else {
        for (const blocker of evidence.blockers || []) blockedReasons.add(blocker);
      }
    }
  }

  const itemIds = [...new Set(evidenceSummary.map((entry) => entry.itemId).filter(Boolean))];
  return {
    available: evidenceSummary.length > 0,
    count: evidenceSummary.length,
    itemIds,
    evidenceSummary,
    reason: evidenceSummary.length ? "persisted-resume-evidence-found" : "no-persisted-resume-evidence",
    blockers: evidenceSummary.length ? [] : [...blockedReasons],
    scannedRoots: roots.length,
    exposesLocalPaths: false,
  };
}

async function attachRecoveryAvailability(ctx, run = {}) {
  const base = buildSnapshotRecoveryAvailability(run);
  const persistedResume = await buildPersistedResumeAvailabilityForRun(ctx, run, base.targetIds);
  const targetIds = [...new Set([
    ...base.targetIds,
    ...(persistedResume.itemIds || []),
  ])];
  const recoveryAvailability = {
    ...base,
    available: base.available || persistedResume.available,
    resumable: base.available || persistedResume.available,
    reason: base.available
      ? base.reason
      : (persistedResume.available ? "persisted-resume-evidence-found" : base.reason),
    targetIds,
    itemCount: targetIds.length,
    persistedResume,
  };
  return {
    ...run,
    recoveryAvailability,
    recovery: recoveryAvailability,
  };
}

function jobSnapshot(job) {
  const keepSeedTargets = !Array.isArray(job.items) || job.items.length === 0;
  const recoveryAvailability = buildSnapshotRecoveryAvailability(job, {
    targetIds: keepSeedTargets ? (job.recoveryAvailability?.targetIds || []) : [],
    persistedResume: job.recoveryAvailability?.persistedResume,
  });
  job.recoveryAvailability = recoveryAvailability;
  job.recovery = recoveryAvailability;
  return {
    id: job.id,
    runId: job.runId,
    mode: job.mode || "dry-run",
    status: job.status,
    progress: job.progress,
    currentItem: job.currentItem,
    currentItemName: job.currentItemName || "",
    results: job.results,
    items: job.items,
    events: job.events,
    startedAt: job.startedAt,
    updatedAt: job.updatedAt,
    completedAt: job.completedAt || null,
    resumeState: job.resumeState || "not-resumable",
    resumeFromRunId: job.resumeFromRunId || null,
    snapshotPath: job.snapshotPath || "",
    realInstallEnabled: job.realInstallEnabled === true || job.mode === "real-install",
    requestedTargetIds: job.requestedTargetIds || [],
    expandedTargetIds: job.expandedTargetIds || [],
    dependencyTargetIds: job.dependencyTargetIds || [],
    simulateFailureIds: job.simulateFailureIds || [],
    downloadOnly: job.downloadOnly || null,
    realInstallBlocked: job.realInstallBlocked === true,
    realInstallAdmission: job.realInstallAdmission || null,
    realInstallPlan: job.realInstallPlan || null,
    blockedSnapshot: job.blockedSnapshot || null,
    realInstallLockPlan: job.realInstallLockPlan || null,
    realInstallRuntimeResult: job.realInstallRuntimeResult || null,
    realInstallCleanup: job.realInstallCleanup || null,
    completionCheck: job.completionCheck || null,
    recoveryAvailability,
    recovery: recoveryAvailability,
    recoveryFromPrevious: job.recoveryFromPrevious || null,
  };
}

function pushJobEvent(ctx, job, message, patch = {}) {
  job.updatedAt = new Date().toISOString();
  job.events.push({ time: job.updatedAt, message, ...patch });
  if (job.events.length > 120) job.events.shift();
  const keepSeedTargets = !Array.isArray(job.items) || job.items.length === 0;
  job.recoveryAvailability = buildSnapshotRecoveryAvailability(job, {
    targetIds: keepSeedTargets ? (job.recoveryAvailability?.targetIds || []) : [],
    persistedResume: job.recoveryAvailability?.persistedResume,
  });
  job.recovery = job.recoveryAvailability;
  rememberLog(ctx, message, { jobId: job.id, ...patch });
  persistJobSnapshot(ctx, job);
}

function updateJobItem(job, item, state, detail = "", patch = {}) {
  const existing = job.items.find((entry) => entry.id === item.id);
  const next = {
    id: item.id,
    name: item.name,
    order: item.order,
    state,
    detail,
    minimumVersion: item.minimumVersion || null,
    targetVersion: item.targetVersion || null,
    installScope: item.installScope || "",
    requiresAdmin: item.requiresAdmin ?? "",
    recovery: item.recovery || {},
    sourceAttempts: [],
    ...patch,
  };
  if (existing) Object.assign(existing, next);
  else job.items.push(next);
  job.currentItem = item.id;
  job.currentItemName = item.name || item.id;
  job.results = job.items.map((entry) => ({ ...entry }));
  if (job.ctx) persistJobSnapshot(job.ctx, job);
}

function buildVerifyResult(item, ok, mode, detail = "") {
  return {
    ok,
    mode,
    checkedAt: new Date().toISOString(),
    verify: item.verify || {},
    detail,
  };
}

function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

function requestsDownloadOnly(payload = {}) {
  return payload.downloadOnly === true ||
    payload.mode === "download-only" ||
    payload.mode === "download_only" ||
    payload.mode === "cache-only" ||
    payload.mode === "cache";
}

function downloadOnlyOptionsFromPayload(payload = {}) {
  return {
    downloadEnabled: payload.downloadEnabled === true ||
      payload.enableDownload === true ||
      payload.fixtureDownloadEnabled === true,
    allowExternalNetwork: false,
    timeoutMs: Number(payload.timeoutMs || payload.downloadTimeoutMs || 600000),
    maxRedirects: Number(payload.maxRedirects ?? 5),
    maxAttempts: Number(payload.maxAttempts ?? 1),
  };
}

function buildDownloadOnlySummary(job) {
  const items = Array.isArray(job.items) ? job.items : [];
  return {
    mode: "download-only",
    itemCount: items.length,
    cachedCount: items.filter((item) => item.state === "downloaded_verified").length,
    skippedCount: items.filter((item) => item.state === "download_skipped" || item.state === "skipped").length,
    failedCount: items.filter((item) => item.state === "failed").length,
    willRunInstaller: false,
    willRunNpmInstall: false,
    willMutateSystem: false,
  };
}

function buildDownloadOnlyAttempt(item, attempt = {}, sourceConfig = {}, manifest = {}, cacheRoot = "") {
  const operation = realInstallOperationForSource(item, attempt.source, sourceConfig, manifest);
  const cachePlan = buildDownloadCachePlan(operation, cacheRoot);
  const requestPlan = buildHttpDownloadRequestPlan(cachePlan, {
    timeoutMs: operation.timeoutMs || attempt.timeoutMs || manifest.defaults?.downloadTimeoutMs,
  });
  return {
    source: attempt.source || "",
    sourceName: attempt.sourceName || sourceConfig.source || attempt.source || "",
    sourcePriority: attempt.source === (manifest.defaultSource || "domestic") ? "primary" : "fallback",
    type: operation.type || "",
    action: attempt.action || installActionForSource(sourceConfig),
    timeoutMs: operation.timeoutMs || attempt.timeoutMs || manifest.defaults?.downloadTimeoutMs || 600000,
    operation,
    cachePlan,
    requestPlan,
    result: null,
  };
}

async function runDownloadOnlyInstallJob(ctx, job, targetIds, options = {}) {
  try {
    if (!job.ctx) {
      Object.defineProperty(job, "ctx", {
        value: ctx,
        enumerable: false,
        configurable: true,
      });
    }
    job.mode = "download-only";
    job.status = "running";
    job.resumeState = "running";
    job.downloadOnly = {
      enabled: options.downloadEnabled === true,
      externalNetworkEnabled: false,
      startedAt: new Date().toISOString(),
      completedAt: null,
      summary: null,
    };
    pushJobEvent(ctx, job, "download-only cache stage started; installers, npm global installs, and PATH mutation remain disabled", {
      state: "download-only-started",
      downloadEnabled: options.downloadEnabled === true,
      externalNetworkEnabled: false,
      willRunInstaller: false,
      willMutateSystem: false,
    });

    const { manifest, results } = await checkAll(ctx);
    const resultMap = new Map(results.map((item) => [item.id, item]));
    const requestedTargetIds = Array.isArray(targetIds)
      ? [...new Set(targetIds.filter(Boolean))]
      : [];
    const expandedTargetIds = expandTargetIdsWithDependencies(manifest, requestedTargetIds);
    const requestedSet = new Set(requestedTargetIds);
    const dependencyTargetIds = requestedTargetIds.length
      ? expandedTargetIds.filter((id) => !requestedSet.has(id))
      : [];
    const simulateFailureSet = new Set(Array.isArray(job.simulateFailureIds) ? job.simulateFailureIds : []);
    const cacheRoot = cacheRootForRealInstallPlan(manifest, { cacheRoot: options.cacheRoot });

    job.requestedTargetIds = requestedTargetIds;
    job.expandedTargetIds = expandedTargetIds;
    job.dependencyTargetIds = dependencyTargetIds;
    if (dependencyTargetIds.length) {
      pushJobEvent(ctx, job, "download-only dependency items added automatically", {
        state: "queued",
        requestedTargetIds,
        dependencyTargetIds,
        expandedTargetIds,
      });
    }

    const expandedSet = new Set(expandedTargetIds);
    const requestedItems = manifest.items.filter((item) => expandedSet.has(item.id));
    const selected = requestedItems.filter((item) => (
      resultMap.get(item.id)?.state !== "passed" || simulateFailureSet.has(item.id)
    ));

    for (const item of requestedItems) {
      const current = resultMap.get(item.id);
      if (current?.state === "passed" && !simulateFailureSet.has(item.id)) {
        const verifyResult = buildVerifyResult(
          item,
          true,
          "precheck-skip",
          current.detail || `${item.name} already installed`,
        );
        updateJobItem(job, item, "skipped", `${item.name} already installed; cache download skipped`, {
          verifyResult,
        });
      }
    }

    if (!selected.length) {
      job.progress = 100;
      job.status = "completed";
      job.resumeState = "completed";
      job.downloadOnly.completedAt = new Date().toISOString();
      job.downloadOnly.summary = buildDownloadOnlySummary(job);
      job.completionCheck = {
        checkedAt: new Date().toISOString(),
        manifestVersion: manifest.version,
        summary: summarizeCheckResults(results),
        results,
      };
      pushJobEvent(ctx, job, "download-only cache stage completed with no missing items", {
        state: "download-only-completed",
        summary: job.downloadOnly.summary,
      });
      job.completedAt = new Date().toISOString();
      await persistJobSnapshot(ctx, job);
      return;
    }

    for (const item of selected) {
      updateJobItem(job, item, "queued", `${item.name} queued for download-only cache`, {
        downloadOnly: true,
      });
    }

    let completed = 0;
    for (const item of selected) {
      const plan = installPlanForItem(manifest, item);
      const attempts = plan.sourceAttempts.map((attempt) => (
        buildDownloadOnlyAttempt(
          item,
          attempt,
          installSourceForName(item, attempt.source),
          manifest,
          cacheRoot,
        )
      ));
      updateJobItem(job, item, "queued", `${item.name} waiting for download-only cache`, {
        source: plan.source,
        fallbackSource: plan.fallbackSource,
        sourceAttempts: attempts.map((attempt) => ({
          source: attempt.source,
          sourceName: attempt.sourceName,
          sourcePriority: attempt.sourcePriority,
          type: attempt.type,
          action: attempt.action,
          timeoutMs: attempt.timeoutMs,
          cachePlan: attempt.cachePlan,
          requestPlan: attempt.requestPlan,
        })),
        readyForRealInstall: plan.validation.readyForRealInstall,
        missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
        downloadOnly: true,
      });

      const downloadAttempts = [];
      const nonDownloadAttempts = attempts.filter((attempt) => attempt.type !== "download");
      const runnableAttempts = attempts.filter((attempt) => attempt.type === "download");
      if (!runnableAttempts.length) {
        const verifyResult = buildVerifyResult(item, true, "download-only-skip", `${item.name} has no installer download stage`);
        updateJobItem(job, item, "download_skipped", `${item.name} has no download-only cache stage`, {
          source: plan.source,
          fallbackSource: plan.fallbackSource,
          activeSource: attempts[0]?.source || "",
          sourceAttempts: attempts.map((attempt) => ({
            source: attempt.source,
            sourceName: attempt.sourceName,
            sourcePriority: attempt.sourcePriority,
            type: attempt.type,
            result: "not-download",
            cachePlan: attempt.cachePlan,
            requestPlan: attempt.requestPlan,
          })),
          verifyResult,
          downloadOnly: true,
          skippedDownloadTypes: nonDownloadAttempts.map((attempt) => attempt.type).filter(Boolean),
        });
        completed += 1;
        job.progress = Math.round((completed / selected.length) * 100);
        pushJobEvent(ctx, job, `${item.name} download-only cache skipped`, {
          itemId: item.id,
          state: "download_skipped",
          progress: job.progress,
          skippedDownloadTypes: nonDownloadAttempts.map((attempt) => attempt.type).filter(Boolean),
          verifyResult,
        });
        continue;
      }

      let selectedAttempt = null;
      let lastFailure = null;
      for (let attemptIndex = 0; attemptIndex < runnableAttempts.length; attemptIndex += 1) {
        const attempt = runnableAttempts[attemptIndex];
        const isFallback = attemptIndex > 0;
        updateJobItem(job, item, "downloading", `${item.name} caching from ${attempt.source}`, {
          source: plan.source,
          fallbackSource: plan.fallbackSource,
          activeSource: attempt.source,
          sourceAttempts: attempts.map((entry) => ({
            source: entry.source,
            sourceName: entry.sourceName,
            sourcePriority: entry.sourcePriority,
            type: entry.type,
            action: entry.action,
            timeoutMs: entry.timeoutMs,
            cachePlan: entry.cachePlan,
            requestPlan: entry.requestPlan,
            result: downloadAttempts.find((result) => result.source === entry.source) || null,
          })),
          downloadOnly: true,
        });
        pushJobEvent(ctx, job, `${item.name} download-only cache attempt started`, {
          itemId: item.id,
          state: "downloading",
          source: attempt.source,
          sourceName: attempt.sourceName,
          sourcePriority: attempt.sourcePriority,
          fallbackAfterFailure: isFallback,
          cachePlan: attempt.cachePlan,
          requestPlan: attempt.requestPlan,
        });

        const result = await downloadInstallerToCache(attempt.cachePlan, {
          downloadEnabled: options.downloadEnabled === true,
          allowExternalNetwork: false,
          timeoutMs: options.timeoutMs || attempt.timeoutMs,
          maxRedirects: options.maxRedirects,
          maxAttempts: options.maxAttempts,
        });
        const attemptResult = {
          source: attempt.source,
          sourceName: attempt.sourceName,
          sourcePriority: attempt.sourcePriority,
          ok: result.ok === true,
          reason: result.reason,
          cachePlan: attempt.cachePlan,
          requestPlan: result.requestPlan || attempt.requestPlan,
          prepared: result.prepared,
          checksum: result.checksum,
          willDownload: result.willDownload === true,
          willExecute: false,
        };
        downloadAttempts.push(attemptResult);

        if (result.ok === true) {
          selectedAttempt = attemptResult;
          pushJobEvent(ctx, job, `${item.name} download-only cache verified`, {
            itemId: item.id,
            state: "downloaded_verified",
            source: attempt.source,
            checksum: result.checksum,
            prepared: result.prepared,
            fallbackUsed: isFallback,
            willExecute: false,
          });
          break;
        }

        lastFailure = attemptResult;
        pushJobEvent(ctx, job, `${item.name} download-only cache attempt failed`, {
          itemId: item.id,
          state: "download_failed",
          source: attempt.source,
          reason: result.reason,
          checksum: result.checksum,
          prepared: result.prepared,
          fallbackNext: attemptIndex < runnableAttempts.length - 1,
          willExecute: false,
        });
      }

      if (!selectedAttempt) {
        const failureMessage = `${item.name} download-only cache failed: ${lastFailure?.reason || "download-failed"}`;
        const verifyResult = buildVerifyResult(item, false, "download-only", failureMessage);
        updateJobItem(job, item, "failed", failureMessage, {
          source: plan.source,
          fallbackSource: plan.fallbackSource,
          activeSource: lastFailure?.source || "",
          sourceAttempts: attempts.map((attempt) => ({
            source: attempt.source,
            sourceName: attempt.sourceName,
            sourcePriority: attempt.sourcePriority,
            type: attempt.type,
            action: attempt.action,
            timeoutMs: attempt.timeoutMs,
            cachePlan: attempt.cachePlan,
            requestPlan: attempt.requestPlan,
            result: downloadAttempts.find((result) => result.source === attempt.source) || null,
          })),
          verifyResult,
          downloadOnly: true,
        });
        job.status = "failed";
        job.resumeState = "retryable";
        job.error = failureMessage;
        job.downloadOnly.completedAt = new Date().toISOString();
        job.downloadOnly.summary = buildDownloadOnlySummary(job);
        job.completedAt = new Date().toISOString();
        pushJobEvent(ctx, job, failureMessage, {
          itemId: item.id,
          state: "failed",
          retryable: item.recovery?.retryable !== false,
          verifyResult,
          summary: job.downloadOnly.summary,
        });
        await persistJobSnapshot(ctx, job);
        return;
      }

      const verifyResult = buildVerifyResult(item, true, "download-only", `${item.name} downloaded to cache and sha256 verified`);
      updateJobItem(job, item, "downloaded_verified", `${item.name} cached and sha256 verified; installer execution remains disabled`, {
        source: plan.source,
        fallbackSource: plan.fallbackSource,
        activeSource: selectedAttempt.source,
        selectedSource: selectedAttempt.source,
        fallbackUsed: selectedAttempt.sourcePriority === "fallback",
        sourceAttempts: attempts.map((attempt) => ({
          source: attempt.source,
          sourceName: attempt.sourceName,
          sourcePriority: attempt.sourcePriority,
          type: attempt.type,
          action: attempt.action,
          timeoutMs: attempt.timeoutMs,
          cachePlan: attempt.cachePlan,
          requestPlan: attempt.requestPlan,
          result: downloadAttempts.find((result) => result.source === attempt.source) || null,
        })),
        cache: selectedAttempt.prepared,
        checksum: selectedAttempt.checksum,
        verifyResult,
        downloadOnly: true,
        readyForRealInstall: plan.validation.readyForRealInstall,
        missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
      });
      completed += 1;
      job.progress = Math.round((completed / selected.length) * 100);
    }

    job.progress = 100;
    job.currentItem = null;
    job.currentItemName = "";
    const completionCheck = await checkAll(ctx);
    job.completionCheck = {
      checkedAt: new Date().toISOString(),
      manifestVersion: completionCheck.manifest.version,
      summary: completionCheck.summary,
      results: completionCheck.results,
    };
    job.status = "completed";
    job.resumeState = "completed";
    job.downloadOnly.completedAt = new Date().toISOString();
    job.downloadOnly.summary = buildDownloadOnlySummary(job);
    job.completedAt = new Date().toISOString();
    pushJobEvent(ctx, job, "download-only cache stage completed; final environment recheck captured", {
      state: "completion-check",
      ready: job.completionCheck.summary.ready,
      blockingIds: job.completionCheck.summary.blockingIds,
      summary: job.downloadOnly.summary,
      willRunInstaller: false,
      willMutateSystem: false,
    });
    await persistJobSnapshot(ctx, job);
  } catch (error) {
    job.status = "failed";
    job.resumeState = "retryable";
    job.error = error.message;
    job.completedAt = new Date().toISOString();
    if (job.downloadOnly) {
      job.downloadOnly.completedAt = new Date().toISOString();
      job.downloadOnly.summary = buildDownloadOnlySummary(job);
    }
    pushJobEvent(ctx, job, `download-only cache stage failed: ${error.message}`, { state: "failed" });
    await persistJobSnapshot(ctx, job);
  }
}

async function runDryInstallJob(ctx, job, targetIds) {
  try {
    if (!job.ctx) {
      Object.defineProperty(job, "ctx", {
        value: ctx,
        enumerable: false,
        configurable: true,
      });
    }
    job.status = "running";
    job.resumeState = "running";
    pushJobEvent(ctx, job, "开始一键安装 dry-run：不会真实下载或安装");

    const { manifest, results } = await checkAll(ctx);
    const resultMap = new Map(results.map((item) => [item.id, item]));
    const requestedTargetIds = Array.isArray(targetIds)
      ? [...new Set(targetIds.filter(Boolean))]
      : [];
    const expandedTargetIds = expandTargetIdsWithDependencies(manifest, requestedTargetIds);
    const requestedSet = new Set(requestedTargetIds);
    const dependencyTargetIds = requestedTargetIds.length
      ? expandedTargetIds.filter((id) => !requestedSet.has(id))
      : [];
    const simulateFailureSet = new Set(Array.isArray(job.simulateFailureIds) ? job.simulateFailureIds : []);
    job.requestedTargetIds = requestedTargetIds;
    job.expandedTargetIds = expandedTargetIds;
    job.dependencyTargetIds = dependencyTargetIds;
    if (dependencyTargetIds.length) {
      pushJobEvent(ctx, job, "已按依赖关系自动加入前置环境项", {
        state: "queued",
        requestedTargetIds,
        dependencyTargetIds,
        expandedTargetIds,
      });
    }

    const expandedSet = new Set(expandedTargetIds);
    const requestedItems = manifest.items.filter((item) => expandedSet.has(item.id));
    const selected = requestedItems.filter((item) => (
      resultMap.get(item.id)?.state !== "passed" || simulateFailureSet.has(item.id)
    ));

    for (const item of requestedItems) {
      const current = resultMap.get(item.id);
      if (current?.state === "passed" && !simulateFailureSet.has(item.id)) {
        const verifyResult = buildVerifyResult(
          item,
          true,
          "precheck-skip",
          current.detail || `${item.name} 已安装`,
        );
        updateJobItem(job, item, "skipped", `${item.name} 已安装，跳过`, {
          verifyResult,
        });
      }
    }

    if (!selected.length) {
      job.progress = 100;
      job.status = "completed";
      job.resumeState = "completed";
      job.completionCheck = {
        checkedAt: new Date().toISOString(),
        manifestVersion: manifest.version,
        summary: summarizeCheckResults(results),
        results,
      };
      pushJobEvent(ctx, job, "没有缺失项，环境检测已通过", {
        state: "completion-check",
        ready: job.completionCheck.summary.ready,
        blockingIds: job.completionCheck.summary.blockingIds,
      });
      job.completedAt = new Date().toISOString();
      await persistJobSnapshot(ctx, job);
      return;
    }

    for (const item of selected) {
      updateJobItem(job, item, "queued", `${item.name} 已加入安装队列`);
    }

    let completed = 0;
    for (const item of selected) {
      const plan = installPlanForItem(manifest, item);
      updateJobItem(job, item, "queued", `等待安装 ${item.name}`, {
        source: plan.source,
        fallbackSource: plan.fallbackSource,
        sourceAttempts: plan.sourceAttempts,
        readyForRealInstall: plan.validation.readyForRealInstall,
        missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
      });
      pushJobEvent(ctx, job, `${item.name} 等待安装`, {
        itemId: item.id,
        state: "queued",
        installScope: item.installScope || "",
        retryable: item.recovery?.retryable !== false,
      });
      await delay(220);

      const primaryAttempt = plan.sourceAttempts[0];
      updateJobItem(job, item, "downloading", `优先使用国内源：${primaryAttempt.action}`, {
        source: primaryAttempt.source,
        fallbackSource: plan.fallbackSource,
        activeSource: primaryAttempt.source,
        sourceAttempts: plan.sourceAttempts,
        readyForRealInstall: plan.validation.readyForRealInstall,
        missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
      });
      pushJobEvent(ctx, job, `正在准备 ${item.name} 国内源`, {
        itemId: item.id,
        state: "downloading",
        source: primaryAttempt.source,
        sourceName: primaryAttempt.sourceName,
        action: primaryAttempt.action,
        timeoutMs: primaryAttempt.timeoutMs,
        readyForRealInstall: primaryAttempt.readyForRealInstall,
        sourceAttempts: plan.sourceAttempts,
        missingBeforeRealInstall: primaryAttempt.issues,
      });
      await delay(260);

      if (plan.validation.missingBeforeRealInstall.length) {
        pushJobEvent(ctx, job, `${item.name} 真实安装字段未补齐，dry-run 仅验证队列`, {
          itemId: item.id,
          state: "downloading",
          missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
        });
        await delay(160);
      }

      const fallbackAttempt = plan.sourceAttempts[1];
      if (fallbackAttempt && primaryAttempt.result !== "ready") {
        updateJobItem(job, item, "downloading", `国内源未就绪，自动切换国外源：${fallbackAttempt.action}`, {
          source: primaryAttempt.source,
          fallbackSource: fallbackAttempt.source,
          activeSource: fallbackAttempt.source,
          sourceAttempts: plan.sourceAttempts,
          readyForRealInstall: plan.validation.readyForRealInstall,
          missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
        });
        pushJobEvent(ctx, job, `${item.name} 国内源未就绪，dry-run 自动切换国外源`, {
          itemId: item.id,
          state: "downloading",
          source: fallbackAttempt.source,
          sourceName: fallbackAttempt.sourceName,
          action: fallbackAttempt.action,
          timeoutMs: fallbackAttempt.timeoutMs,
          readyForRealInstall: fallbackAttempt.readyForRealInstall,
          missingBeforeRealInstall: fallbackAttempt.issues,
        });
        await delay(180);
      }

      updateJobItem(job, item, "installing", `正在安装 ${item.name}（开发版模拟，真实安装未开启）`, {
        source: plan.source,
        fallbackSource: plan.fallbackSource,
        activeSource: fallbackAttempt && primaryAttempt.result !== "ready" ? fallbackAttempt.source : primaryAttempt.source,
        sourceAttempts: plan.sourceAttempts,
        readyForRealInstall: plan.validation.readyForRealInstall,
        missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
      });
      pushJobEvent(ctx, job, `正在安装 ${item.name}`, {
        itemId: item.id,
        state: "installing",
        realInstallEnabled: false,
      });
      await delay(300);

      if (simulateFailureSet.has(item.id)) {
        const failureMessage = `${item.name} dry-run 模拟安装失败`;
        const verifyResult = buildVerifyResult(item, false, "dry-run", failureMessage);
        updateJobItem(job, item, "failed", failureMessage, {
          source: plan.source,
          fallbackSource: plan.fallbackSource,
          activeSource: fallbackAttempt && primaryAttempt.result !== "ready" ? fallbackAttempt.source : primaryAttempt.source,
          sourceAttempts: plan.sourceAttempts,
          readyForRealInstall: plan.validation.readyForRealInstall,
          missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
          verifyResult,
          simulated: true,
        });
        job.status = "failed";
        job.resumeState = "retryable";
        job.error = failureMessage;
        job.completedAt = new Date().toISOString();
        pushJobEvent(ctx, job, failureMessage, {
          itemId: item.id,
          state: "failed",
          simulated: true,
          retryable: item.recovery?.retryable !== false,
          verifyResult,
        });
        await persistJobSnapshot(ctx, job);
        return;
      }

      const verifyingResult = buildVerifyResult(item, false, "dry-run", "校验进行中");
      updateJobItem(job, item, "verifying", `正在校验 ${item.name}`, {
        source: plan.source,
        fallbackSource: plan.fallbackSource,
        activeSource: fallbackAttempt && primaryAttempt.result !== "ready" ? fallbackAttempt.source : primaryAttempt.source,
        sourceAttempts: plan.sourceAttempts,
        verify: item.verify || {},
        verifyResult: verifyingResult,
      });
      pushJobEvent(ctx, job, `${item.name} 安装完成，正在校验`, {
        itemId: item.id,
        state: "verifying",
        verify: item.verify || {},
        verifyResult: verifyingResult,
      });
      await delay(220);

      const verifyResult = buildVerifyResult(item, true, "dry-run", `${item.name} dry-run 校验通过`);
      updateJobItem(job, item, "installed_verified", `${item.name} dry-run 校验通过，真实安装前需补齐清单安全字段`, {
        source: plan.source,
        fallbackSource: plan.fallbackSource,
        activeSource: fallbackAttempt && primaryAttempt.result !== "ready" ? fallbackAttempt.source : primaryAttempt.source,
        sourceAttempts: plan.sourceAttempts,
        verify: item.verify || {},
        verifyResult,
        readyForRealInstall: plan.validation.readyForRealInstall,
        missingBeforeRealInstall: plan.validation.missingBeforeRealInstall,
      });
      completed += 1;
      job.progress = Math.round((completed / selected.length) * 100);
      pushJobEvent(ctx, job, `${item.name} dry-run 完成`, {
        itemId: item.id,
        state: "installed_verified",
        progress: job.progress,
        readyForRealInstall: plan.validation.readyForRealInstall,
        verifyResult,
      });
    }

    job.progress = 100;
    job.currentItem = null;
    job.currentItemName = "";
    pushJobEvent(ctx, job, "一键安装 dry-run 完成，准备重新检测");
    const completionCheck = await checkAll(ctx);
    job.completionCheck = {
      checkedAt: new Date().toISOString(),
      manifestVersion: completionCheck.manifest.version,
      summary: completionCheck.summary,
      results: completionCheck.results,
    };
    pushJobEvent(ctx, job, job.completionCheck.summary.ready ? "安装后复检通过" : "安装后复检仍有缺失", {
      state: "completion-check",
      ready: job.completionCheck.summary.ready,
      blockingIds: job.completionCheck.summary.blockingIds,
    });
    job.status = "completed";
    job.resumeState = "completed";
    job.completedAt = new Date().toISOString();
    await persistJobSnapshot(ctx, job);
  } catch (error) {
    job.status = "failed";
    job.resumeState = "retryable";
    job.error = error.message;
    job.completedAt = new Date().toISOString();
    pushJobEvent(ctx, job, `安装队列失败：${error.message}`, { state: "failed" });
    await persistJobSnapshot(ctx, job);
  }
}

async function handleManifest(ctx, response) {
  const manifest = await loadManifest(ctx);
  sendJson(response, 200, { ok: true, manifest });
}

async function handleManifestValidate(ctx, response) {
  const manifest = await loadManifest(ctx);
  sendJson(response, 200, { ok: true, validation: validateManifestForRealInstall(manifest) });
}

async function handleCheck(ctx, response) {
  const { manifest, results, summary } = await checkAll(ctx);
  sendJson(response, 200, {
    ok: true,
    manifestVersion: manifest.version,
    realInstallEnabled: manifest.realInstallEnabled === true,
    summary,
    results,
  });
}

function runLaunchPreflight(invocation, timeoutMs = 15000) {
  return new Promise((resolvePreflight) => {
    const child = spawn(invocation.preflight.command, invocation.preflight.args, {
      cwd: invocation.cwd,
      shell: false,
      windowsHide: invocation.preflight.windowsHide !== false,
      windowsVerbatimArguments: invocation.preflight.windowsVerbatimArguments === true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePreflight({
        ...result,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      });
    };
    const timer = setTimeout(() => {
      child.kill();
      finish({ ok: false, timedOut: true, error: "launch-preflight-timeout" });
    }, timeoutMs);

    child.stdout?.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      finish({ ok: false, error: errorMessage(error) });
    });
    child.on("close", (code) => {
      finish({ ok: code === 0, code });
    });
  });
}

async function handleToolLaunch(ctx, request, response) {
  const payload = await readJson(request);
  const toolId = normalizeLaunchableToolId(payload.toolId || payload.id);
  const invocation = buildLaunchableToolTerminalInvocation(toolId, {
    root: ctx.root,
    userHome: homedir(),
  });

  if (!invocation.allowed) {
    sendJson(response, invocation.error === "unsupported-platform" ? 501 : 400, {
      ok: false,
      ...invocation,
    });
    return;
  }

  const preflight = await runLaunchPreflight(invocation);
  if (!preflight.ok) {
    rememberLog(ctx, "tool launch preflight failed", {
      toolId: invocation.toolId,
      code: preflight.code ?? null,
      error: preflight.error || "",
      stderr: preflight.stderr || "",
    });
    sendJson(response, 409, {
      ok: false,
      toolId: invocation.toolId,
      name: invocation.name,
      error: preflight.error || "tool-preflight-failed",
      detail: preflight.stderr || preflight.stdout || `${invocation.name} command did not pass launch preflight.`,
      preflight,
    });
    return;
  }

  try {
    const child = spawn(invocation.command, invocation.args, {
      cwd: invocation.cwd,
      shell: invocation.shell === true,
      detached: invocation.detached === true,
      windowsHide: invocation.windowsHide === true,
      windowsVerbatimArguments: invocation.windowsVerbatimArguments === true,
      stdio: "ignore",
    });
    child.unref();
    rememberLog(ctx, "tool launched", {
      toolId: invocation.toolId,
      name: invocation.name,
      pid: child.pid,
      mode: invocation.mode,
      preflightOutput: preflight.stdout || preflight.stderr || "",
    });
    sendJson(response, 200, {
      ok: true,
      toolId: invocation.toolId,
      name: invocation.name,
      pid: child.pid,
      mode: invocation.mode,
      preflight: {
        ok: true,
        code: preflight.code,
        output: preflight.stdout || preflight.stderr || "",
      },
      message: `${invocation.name} launch command sent to a real Windows terminal.`,
    });
  } catch (error) {
    rememberLog(ctx, "tool launch failed", {
      toolId: invocation.toolId,
      error: errorMessage(error),
    });
    sendJson(response, 500, {
      ok: false,
      toolId: invocation.toolId,
      name: invocation.name,
      error: errorMessage(error),
    });
  }
}

async function handleInstallPreflight(ctx, request, response) {
  const payload = request.method === "POST" ? await readJson(request) : {};
  const targetIds = Array.isArray(payload.ids) ? payload.ids : [];
  const { manifest, results, summary } = await checkAll(ctx);
  const preflight = buildInstallPreflight(manifest, results, targetIds);
  sendJson(response, 200, {
    ok: true,
    checkSummary: summary,
    installCapabilities: buildInstallCapabilities(manifest, { root: ctx.root }),
    preflight,
  });
}

function controlledPreviewResultsFromPayload(payload = {}, fallbackResults = []) {
  if (!Array.isArray(payload.results)) return fallbackResults;
  return payload.results
    .filter((item) => item && typeof item.id === "string" && item.id.trim())
    .map((item) => ({
      id: item.id.trim(),
      name: typeof item.name === "string" ? item.name : item.id.trim(),
      state: typeof item.state === "string" ? item.state : "unknown",
      version: typeof item.version === "string" ? item.version : "",
      detail: typeof item.detail === "string" ? item.detail : "",
    }));
}

async function handleInstallCapabilities(ctx, response) {
  const manifest = await loadManifest(ctx);
  sendJson(response, 200, {
    ok: true,
    installCapabilities: buildInstallCapabilities(manifest, { root: ctx.root }),
  });
}

async function handleRealExecutorFlipChecklist(ctx, request, response) {
  const payload = request.method === "POST" ? await readJson(request) : {};
  const targetIds = Array.isArray(payload.targetIds) ? payload.targetIds : (Array.isArray(payload.ids) ? payload.ids : []);
  const { manifest, results, summary } = await checkAll(ctx);
  const previewResults = controlledPreviewResultsFromPayload(payload, results);
  const checklist = buildRealExecutorFlipChecklist(manifest, {
    ...payload,
    ...realInstallExecutionOptionsFromPayload(payload),
    targetIds,
    results: previewResults,
    root: ctx.root,
    releaseSmokeEvidence: payload.releaseSmokeEvidence,
    desktopSmokeEvidence: payload.desktopSmokeEvidence,
    releaseSmokeVerified: payload.releaseSmokeVerified === true,
    desktopSmokeVerified: payload.desktopSmokeVerified === true,
  });
  sendJson(response, 200, {
    ok: true,
    checkSummary: summary,
    previewResultCount: previewResults.length,
    previewResultsControlled: previewResults !== results,
    checklist,
  });
}

async function handleRealInstallAdmission(ctx, request, response) {
  const payload = request.method === "POST" ? await readJson(request) : {};
  const targetIds = Array.isArray(payload.targetIds) ? payload.targetIds : (Array.isArray(payload.ids) ? payload.ids : []);
  const { manifest, results, summary } = await checkAll(ctx);
  const previewResults = controlledPreviewResultsFromPayload(payload, results);
  const options = {
    ...payload,
    ...realInstallExecutionOptionsFromPayload(payload),
    targetIds,
    results: previewResults,
    root: ctx.root,
    runId: payload.runId || "admission-preview-run",
    freshEnvironmentCheckReady: true,
  };
  const admission = buildRealInstallAdmission(manifest, previewResults, targetIds, options);
  sendJson(response, 200, {
    ok: true,
    checkSummary: summary,
    previewResultCount: previewResults.length,
    previewResultsControlled: previewResults !== results,
    admission,
  });
}

async function handleRealInstallPlan(ctx, request, response) {
  const payload = request.method === "POST" ? await readJson(request) : {};
  const targetIds = Array.isArray(payload.targetIds) ? payload.targetIds : (Array.isArray(payload.ids) ? payload.ids : []);
  const { manifest, results, summary } = await checkAll(ctx);
  const previewResults = controlledPreviewResultsFromPayload(payload, results);
  const plan = buildRealInstallExecutionPlan(manifest, previewResults, targetIds, {
    ...realInstallExecutionOptionsFromPayload(payload),
    freshEnvironmentCheckReady: true,
    root: ctx.root,
  });
  const admission = buildRealInstallAdmission(manifest, previewResults, targetIds, {
    ...realInstallExecutionOptionsFromPayload(payload),
    targetIds,
    results: previewResults,
    root: ctx.root,
    plan,
    runId: plan.runId || "admission-preview-run",
    freshEnvironmentCheckReady: true,
  });
  sendJson(response, 200, {
    ok: true,
    checkSummary: summary,
    previewResultCount: previewResults.length,
    previewResultsControlled: previewResults !== results,
    admission,
    plan,
  });
}

function requestsRealInstall(payload = {}) {
  return payload.realInstall === true ||
    payload.realInstallEnabled === true ||
    payload.mode === "real" ||
    payload.mode === "real-install";
}

function createBlockedRealInstallJob(ctx, targetIds, manifest, results, options = {}) {
  const requestedTargetIds = normalizeTargetIds(targetIds);
  const expandedTargetIds = expandTargetIdsWithDependencies(manifest, requestedTargetIds);
  const requestedSet = new Set(requestedTargetIds);
  const dependencyTargetIds = requestedTargetIds.length
    ? expandedTargetIds.filter((id) => !requestedSet.has(id))
    : [];
  const job = createInstallJob(ctx, {
    mode: "real-install-blocked",
    requestedTargetIds,
    expandedTargetIds,
    dependencyTargetIds,
    resumeState: "not-started",
    realInstallEnabled: false,
    realInstallBlocked: true,
  });
  const plan = buildRealInstallExecutionPlan(manifest, results, requestedTargetIds, {
    ...options,
    runId: job.runId,
    freshEnvironmentCheckReady: options.freshEnvironmentCheckReady === true,
    root: ctx.root,
  });
  const admission = buildRealInstallAdmission(manifest, results, requestedTargetIds, {
    ...options,
    runId: job.runId,
    plan,
    results,
    targetIds: requestedTargetIds,
    includeBlockedSnapshot: true,
    root: ctx.root,
    freshEnvironmentCheckReady: options.freshEnvironmentCheckReady === true,
  });
  const blockedSnapshot = admission.blockedSnapshot || buildRealInstallBlockedSnapshot(plan, { runId: job.runId });
  job.status = "failed";
  job.progress = 0;
  job.currentItem = null;
  job.currentItemName = "";
  job.error = admission.message || plan.gate?.message || "Real install is blocked before execution.";
  job.realInstallAdmission = admission;
  job.realInstallPlan = plan;
  job.realInstallLockPlan = buildRealInstallRunLockPlan(plan, {
    ...options,
    runId: job.runId,
    snapshotPath: job.snapshotPath || "",
  });
  job.blockedSnapshot = blockedSnapshot;
  job.completedAt = new Date().toISOString();
  pushJobEvent(ctx, job, "Real install request blocked before execution; no download, installer, npm, PATH, or system mutation was started.", {
    state: "blocked",
    realInstallBlocked: true,
    blockers: plan.gate?.blockers || [],
    admission,
  });
  return { job, plan, admission, blockedSnapshot };
}

function statusForBlockedRealInstall(plan = {}) {
  const blockers = plan.gate?.blockers || [];
  const blockerTypes = blockers.map((blocker) => blocker.type || "");
  if (blockerTypes.some((type) => [
    "user-authorization-missing",
    "desktop-one-click-origin-missing",
    "authorization-ticket-missing",
    "authorization-run-id-missing",
    "authorization-ticket-not-executable",
  ].includes(type))) {
    return 403;
  }
  return 409;
}

async function handleInstall(ctx, request, response) {
  const activeJob = activeInstallJobSnapshot(ctx);
  if (activeJob) {
    sendJson(response, 409, {
      ok: false,
      error: "已有安装任务正在运行，请等待完成后再试",
      activeJob,
    });
    return;
  }

  const payload = await readJson(request);
  const targetIds = Array.isArray(payload.ids) ? payload.ids : [];
  if (requestsDownloadOnly(payload)) {
    const job = createInstallJob(ctx, {
      mode: "download-only",
      requestedTargetIds: Array.isArray(targetIds)
        ? [...new Set(targetIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))]
        : [],
      downloadOnly: {
        enabled: payload.downloadEnabled === true || payload.enableDownload === true || payload.fixtureDownloadEnabled === true,
        externalNetworkEnabled: false,
        startedAt: null,
        completedAt: null,
        summary: null,
      },
    });
    ctx.jobs.set(job.id, job);
    await persistJobSnapshot(ctx, job);
    runDownloadOnlyInstallJob(ctx, job, targetIds, downloadOnlyOptionsFromPayload(payload));
    sendJson(response, 202, { ok: true, job: jobSnapshot(job) });
    return;
  }
  if (requestsRealInstall(payload)) {
    const { manifest, results, summary } = await checkAll(ctx);
    const executionOptions = realInstallExecutionOptionsFromPayload(payload);
    const runtimeAdmissionOptions = {
      ...executionOptions,
      executorRuntimeEnabled: true,
    };
    const requestedTargetIds = normalizeTargetIds(targetIds);
    const expandedTargetIds = expandTargetIdsWithDependencies(manifest, requestedTargetIds);
    const requestedSet = new Set(requestedTargetIds);
    const dependencyTargetIds = requestedTargetIds.length
      ? expandedTargetIds.filter((id) => !requestedSet.has(id))
      : [];
    const preAdmissionRunId = randomUUID();
    const preAdmissionPlan = buildRealInstallExecutionPlan(manifest, results, requestedTargetIds, {
      ...runtimeAdmissionOptions,
      runId: preAdmissionRunId,
      freshEnvironmentCheckReady: true,
      root: ctx.root,
    });
    const preAdmission = buildRealInstallAdmission(manifest, results, requestedTargetIds, {
      ...runtimeAdmissionOptions,
      runId: preAdmissionRunId,
      plan: preAdmissionPlan,
      results,
      targetIds: requestedTargetIds,
      includeBlockedSnapshot: false,
      root: ctx.root,
      freshEnvironmentCheckReady: true,
    });
    if (preAdmissionPlan.allowed !== true || preAdmissionPlan.executorRuntimePlan?.canDispatch !== true) {
      const blocked = createBlockedRealInstallJob(ctx, requestedTargetIds, manifest, results, {
        ...runtimeAdmissionOptions,
        freshEnvironmentCheckReady: true,
      });
      ctx.jobs.set(blocked.job.id, blocked.job);
      await persistJobSnapshot(ctx, blocked.job);
      sendJson(response, statusForBlockedRealInstall(blocked.plan), {
        ok: false,
        error: "real-install-blocked-before-execution",
        checkSummary: summary,
        manifestRealInstallEnabled: manifest.realInstallEnabled === true,
        freshEnvironmentChecked: Array.isArray(results),
        admission: blocked.admission,
        plan: blocked.plan,
        blockedSnapshot: blocked.blockedSnapshot,
        lockPlan: blocked.job.realInstallLockPlan,
        job: jobSnapshot(blocked.job),
      });
      return;
    }
    const job = createInstallJob(ctx, {
      mode: "real-install",
      requestedTargetIds,
      expandedTargetIds,
      dependencyTargetIds,
      resumeState: "queued",
      realInstallEnabled: true,
    });
    ctx.jobs.set(job.id, job);
    await persistJobSnapshot(ctx, job);
    runExecutableRealInstallJob(ctx, job, targetIds, realInstallExecutionOptionsFromPayload({
      ...payload,
      runId: job.runId,
    }));
    sendJson(response, 202, {
      ok: true,
      checkSummary: summary,
      manifestRealInstallEnabled: manifest.realInstallEnabled === true,
      freshEnvironmentChecked: Array.isArray(results),
      job: jobSnapshot(job),
    });
    return;
  }

  const simulateFailureIds = Array.isArray(payload.simulateFailureIds)
    ? [...new Set(payload.simulateFailureIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))]
    : [];
  const manifest = await loadManifest(ctx);
  const requestedTargetIds = Array.isArray(targetIds)
    ? [...new Set(targetIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))]
    : [];
  const expandedTargetIds = expandTargetIdsWithDependencies(manifest, requestedTargetIds);
  const requestedSet = new Set(requestedTargetIds);
  const dependencyTargetIds = requestedTargetIds.length
    ? expandedTargetIds.filter((id) => !requestedSet.has(id))
    : [];
  const job = createInstallJob(ctx, {
    requestedTargetIds,
    expandedTargetIds,
    dependencyTargetIds,
    simulateFailureIds,
  });
  ctx.jobs.set(job.id, job);
  await persistJobSnapshot(ctx, job);
  runDryInstallJob(ctx, job, targetIds);
  sendJson(response, 202, { ok: true, job: jobSnapshot(job) });
}

function activeInstallJobSnapshot(ctx) {
  const activeStates = new Set(["queued", "running"]);
  const now = Date.now();
  const jobs = [];
  for (const job of ctx.jobs.values()) {
    if (!activeStates.has(job.status)) continue;
    const updatedAtMs = Date.parse(job.updatedAt || job.startedAt || "");
    const stale = Number.isFinite(updatedAtMs) && now - updatedAtMs > ACTIVE_INSTALL_JOB_STALE_MS;
    if (stale) {
      job.status = "failed";
      job.resumeState = "retryable";
      job.error = job.error || "安装任务长时间没有进展，已自动释放为可重试状态";
      job.completedAt = new Date().toISOString();
      pushJobEvent(ctx, job, "Install job became stale and was released for retry.", {
        state: "stale-released",
        staleMs: now - updatedAtMs,
        retryable: true,
      });
      continue;
    }
    jobs.push(job);
  }
  jobs.sort((a, b) => String(a.startedAt || "").localeCompare(String(b.startedAt || "")));
  return jobs.length ? jobSnapshot(jobs[0]) : null;
}

function createInstallJob(ctx, patch = {}) {
  const runId = patch.runId || randomUUID();
  const job = {
    id: randomUUID(),
    runId,
    status: "queued",
    progress: 0,
    currentItem: null,
    currentItemName: "",
    results: [],
    items: [],
    events: [],
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    resumeState: "queued",
    resumeFromRunId: null,
    requestedTargetIds: [],
    expandedTargetIds: [],
    dependencyTargetIds: [],
    simulateFailureIds: [],
    completionCheck: null,
    ...patch,
  };
  job.snapshotPath = jobFilePath(ctx, job);
  Object.defineProperty(job, "ctx", {
    value: ctx,
    enumerable: false,
    configurable: true,
  });
  return job;
}

function handleJob(ctx, pathname, response) {
  const jobId = pathname.split("/").filter(Boolean).pop();
  const job = ctx.jobs.get(jobId);
  if (!job) {
    sendJson(response, 404, { ok: false, error: "安装任务不存在" });
    return;
  }
  sendJson(response, 200, { ok: true, job: jobSnapshot(job) });
}

function handleLogs(ctx, response) {
  sendJson(response, 200, { ok: true, logs: ctx.logs.slice(-80) });
}

async function latestInstallRuns(ctx, limit = 5) {
  try {
    const entries = await readdir(ctx.installRunsDir, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => join(ctx.installRunsDir, entry.name));
    const snapshots = [];
    for (const file of files) {
      try {
        const snapshot = JSON.parse(await readFile(file, "utf8"));
        snapshots.push({ ...snapshot, snapshotPath: file });
      } catch {
        // Ignore malformed development snapshots.
      }
    }
    return snapshots
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))
      .slice(0, limit);
  } catch {
    return [];
  }
}

function safeDiagnosticsTimestamp(value = new Date().toISOString()) {
  return String(value || new Date().toISOString()).replace(/[:.]/g, "-");
}

async function pathExists(filePath) {
  try {
    statSync(filePath);
    return true;
  } catch {
    return false;
  }
}

async function countArtifacts(rootPath) {
  try {
    const entries = await readdir(rootPath, { withFileTypes: true });
    let count = entries.length;
    for (const entry of entries) {
      if (entry.isDirectory()) {
        count += await countArtifacts(join(rootPath, entry.name));
      }
    }
    return count;
  } catch {
    return 0;
  }
}

async function copyDiagnosticsArtifact(source, destination, options = {}) {
  const exists = await pathExists(source);
  await mkdir(resolve(destination, ".."), { recursive: true });
  if (!exists) {
    const placeholderCreated = options.placeholderDirectory === true;
    if (options.placeholderDirectory === true) {
      await mkdir(destination, { recursive: true });
    }
    return { copied: false, source, destination, itemCount: 0, placeholderCreated };
  }
  await cp(source, destination, { recursive: true, force: true });
  return {
    copied: true,
    source,
    destination,
    itemCount: await countArtifacts(source),
    placeholderCreated: false,
  };
}

async function writeSidecarDiagnosticsBundle(ctx, report = {}, generatedAt = new Date().toISOString()) {
  await mkdir(ctx.diagnosticsDir, { recursive: true });
  const stamp = safeDiagnosticsTimestamp(generatedAt);
  const diagnosticsBundleDir = join(ctx.diagnosticsDir, `desktop-diagnostics-${stamp}`);
  await mkdir(diagnosticsBundleDir, { recursive: true });

  const reportFileName = `diagnostics-${stamp}.json`;
  const reportPath = join(diagnosticsBundleDir, reportFileName);
  await writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");

  const runtimeArtifacts = [];
  for (const name of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
    runtimeArtifacts.push({
      name,
      ...(await copyDiagnosticsArtifact(join(ctx.runtimeDir, name), join(diagnosticsBundleDir, name), {
        placeholderDirectory: true,
      })),
    });
  }

  for (const fileName of ["app.log", "desktop-startup-diagnostics.json"]) {
    runtimeArtifacts.push({
      name: fileName,
      ...(await copyDiagnosticsArtifact(join(ctx.runtimeDir, fileName), join(diagnosticsBundleDir, fileName))),
    });
  }

  const runtimeArtifactsPath = join(diagnosticsBundleDir, "runtime-artifacts.json");
  const runtimeArtifactsReport = {
    mode: "sidecar-diagnostics-runtime-artifacts",
    generatedAt,
    runtimeDir: ctx.runtimeDir,
    diagnosticsDir: ctx.diagnosticsDir,
    artifacts: runtimeArtifacts,
  };
  await writeFile(runtimeArtifactsPath, JSON.stringify(runtimeArtifactsReport, null, 2), "utf8");

  const summaryLines = [
    "AI Code Hub sidecar diagnostics",
    `GeneratedAt=${generatedAt}`,
    `RuntimeDir=${ctx.runtimeDir}`,
    `DiagnosticsDir=${ctx.diagnosticsDir}`,
    `ReportPath=${reportPath}`,
    `RuntimeArtifactsPath=${runtimeArtifactsPath}`,
    `InstallRunsDir=${ctx.installRunsDir}`,
    `AppLogCopied=${runtimeArtifacts.some((entry) => entry.name === "app.log" && entry.copied === true)}`,
    `InstallRunsCopied=${runtimeArtifacts.some((entry) => entry.name === "install-runs" && entry.copied === true)}`,
    `CommandLogsCopied=${runtimeArtifacts.some((entry) => entry.name === "command-logs" && entry.copied === true)}`,
    `HandlerTransactionsCopied=${runtimeArtifacts.some((entry) => entry.name === "handler-transactions" && entry.copied === true)}`,
    `JobCount=${Array.isArray(report.jobs) ? report.jobs.length : 0}`,
    `InstallRunCount=${Array.isArray(report.installRuns) ? report.installRuns.length : 0}`,
  ];
  for (const artifact of runtimeArtifacts) {
    summaryLines.push(`Artifact.${artifact.name}.Copied=${artifact.copied};ItemCount=${artifact.itemCount};Source=${artifact.source}`);
  }
  const summaryPath = join(diagnosticsBundleDir, "SUMMARY.txt");
  await writeFile(summaryPath, `${summaryLines.join("\r\n")}\r\n`, "utf8");

  return {
    diagnosticsBundleDir,
    reportFileName,
    reportPath,
    summaryPath,
    runtimeArtifactsPath,
    runtimeArtifacts: runtimeArtifactsReport,
  };
}

async function readInstallRun(ctx, runId) {
  if (!runId || /[\\/]/.test(runId)) return null;
  try {
    const snapshot = JSON.parse(await readFile(join(ctx.installRunsDir, `${runId}.json`), "utf8"));
    return { ...snapshot, snapshotPath: join(ctx.installRunsDir, `${runId}.json`) };
  } catch {
    return null;
  }
}

function resumableIdsFromRun(run) {
  if (Array.isArray(run?.recoveryAvailability?.targetIds)) {
    return run.recoveryAvailability.targetIds.filter(Boolean);
  }
  return resumableItemsFromRun(run)
    .map((item) => item.id)
    .filter(Boolean);
}

async function handleLatestJobs(ctx, response) {
  const latest = [];
  for (const run of await latestInstallRuns(ctx, 10)) {
    latest.push(await attachRecoveryAvailability(ctx, run));
  }
  sendJson(response, 200, { ok: true, runs: latest });
}

async function handleResumeJob(ctx, pathname, response) {
  const activeJob = activeInstallJobSnapshot(ctx);
  if (activeJob) {
    sendJson(response, 409, {
      ok: false,
      error: "已有安装任务正在运行，请等待完成后再继续修复",
      activeJob,
    });
    return;
  }

  const parts = pathname.split("/").filter(Boolean);
  const runId = parts.at(-2);
  const previousSnapshot = await readInstallRun(ctx, runId);
  const previous = previousSnapshot ? await attachRecoveryAvailability(ctx, previousSnapshot) : null;
  if (!previous) {
    sendJson(response, 404, { ok: false, error: "未找到可继续修复的安装任务" });
    return;
  }

  const targetIds = resumableIdsFromRun(previous);
  const recoveryFromPrevious = previous.recoveryAvailability || buildSnapshotRecoveryAvailability(previous);
  const job = createInstallJob(ctx, {
    resumeFromRunId: previous.runId || runId,
    resumeState: "queued",
    recoveryFromPrevious,
    recoveryAvailability: {
      ...recoveryFromPrevious,
      runId: "",
      targetIds,
      itemCount: targetIds.length,
    },
  });
  ctx.jobs.set(job.id, job);
  await persistJobSnapshot(ctx, job);

  if (!targetIds.length) {
    job.status = "completed";
    job.progress = 100;
    job.resumeState = "completed";
    job.completedAt = new Date().toISOString();
    pushJobEvent(ctx, job, "最近安装任务没有失败项或未完成项，无需继续修复", {
      resumeFromRunId: previous.runId || runId,
    });
    await persistJobSnapshot(ctx, job);
    sendJson(response, 202, {
      ok: true,
      resumed: false,
      targetIds,
      previous,
      recoveryAvailability: job.recoveryAvailability,
      job: jobSnapshot(job),
    });
    return;
  }

  pushJobEvent(ctx, job, "继续修复上次未完成的环境项", {
    resumeFromRunId: previous.runId || runId,
    targetIds,
  });
  runDryInstallJob(ctx, job, targetIds);
  sendJson(response, 202, {
    ok: true,
    resumed: true,
    targetIds,
    previous,
    recoveryAvailability: job.recoveryAvailability,
    job: jobSnapshot(job),
  });
}

async function handleDiagnostics(ctx, response) {
  const generatedAt = new Date().toISOString();
  const installRuns = await latestInstallRuns(ctx, 10);
  const report = {
    ok: true,
    generatedAt,
    message: "Diagnostics bundle exported with summary, runtime artifacts, logs, install runs, command logs, and handler transactions when present.",
    runtimeDir: ctx.runtimeDir,
    logPath: ctx.logPath,
    installRunsDir: ctx.installRunsDir,
    logs: ctx.logs.slice(-120),
    jobs: Array.from(ctx.jobs.values()).map(jobSnapshot),
    installRuns,
  };
  const bundle = await writeSidecarDiagnosticsBundle(ctx, report, generatedAt);
  sendJson(response, 200, {
    ...report,
    fileName: bundle.reportFileName,
    filePath: bundle.reportPath,
    diagnosticsBundleDir: bundle.diagnosticsBundleDir,
    summaryPath: bundle.summaryPath,
    runtimeArtifactsPath: bundle.runtimeArtifactsPath,
    runtimeArtifacts: bundle.runtimeArtifacts,
  });
}

async function handleHealth(ctx, response) {
  try {
    const manifest = await loadManifest(ctx);
    sendJson(response, 200, {
      ok: true,
      service: "env-sidecar-dev",
      realInstallEnabled: manifest.realInstallEnabled === true,
      installCapabilities: buildInstallCapabilities(manifest, { root: ctx.root }),
      tokenRequired: Boolean(ctx.token),
      manifestReady: true,
      manifestPath: ctx.manifestPath,
      manifestVersion: manifest.version || "",
      manifestItemCount: Array.isArray(manifest.items) ? manifest.items.length : 0,
    });
  } catch (error) {
    sendJson(response, 503, {
      ok: false,
      service: "env-sidecar-dev",
      realInstallEnabled: false,
      tokenRequired: Boolean(ctx.token),
      manifestReady: false,
      manifestPath: ctx.manifestPath,
      error: `环境清单不可用：${error.message}`,
    });
  }
}

async function serveStatic(ctx, request, response) {
  if (!ctx.serveStaticFiles) {
    sendJson(response, 404, { ok: false, error: "Not found" });
    return;
  }

  const url = new URL(request.url, `http://${ctx.host}:${ctx.port}`);
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const requested = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(ctx.staticRoot, requested);

  try {
    const content = await readFile(filePath);
    response.writeHead(200, {
      "content-type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "cache-control": "no-store",
      ...corsHeaders(),
    });
    response.end(content);
  } catch {
    response.writeHead(404, corsHeaders());
    response.end("Not found");
  }
}

async function routeRequest(ctx, request, response) {
  const url = new URL(request.url, `http://${ctx.host}:${ctx.port}`);
  const pathname = url.pathname;

  if (request.method === "OPTIONS") {
    handleCorsPreflight(response);
    return;
  }

  if (!isAuthorized(ctx, request, pathname)) {
    sendJson(response, 401, { ok: false, error: "sidecar token 校验失败" });
    return;
  }

  if (request.method === "GET" && (pathname === "/health" || pathname === "/api/health")) {
    await handleHealth(ctx, response);
    return;
  }

  if (request.method === "GET" && (pathname === "/env/manifest" || pathname === "/api/env/manifest")) {
    await handleManifest(ctx, response);
    return;
  }

  if (request.method === "GET" && (pathname === "/env/manifest/validate" || pathname === "/api/env/manifest/validate")) {
    await handleManifestValidate(ctx, response);
    return;
  }

  if ((request.method === "GET" || request.method === "POST") && (pathname === "/env/check" || pathname === "/api/env/check")) {
    await handleCheck(ctx, response);
    return;
  }

  if (request.method === "POST" && (pathname === "/tools/launch" || pathname === "/api/tools/launch")) {
    await handleToolLaunch(ctx, request, response);
    return;
  }

  if ((request.method === "GET" || request.method === "POST") && (pathname === "/env/install/preflight" || pathname === "/api/env/install/preflight")) {
    await handleInstallPreflight(ctx, request, response);
    return;
  }

  if (request.method === "GET" && (pathname === "/env/install/capabilities" || pathname === "/api/env/install/capabilities")) {
    await handleInstallCapabilities(ctx, response);
    return;
  }

  if ((request.method === "GET" || request.method === "POST") && (pathname === "/env/install/real-executor-checklist" || pathname === "/api/env/install/real-executor-checklist")) {
    await handleRealExecutorFlipChecklist(ctx, request, response);
    return;
  }

  if ((request.method === "GET" || request.method === "POST") && (pathname === "/env/install/admission" || pathname === "/api/env/install/admission")) {
    await handleRealInstallAdmission(ctx, request, response);
    return;
  }

  if ((request.method === "GET" || request.method === "POST") && (pathname === "/env/install/plan" || pathname === "/api/env/install/plan")) {
    await handleRealInstallPlan(ctx, request, response);
    return;
  }

  if (request.method === "POST" && ["/env/install", "/api/env/install", "/env/repair", "/api/env/repair"].includes(pathname)) {
    await handleInstall(ctx, request, response);
    return;
  }

  if (request.method === "POST" && (/^\/api\/env\/jobs\/[^/]+\/resume$/.test(pathname) || /^\/env\/jobs\/[^/]+\/resume$/.test(pathname))) {
    await handleResumeJob(ctx, pathname, response);
    return;
  }

  if (request.method === "GET" && (pathname === "/env/jobs/latest" || pathname === "/api/env/jobs/latest")) {
    await handleLatestJobs(ctx, response);
    return;
  }

  if (request.method === "GET" && (/^\/api\/env\/jobs\/[^/]+$/.test(pathname) || /^\/env\/jobs\/[^/]+$/.test(pathname))) {
    handleJob(ctx, pathname, response);
    return;
  }

  if (request.method === "GET" && (pathname === "/logs/latest" || pathname === "/api/logs/latest")) {
    handleLogs(ctx, response);
    return;
  }

  if (request.method === "POST" && (pathname === "/diagnostics/export" || pathname === "/api/diagnostics/export")) {
    await handleDiagnostics(ctx, response);
    return;
  }

  await serveStatic(ctx, request, response);
}

function startDevSidecarFromCli(options = {}) {
  const sidecar = createDevSidecar(options);
  const server = sidecar.listen(() => {
    const address = server.address();
    const actualHost = address?.address || sidecar.ctx.host;
    const actualPort = address?.port || sidecar.ctx.port;
    const realInstallEnabled = manifestRealInstallEnabledForStartup(sidecar.ctx);
    rememberLog(sidecar.ctx, "env-sidecar-dev 已启动", {
      host: actualHost,
      port: actualPort,
      manifestPath: sidecar.ctx.manifestPath,
      runtimeDir: sidecar.ctx.runtimeDir,
      realInstallEnabled,
      tokenRequired: Boolean(sidecar.ctx.token),
    });
    console.log(JSON.stringify({
      ok: true,
      service: "env-sidecar-dev",
      host: actualHost,
      port: actualPort,
      baseUrl: `http://${actualHost}:${actualPort}`,
      manifestPath: sidecar.ctx.manifestPath,
      runtimeDir: sidecar.ctx.runtimeDir,
      realInstallEnabled,
      tokenRequired: Boolean(sidecar.ctx.token),
    }));
  });

  const shutdown = () => {
    rememberLog(sidecar.ctx, "env-sidecar-dev 正在关闭");
    sidecar.close(() => process.exit(0));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  return sidecar;
}

if (require.main === module) {
  startDevSidecarFromCli();
}

module.exports = {
  buildSpawnInvocation,
  buildLaunchableToolTerminalInvocation,
  compareVersions,
  commandsForItem,
  createDevSidecar,
  detectTimeoutForItem,
  expandTargetIdsWithDependencies,
  buildInstallPreflight,
  buildInstallCapabilities,
  buildInstallerExecutionContract,
  buildNpmExecutionContract,
  buildPathRepairContract,
  buildTransactionLogContract,
  buildRealCommandExecutionBoundaryContract,
  buildRealCommandExecutionBoundaryPlan,
  buildGuardedRealCommandRunnerPreflight,
  buildGuardedRealCommandRunnerPreflightPlan,
  buildGuardedRealCommandLogPreparation,
  buildGuardedRealCommandLogPreparationPlan,
  prepareGuardedRealCommandRunnerLogs,
  buildGuardedRealCommandSpawnGate,
  buildGuardedRealCommandSpawnGatePlan,
  buildGuardedRealCommandExecutionAudit,
  guardedCommandResultDecision,
  finalizeGuardedRealCommandRunnerLogs,
  buildGuardedCommandFixtureRunnerPlan,
  runGuardedCommandFixtureRunner,
  buildGuardedRealCommandRunnerPlan,
  buildGuardedRealCommandProcessSeal,
  runGuardedRealCommandRunner,
  runControlledGuardedRealCommandRunnerResult,
  buildFixtureNpmInstallPlan,
  buildFixturePathRepairPlan,
  buildFixtureTransactionLogPlan,
  buildManifestReadinessMatrix,
  buildRealInstallExecutionPlan,
  buildRealInstallExecutionGate,
  buildRealExecutorFlipChecklist,
  buildRealInstallAdmission,
  buildRealInstallGate,
  buildRealInstallStagePlan,
  buildRealInstallWorkOrder,
  buildRealInstallFallbackPlan,
  buildRealInstallRunnerPlan,
  buildRealInstallTransactionPlan,
  buildRealInstallRunnerAudit,
  buildRealInstallExecutorStageAudit,
  buildRealInstallExecutorTranscript,
  buildRealInstallExecutorHandlerMap,
  buildRealInstallExecutorDispatchPlan,
  buildRealInstallExecutorHandlerRegistry,
  buildRealInstallExecutorRuntimePlan,
  buildRealExecutorHandlerTransactionLogPlan,
  buildRuntimeFallbackResumeEvidence,
  buildRuntimeFallbackResumeEvidenceFromResumeHint,
  restoreRuntimeFallbackResumeEvidenceFromResumeHint,
  restorePersistedFallbackResumeEvidenceForStage,
  fallbackResumeEvidenceMatchesStage,
  runRealInstallExecutorHandler,
  updateRealExecutorRuntimeStateFromHandler,
  runRealInstallExecutorDispatchRuntime,
  buildRealInstallRunLockPlan,
  readRealInstallRunLock,
  realInstallRunLockExpired,
  acquireRealInstallRunLock,
  releaseRealInstallRunLock,
  buildRealInstallBlockedSnapshot,
  buildRealInstallStageDecisionPlan,
  buildRealInstallAuthorizationTicket,
  buildHttpDownloadRequestPlan,
  buildDownloadCachePlan,
  buildInstallerSpawnExecutionPlan,
  buildInstallerExitCodePolicy,
  classifyInstallerExitCode,
  decideRealInstallStageResult,
  downloadInstallerToCache,
  installPlanForItem,
  installerCommandForOperation,
  isPathInside,
  realInstallExecutorState,
  realInstallExecutionOptionsFromPayload,
  runRealInstallJob,
  safeFileNameForDownload,
  calculateFileHash,
  parseVersion,
  prepareAndVerifyCachedInstaller,
  prepareCachedInstallerFromFixture,
  buildFixtureCommandVerifyPlan,
  runFixtureCommandVerify,
  runFixtureInstallPipeline,
  runFixtureNpmInstallPipeline,
  runFixturePathRepairPipeline,
  runFixtureTransactionLogPipeline,
  runFixtureSourceAttemptSequence,
  runInstallerSpawnFixture,
  buildFixtureRunLockPlan,
  acquireFixtureRunLock,
  releaseFixtureRunLock,
  resolveWindowsCommand,
  splitCommand,
  startDevSidecarFromCli,
  summarizeCheckResults,
  validateManifestDependencies,
  validateManifestForRealInstall,
  verifyFileChecksum,
  versionRequirementStatus,
  webView2RegistryQueries,
};
