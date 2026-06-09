const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const mainGo = read("main.go");
const appGo = read("app.go");
const wailsConfig = JSON.parse(read("wails.json"));
const sourceBridge = read("src/app/desktop-bridge.js");
const distBridge = read("frontend/dist/src/app/desktop-bridge.js");
const readme = read("README.md");
const readmeText = read("README.txt");
const desktopPlan = read("docs/desktop-development-plan.md");
const desktopPlanText = read("docs/desktop-development-plan.txt");
const sidecarReadme = read("sidecars/README.md");
const sidecarSource = read("sidecar-src/dev-sidecar.js");

assert(exists("go.mod"), "go.mod should exist");
assert(read("go.mod").includes("github.com/wailsapp/wails/v2"), "go.mod should depend on Wails v2");

assert(mainGo.includes("//go:embed all:frontend/dist"), "main.go should embed frontend/dist");
assert(mainGo.includes("AssetServer:") && mainGo.includes("assetserver.Options{Assets: assets}"), "main.go should serve embedded assets");
assert(mainGo.includes("OnStartup:") && mainGo.includes("app.startup"), "main.go should wire app startup");
assert(mainGo.includes("OnShutdown:") && mainGo.includes("app.shutdown"), "main.go should wire app shutdown");
assert(mainGo.includes("Bind: []interface{}") && mainGo.includes("app,"), "main.go should bind App methods to Wails");
assert(mainGo.includes("Width:") && mainGo.includes("Height:") && mainGo.includes("MinWidth:") && mainGo.includes("MinHeight:"), "main.go should define stable window dimensions");
assert(mainGo.includes("--smoke-bootstrap"), "main.go should expose a desktop bootstrap smoke mode");
assert(mainGo.includes("runSmokeBootstrap"), "main.go should run bootstrap smoke without opening the GUI");
assert(mainGo.includes("--smoke-keepalive-ms="), "main.go should allow smoke sidecar keepalive for API checks");
assert(mainGo.includes("//go:embed env/manifest.json sidecars/env-sidecar.exe"), "main.go should embed release manifest and sidecar for exe-only customer launches");

assert(wailsConfig["frontend:dev:serverUrl"] === "http://127.0.0.1:18777/frontend/dist/index.html", "wails.json should point dev server at frontend/dist");
assert(wailsConfig.outputfilename === "AI-Toolbox", "wails.json should produce AI-Toolbox output filename");

assert(appGo.includes('DefaultView:        "env"'), "desktop bootstrap should default to env view");
assert(appGo.includes("EnvironmentFirst:   true"), "desktop bootstrap should mark environmentFirst true");
assert(appGo.includes('InstallMode:        "real-install"'), "desktop bootstrap should expose gated real install mode");
assert(appGo.includes("RealInstallEnabled: true"), "desktop bootstrap should enable real install only through the desktop one-click gate");
assert(appGo.includes("DevFallbackAllowed: false"), "desktop bootstrap should not allow local fallback simulation");
assert(appGo.includes('Shell:              "wails-webview2"'), "desktop bootstrap should identify Wails/WebView2 shell");
assert(appGo.includes("func (a *App) GetDesktopBootstrap()"), "App should expose GetDesktopBootstrap");
assert(appGo.includes("func (a *App) ensureSidecarStarted()"), "App should have a synchronized sidecar startup guard");
assert(appGo.includes("sidecarMu") && appGo.includes("sidecarAttempted"), "sidecar startup guard should prevent duplicate launches");
assert(appGo.includes("func (a *App) startup(ctx context.Context)") && appGo.includes("a.ensureSidecarStarted()"), "Wails startup should ensure sidecar starts");
assert(appGo.includes("func (a *App) GetSidecarConfig() SidecarConfig") && appGo.includes("a.ensureSidecarStarted()"), "GetSidecarConfig should ensure sidecar is started before returning config");
assert(appGo.includes("sidecar := a.GetSidecarConfig()") && appGo.includes("Sidecar:            sidecar"), "GetDesktopBootstrap should return the latest ensured sidecar config");
assert(appGo.includes("func (a *App) GetDefaultView() string") && appGo.includes('return "env"'), "App should expose default env view");
assert(appGo.includes("func (a *App) GetSidecarConfig()"), "App should expose sidecar config");
assert(appGo.includes('DiagnosticsPath') && appGo.includes('json:"diagnosticsPath"'), "sidecar config should expose desktop startup diagnostics path");
assert(appGo.includes('StdoutLogPath') && appGo.includes('json:"stdoutLogPath"'), "sidecar config should expose sidecar stdout log path");
assert(appGo.includes('StderrLogPath') && appGo.includes('json:"stderrLogPath"'), "sidecar config should expose sidecar stderr log path");

