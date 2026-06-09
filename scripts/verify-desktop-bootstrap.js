const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const releaseDir = path.join(root, "build", "bin");
const exePath = path.join(releaseDir, "AI-Toolbox.exe");
const releaseManifestPath = path.join(releaseDir, "env", "manifest.json");
const releaseSidecarPath = path.join(releaseDir, "sidecars", "env-sidecar.exe");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(fs.existsSync(exePath), "build/bin/AI-Toolbox.exe is missing; run node scripts\\build-desktop.js first");
assert(fs.existsSync(releaseManifestPath), "build/bin/env/manifest.json is missing; run node scripts\\build-desktop.js first");
assert(fs.existsSync(releaseSidecarPath), "build/bin/sidecars/env-sidecar.exe is missing; run node scripts\\build-desktop.js first");

const result = spawnSync(exePath, ["--smoke-bootstrap"], {
  cwd: releaseDir,
  encoding: "utf8",
  windowsHide: true,
  timeout: 12000,
});
const output = `${result.stdout || ""}${result.stderr || ""}`.trim();
assert(result.status === 0, `desktop bootstrap smoke failed with ${result.status}: ${output}`);

const line = output.split(/\r?\n/).find((entry) => entry.trim().startsWith("{"));
assert(line, `desktop bootstrap smoke did not print JSON: ${output}`);
const bootstrap = JSON.parse(line);

assert(bootstrap.appName === "AI工具箱", "desktop bootstrap should identify the app");
assert(bootstrap.shell === "wails-webview2", "desktop bootstrap should identify Wails/WebView2");
assert(bootstrap.defaultView === "env", "desktop bootstrap should default to env");
assert(bootstrap.environmentFirst === true, "desktop bootstrap should keep environment first");
assert(bootstrap.installMode === "real-install", "desktop bootstrap should expose gated real install mode");
assert(bootstrap.realInstallEnabled === true, "desktop bootstrap should enable real install only behind the environment one-click gate");
assert(bootstrap.devFallbackAllowed === false, "desktop bootstrap should not allow desktop fallback simulation");
assert(bootstrap.sidecar?.enabled === true, "desktop bootstrap should start sidecar");
assert(bootstrap.sidecar?.managedByShell === true, "desktop bootstrap should manage sidecar");
assert(bootstrap.sidecar?.mode === "managed-env-sidecar", "desktop bootstrap should prefer release sidecar");
assert(bootstrap.sidecar?.installMode === "real-install", "desktop sidecar config should expose gated real install mode");
assert(bootstrap.sidecar?.baseUrl?.startsWith("http://127.0.0.1:"), "desktop bootstrap should expose local sidecar baseUrl");
assert(bootstrap.sidecar?.tokenRequired === true, "desktop bootstrap should require sidecar token");
assert(bootstrap.sidecar?.healthPath === "/health", "desktop bootstrap should expose health path");
assert(bootstrap.sidecar?.devFallbackAllowed === false, "desktop sidecar config should not allow fallback simulation");
assert(path.resolve(bootstrap.sidecar?.appRoot || "") === releaseDir, "desktop bootstrap should use build/bin as release app root");
assert(path.resolve(bootstrap.sidecar?.manifestPath || "") === releaseManifestPath, "desktop bootstrap should use build/bin/env/manifest.json");

console.log("PASS desktop bootstrap smoke verified from build/bin release layout");
