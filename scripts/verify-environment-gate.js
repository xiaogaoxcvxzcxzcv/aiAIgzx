const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const appFiles = [
  "src/app/app.js",
  "frontend/dist/src/app/app.js",
];

function read(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function includesAll(content, snippets) {
  return snippets.every((snippet) => content.includes(snippet));
}

function functionBody(content, name) {
  const start = content.indexOf(`function ${name}(`);
  if (start === -1) return "";
  const next = content.indexOf("\nasync function ", start + 1);
  const nextPlain = content.indexOf("\nfunction ", start + 1);
  const ends = [next, nextPlain].filter((index) => index !== -1);
  const end = ends.length ? Math.min(...ends) : content.length;
  return content.slice(start, end);
}

for (const file of appFiles) {
  const content = read(file);

  assert(
    includesAll(content, [
      "function canLeaveEnv(view)",
      'return view === "env" || state.checked;',
      "function canEnterView(view)",
      'return view === "env" || (state.checked && state.loggedIn);',
      "function ensureEnvironmentReady(",
      "if (state.checked) return true;",
      "state.pendingView = nextView;",
      "closeLogin();",
      'setView("env");',
    ]),
    `${file} should define the environment-first gate`,
  );

  assert(
    includesAll(content, [
      "} else if (!canEnterView(view)) {",
      "state.pendingView = view;",
      "openLogin(view);",
      'view = "env";',
    ]),
    `${file} should block main views when environment passed but login is missing`,
  );

  assert(
    includesAll(content, [
      "function canFinalizeEnvironmentReady()",
      "if (canUseLocalInstallFallback()) return true;",
      'state.desktopBootstrap?.shell === "wails-webview2"',
      "return Boolean(getSidecarBaseUrl());",
      "桌面环境服务未启动，无法确认环境通过",
    ]),
    `${file} should prevent desktop env completion when sidecar is missing`,
  );

  assert(
    content.includes('function openApiSettings(target = "claude")') &&
      content.includes('ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再设置 API 线路", "api")'),
    `${file} should block API setup before environment passes`,
  );

  assert(
    content.includes('function requireLogin(nextView = "api")') &&
      content.includes('if (!ensureEnvironmentReady("环境通过后再登录账号", nextView)) return false;'),
    `${file} should block login-required actions before environment passes`,
  );

  assert(
    content.includes('function openLogin(nextView = "api")') &&
      content.includes('ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再登录", nextView)'),
    `${file} should block opening login before environment passes`,
  );

  assert(
    content.includes("function finishLogin(") &&
      content.includes('ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再登录", state.pendingView || "api")') &&
      content.includes("return true;"),
    `${file} should block all login completion paths before environment passes`,
  );

  assert(
    content.includes("function finishEnvironmentReady()") &&
      content.includes('state.pendingView = state.pendingView || "api";') &&
      content.includes('setView("env");') &&
      content.includes('openLogin(state.pendingView || "api");'),
    `${file} should open login flow without entering main views after environment passes`,
  );

  assert(
    content.includes("function submitRegister()") &&
      content.includes('ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再注册登录", state.pendingView || "account")'),
    `${file} should block register completion before environment passes`,
  );

  assert(
    content.includes("function demoLogin()") &&
      content.includes('ensureEnvironmentReady("请先完成环境检测和一键安装，环境通过后再登录", state.pendingView || "api")'),
    `${file} should block demo login before environment passes`,
  );

  assert(
    content.includes("function restoreSession()") &&
      content.includes("if (!state.checked) {") &&
      content.includes("state.loggedIn = false;") &&
      content.includes("state.user = null;") &&
      content.includes('$("#globalStatus").textContent = "请先完成环境检测";'),
    `${file} should refuse stored sessions before environment passes`,
  );

  assert(
    content.includes("function scheduleInitialEnvironmentCheck()") &&
      content.includes("envAutoCheckStarted") &&
      content.includes('document.body.dataset.view === "env"') &&
      content.includes("runCheck();"),
    `${file} should automatically start the first environment check`,
  );

  assert(
    content.includes("await loadEnvironmentManifest();") &&
      content.indexOf("await loadEnvironmentManifest();") < content.indexOf("scheduleInitialEnvironmentCheck();"),
    `${file} should render manifest-driven environment rows before auto check`,
  );

  assert(
    content.includes("envManifestLoadFailed") &&
      content.includes("!state.envManifestLoadFailed") &&
      content.includes("桌面环境服务未启动，无法读取环境清单"),
    `${file} should stop auto check when desktop manifest loading fails`,
  );

  const runCheckBody = functionBody(content, "runCheck");
  const repairBody = functionBody(content, "repairEnvironment");
  assert(
    content.includes("function ensureEnvironmentManifestLoaded()") &&
      content.includes("桌面环境服务未启动，无法检测或一键安装") &&
      runCheckBody.includes("if (!ensureEnvironmentManifestLoaded()) return;") &&
      repairBody.includes("if (!ensureEnvironmentManifestLoaded()) return;"),
    `${file} should block manual check/install when manifest loading failed`,
  );

  assert(
    content.includes("envCheckRunning") &&
      content.includes("envInstallRunning") &&
      content.includes("if (state.envCheckRunning || state.envInstallRunning) return;") &&
      content.includes("if (state.envInstallRunning || state.envCheckRunning) return;"),
    `${file} should prevent concurrent environment check/install runs`,
  );
}

console.log("PASS environment-first UI gate verified");