assert(appGo.includes("startSidecarIfAvailable"), "App should attempt sidecar startup");
assert(appGo.includes("writeDesktopStartupDiagnostic"), "App should write desktop startup diagnostics");
assert(appGo.includes('stage":          stage') || appGo.includes('"stage"'), "desktop startup diagnostics should include stage");
assert(appGo.includes("sidecarPathCandidateStatuses"), "desktop startup diagnostics should include sidecar candidate statuses");
assert(appGo.includes("openSidecarLogFiles"), "App should capture sidecar stdout and stderr logs");
assert(appGo.includes("type SidecarLaunchSpec struct"), "App should use a sidecar launch spec");
assert(appGo.includes("resolveSidecarLaunchSpec"), "App should resolve sidecar launch command");
assert(appGo.includes('filepath.Join(".", "sidecars", "env-sidecar.exe")'), "App should look for sidecars/env-sidecar.exe");
assert(appGo.includes('filepath.Join(base, "sidecars", "env-sidecar.exe")'), "App should look beside packaged executable for sidecar");
assert(appGo.includes("materializeEmbeddedReleaseSidecar"), "App should materialize the embedded release sidecar when external files are missing");
assert(appGo.includes('Mode:    "managed-embedded-env-sidecar"'), "embedded release sidecar mode should be explicit");
assert(appGo.includes('filepath.Join(appRuntimeDir(), "embedded-release"'), "embedded release files should be materialized under the app runtime dir");
assert(appGo.includes("embeddedReleaseHash"), "embedded release materialization should be content-hash isolated");
assert(appGo.includes('filepath.Join(".", "sidecar-src", "dev-sidecar.js")'), "App should support development Node sidecar script");
assert(appGo.includes('exec.LookPath("node")'), "App should find node for development sidecar");
assert(appGo.includes('Mode:    "managed-env-sidecar"'), "release sidecar launch spec should keep managed-env-sidecar mode");
assert(appGo.includes('Mode:    "managed-dev-node-sidecar"'), "development sidecar launch spec should expose managed-dev-node-sidecar mode");
assert(appGo.includes("func appRootForSidecar"), "App should resolve release app root separately from sidecar dir");
assert(appGo.includes('filepath.Base(sidecarDir) == "sidecars"'), "App should treat sidecars/env-sidecar.exe as living under app root");
assert(appGo.includes("return filepath.Dir(sidecarDir)"), "App should point sidecars/env-sidecar.exe at parent app root for env/manifest.json");
assert(appGo.includes('HOST=127.0.0.1'), "App should force sidecar to localhost");
assert(appGo.includes('"PORT="+strconv.Itoa(port)'), "App should inject random sidecar port");
assert(appGo.includes('"AI_TOOLBOX_SIDECAR_TOKEN="+a.token'), "App should inject sidecar token");
assert(appGo.includes("func appRuntimeDir() string"), "App should resolve a sidecar runtime directory");
assert(appGo.includes('os.Getenv("AI_TOOLBOX_RUNTIME_DIR")'), "App should allow isolated runtime dirs for smoke verification");
assert(appGo.includes('"AI_TOOLBOX_RUNTIME_DIR="+config.RuntimeDir'), "App should inject sidecar runtime directory");
assert(appGo.includes('"AI_TOOLBOX_APP_ROOT="+spec.AppRoot'), "App should inject sidecar app root directory");
assert(appGo.includes('"AI_TOOLBOX_MANIFEST_PATH="+filepath.Join(spec.AppRoot, "env", "manifest.json")'), "App should inject explicit manifest path");
assert(appGo.includes("AppRoot string"), "sidecar launch spec should include app root");
assert(appGo.includes("AppRoot") && appGo.includes('json:"appRoot"'), "sidecar config should expose app root for release verification");
assert(appGo.includes("ManifestPath") && appGo.includes('json:"manifestPath"'), "sidecar config should expose manifest path for release verification");
assert(appGo.includes("pickLocalPort()"), "App should choose a local random port");
assert(/TokenRequired:\s+true/.test(appGo), "sidecar config should require token");
assert(/HealthPath:\s+"\/health"/.test(appGo), "sidecar config should expose health path");
assert(appGo.includes("DevFallbackAllowed: false"), "reserved sidecar config should not allow simulated env pass");
assert(appGo.includes('"net/http"'), "App should use HTTP health checks before exposing sidecar");
assert(appGo.includes('"encoding/json"'), "App should decode sidecar health JSON");
assert(appGo.includes("type SidecarHealthResponse struct"), "App should define sidecar health response contract");
assert(appGo.includes("ManifestReady bool"), "sidecar health contract should include manifest readiness");
assert(appGo.includes("waitForSidecarHealth(baseURL, config.HealthPath, a.token)"), "App should wait for sidecar health before exposing baseUrl");
assert(appGo.includes("request.Header.Set(\"X-AI-Toolbox-Token\", token)"), "sidecar health check should include token");
assert(appGo.includes("health.OK && health.ManifestReady"), "App should only accept health when manifest is ready");
assert(appGo.includes("cmd.Process.Kill()"), "App should kill sidecar when health check fails");
assert(appGo.includes('baseURL := "http://127.0.0.1:" + strconv.Itoa(port)') && appGo.includes("config.BaseURL = baseURL"), "managed sidecar should expose baseUrl only after health check");
assert(appGo.includes("config.Mode = spec.Mode"), "managed sidecar should expose the launch spec mode");
assert(appGo.includes("cmd.SysProcAttr = hiddenWindowSysProcAttr()"), "sidecar process should be hidden on Windows");
assert(appGo.includes("sidecarProcess.Process.Kill()"), "shutdown should kill sidecar process");

