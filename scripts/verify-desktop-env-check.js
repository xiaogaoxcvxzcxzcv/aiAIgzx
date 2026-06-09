const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const releaseDir = path.join(root, "build", "bin");
const exePath = path.join(releaseDir, "AI-Toolbox.exe");
const releaseManifestPath = path.join(releaseDir, "env", "manifest.json");
const releaseSidecarPath = path.join(releaseDir, "sidecars", "env-sidecar.exe");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function requestJson(baseUrl, pathname, token) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: {
      "content-type": "application/json",
      "x-ai-toolbox-token": token,
    },
  });
  const payload = await response.json();
  assert(response.ok, `${pathname} returned ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function waitForBootstrap(child) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`desktop env smoke did not print bootstrap. stdout=${stdout} stderr=${stderr}`));
    }, 8000);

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
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("exit", (code) => {
      if (!stdout.trim()) {
        clearTimeout(timer);
        reject(new Error(`desktop env smoke exited early with code ${code}. stderr=${stderr}`));
      }
    });
  });
}

async function main() {
  assert(fs.existsSync(exePath), "build/bin/AI-Toolbox.exe is missing; run node scripts\\build-desktop.js first");
  assert(fs.existsSync(releaseManifestPath), "build/bin/env/manifest.json is missing; run node scripts\\build-desktop.js first");
  assert(fs.existsSync(releaseSidecarPath), "build/bin/sidecars/env-sidecar.exe is missing; run node scripts\\build-desktop.js first");

  const child = spawn(exePath, ["--smoke-bootstrap", "--smoke-keepalive-ms=12000"], {
    cwd: releaseDir,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  try {
    const bootstrap = await waitForBootstrap(child);
    assert(bootstrap.defaultView === "env", "desktop env smoke should default to env");
    assert(bootstrap.environmentFirst === true, "desktop env smoke should keep environment first");
    assert(bootstrap.installMode === "real-install", "desktop env smoke should expose gated real install mode");
    assert(bootstrap.realInstallEnabled === true, "desktop env smoke should enable real install only behind the environment one-click gate");
    assert(bootstrap.sidecar?.mode === "managed-env-sidecar", "desktop env smoke should use release sidecar");
    assert(path.resolve(bootstrap.sidecar?.manifestPath || "") === releaseManifestPath, "desktop env smoke should use release manifest");

    const baseUrl = bootstrap.sidecar?.baseUrl;
    const token = bootstrap.sidecar?.token;
    assert(baseUrl && token, "desktop env smoke should expose sidecar baseUrl and token");

    const health = await requestJson(baseUrl, "/health", token);
    assert(health.ok === true && health.manifestReady === true, "desktop env smoke health should be manifest-ready");
    assert(path.resolve(health.manifestPath || "") === releaseManifestPath, "sidecar health should use release manifest");

    const manifest = await requestJson(baseUrl, "/api/env/manifest", token);
    assert(Array.isArray(manifest.manifest?.items) && manifest.manifest.items.length === 9, "desktop env smoke should serve 9 manifest items including optional desktop apps");
    assert(manifest.manifest.items.filter((item) => item.required !== false).length === 7, "desktop env smoke should keep 7 P0 required items");
    assert(manifest.manifest.items.some((item) => item.id === "claude-desktop" && item.required === false), "desktop env smoke should include optional Claude desktop app");
    assert(manifest.manifest.items.some((item) => item.id === "codex-desktop" && item.required === false), "desktop env smoke should include optional Codex desktop app");
    assert(manifest.manifest.defaultSource === "domestic", "desktop env smoke should keep domestic source first");
    assert(manifest.manifest.fallbackSource === "global", "desktop env smoke should keep global fallback");

    const check = await requestJson(baseUrl, "/api/env/check", token);
    assert(Array.isArray(check.results) && check.results.length === 9, "desktop env smoke should check 9 environment items");
    assert(check.summary?.requiredTotal === 7, "desktop env smoke summary should keep 7 required P0 items");
    assert(check.summary && typeof check.summary.ready === "boolean", "desktop env smoke should return summary readiness");
    assert(check.realInstallEnabled === true, "desktop env smoke should report the enabled real install manifest switch");

    console.log("PASS desktop release env check smoke verified");
  } finally {
    child.kill();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