assert(exists("sidecar_windows.go") && read("sidecar_windows.go").includes("HideWindow: true"), "Windows sidecar process should use hidden window");
assert(exists("sidecar_other.go") && read("sidecar_other.go").includes("//go:build !windows"), "non-Windows sidecar shim should exist");

for (const [label, bridge] of [
  ["source bridge", sourceBridge],
  ["desktop dist bridge", distBridge],
]) {
  assert(bridge.includes('defaultView: "env"'), `${label} should fallback to env`);
  assert(bridge.includes("environmentFirst: true"), `${label} should keep environment first`);
  assert(bridge.includes("realInstallEnabled: false"), `${label} browser fallback should stay non-real-install`);
  assert(bridge.includes("devFallbackAllowed: true"), `${label} should mark browser preview fallback as development-only`);
  assert(bridge.includes("GetDesktopBootstrap"), `${label} should call GetDesktopBootstrap`);
  assert(bridge.includes("waitForWailsMethod"), `${label} should wait for Wails bindings before browser fallback`);
  assert(bridge.includes('invokeWailsWhenReady("GetDesktopBootstrap")'), `${label} should not use bootstrap fallback before Wails binding is ready`);
  assert(bridge.includes("GetDefaultView"), `${label} should call GetDefaultView`);
  assert(bridge.includes("GetSidecarConfig"), `${label} should call GetSidecarConfig`);
  assert(bridge.includes('healthPath: "/health"'), `${label} should define sidecar health path`);
}

assert(exists("frontend/dist/index.html"), "desktop dist index should exist");
assert(exists("frontend/dist/src/app/app.js"), "desktop dist app script should exist");
assert(exists("frontend/dist/src/app/desktop-bridge.js"), "desktop dist bridge should exist");
assert(exists("scripts/verify-release-layout.js"), "release layout verification script should exist");
assert(exists("scripts/verify-desktop-bootstrap.js"), "desktop bootstrap smoke verification script should exist");
assert(exists("scripts/verify-desktop-embedded-sidecar.js"), "desktop embedded sidecar smoke verification script should exist");
assert(exists("scripts/verify-desktop-env-check.js"), "desktop release env check smoke verification script should exist");
assert(exists("scripts/verify-desktop-install-dry-run.js"), "desktop release install dry-run smoke verification script should exist");
assert(exists("scripts/verify-desktop-install-recovery.js"), "desktop release install recovery smoke verification script should exist");
assert(exists("scripts/write-customer-desktop-diagnostics.js"), "customer desktop diagnostics helper writer should exist");

const customerDiagnosticsWriter = read("scripts/write-customer-desktop-diagnostics.js");
assert(customerDiagnosticsWriter.includes("COLLECT-DESKTOP-DIAGNOSTICS.cmd"), "customer diagnostics writer should generate a double-click cmd");
assert(customerDiagnosticsWriter.includes("--smoke-bootstrap") && customerDiagnosticsWriter.includes("--smoke-keepalive-ms=30000"), "customer diagnostics helper should run bootstrap keepalive diagnostics");
assert(customerDiagnosticsWriter.includes("desktop-startup-diagnostics.json"), "customer diagnostics helper should collect desktop startup diagnostics");
assert(customerDiagnosticsWriter.includes("desktop-sidecar-logs"), "customer diagnostics helper should collect sidecar logs");
assert(customerDiagnosticsWriter.includes("sidecar-http-probe.json"), "customer diagnostics helper should collect sidecar HTTP/CORS probe results");
assert(customerDiagnosticsWriter.includes("Access-Control-Request-Headers"), "customer diagnostics helper should test WebView CORS preflight headers");
assert(customerDiagnosticsWriter.includes("does not click one-click install"), "customer diagnostics helper should state it does not run one-click install");

assert(sidecarReadme.includes("sidecars/env-sidecar.exe"), "sidecar README should document env-sidecar.exe path");
assert(sidecarReadme.includes("AI_TOOLBOX_SIDECAR_TOKEN"), "sidecar README should document token env");
assert(sidecarReadme.includes("AI_TOOLBOX_RUNTIME_DIR"), "sidecar README should document runtime env");
assert(sidecarReadme.includes("AI_TOOLBOX_APP_ROOT"), "sidecar README should document app root env");
assert(sidecarReadme.includes("AI_TOOLBOX_MANIFEST_PATH"), "sidecar README should document manifest path env");
assert(
  sidecarReadme.includes("ok: true") && sidecarReadme.includes("manifestReady: true"),
  "sidecar README should document manifest-ready health before baseUrl exposure",
);
assert(sidecarSource.includes("function startDevSidecarFromCli"), "development sidecar should expose a CLI entrypoint");
assert(sidecarSource.includes("process.env.AI_TOOLBOX_APP_ROOT"), "development sidecar should honor app root env");
assert(sidecarSource.includes("process.env.AI_TOOLBOX_MANIFEST_PATH"), "development sidecar should honor manifest path env");
assert(sidecarSource.includes("async function handleHealth"), "development sidecar should have manifest-aware health handler");
assert(sidecarSource.includes("manifestReady: true"), "development sidecar health should report manifest readiness");
assert(sidecarSource.includes("if (require.main === module)"), "development sidecar should start when launched as a process");
assert(sidecarSource.includes("env-sidecar-dev 已启动"), "development sidecar should log process startup");
assert(sidecarReadme.includes("node sidecar-src/dev-sidecar.js"), "sidecar README should document development process startup");
for (const [label, content] of [
  ["README.md", readme],
  ["README.txt", readmeText],
]) {
  assert(content.includes("node sidecar-src/dev-sidecar.js"), `${label} should point local development at dev sidecar`);
  assert(content.includes("server.js") && content.includes("旧兼容"), `${label} should mark server.js as compatibility-only`);
  assert(!content.includes("node server.js"), `${label} should not present node server.js as the main startup command`);
}
for (const [label, content] of [
  ["docs/desktop-development-plan.md", desktopPlan],
  ["docs/desktop-development-plan.txt", desktopPlanText],
]) {
  assert(content.includes("sidecar-src/dev-sidecar.js"), `${label} should make dev sidecar canonical`);
  assert(content.includes("server.js") && content.includes("旧兼容"), `${label} should demote server.js to compatibility-only`);
  assert(content.includes("verify-release-layout.js"), `${label} should include release layout verification`);
  assert(
    content.includes("ok: true") && content.includes("manifestReady: true"),
    `${label} should document manifest-ready health before baseUrl exposure`,
  );
}

console.log("PASS desktop shell contract verified");
