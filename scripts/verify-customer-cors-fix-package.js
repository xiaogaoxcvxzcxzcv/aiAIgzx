const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function psSingleQuoted(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function latestCustomerFixZip() {
  const entries = fs.readdirSync(runtimeDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^AI-Code-Hub-customer-real-use-(cors|cache-safe|job-retry)-fix-.*\.zip$/i.test(entry.name))
    .map((entry) => {
      const file = path.join(runtimeDir, entry.name);
      return { file, mtimeMs: fs.statSync(file).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  assert(entries.length > 0, "no customer fix zip found under runtime/");
  return entries[0].file;
}

function cleanEnv(extra = {}) {
  const env = {};
  const seen = new Set();
  for (const [key, value] of Object.entries(process.env)) {
    const normalized = key.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    env[key] = value;
  }
  for (const [key, value] of Object.entries(extra)) {
    for (const existing of Object.keys(env)) {
      if (existing.toLowerCase() === key.toLowerCase()) delete env[existing];
    }
    env[key] = value;
  }
  return env;
}

function timestamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "-",
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join("");
}

function expandZip(zipPath, destination) {
  fs.mkdirSync(destination, { recursive: true });
  const command = [
    "$ErrorActionPreference='Stop'",
    `$zip=${psSingleQuoted(zipPath)}`,
    `$dest=${psSingleQuoted(destination)}`,
    "Expand-Archive -LiteralPath $zip -DestinationPath $dest -Force",
  ].join("; ");
  const result = spawnSync("powershell", ["-NoProfile", "-Command", command], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    env: cleanEnv(),
  });
  const output = `${result.stdout || ""}${result.stderr || ""}`.trim();
  assert(result.status === 0, `Expand-Archive failed:\n${output}`);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForFile(file, timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (fs.existsSync(file)) return true;
    await wait(250);
  }
  return false;
}

async function waitForSidecarReady(diagnosticsPath, timeoutMs) {
  const startedAt = Date.now();
  let latest = null;
  while (Date.now() - startedAt < timeoutMs) {
    if (fs.existsSync(diagnosticsPath)) {
      try {
        latest = JSON.parse(fs.readFileSync(diagnosticsPath, "utf8"));
        if (latest.stage === "sidecar-ready") return latest;
      } catch {
        latest = null;
      }
    }
    await wait(250);
  }
  return latest;
}

async function main() {
  const zipPath = latestCustomerFixZip();
  const checkDir = path.join(runtimeDir, `verify-customer-cors-fix-package-${timestamp()}`);
  const probeRuntimeDir = path.join(checkDir, "runtime-probe");
  expandZip(zipPath, checkDir);

  const exePath = path.join(checkDir, "AI-Toolbox.exe");
  assert(fs.existsSync(exePath), "extracted package missing AI-Toolbox.exe");
  assert(fs.existsSync(path.join(checkDir, "env", "manifest.json")), "extracted package missing env/manifest.json");
  assert(fs.existsSync(path.join(checkDir, "sidecars", "env-sidecar.exe")), "extracted package missing sidecars/env-sidecar.exe");
  assert(fs.existsSync(path.join(checkDir, "COLLECT-DESKTOP-DIAGNOSTICS.cmd")), "extracted package missing diagnostics helper");

  fs.mkdirSync(probeRuntimeDir, { recursive: true });
  const child = spawn(exePath, ["--smoke-bootstrap", "--smoke-keepalive-ms=30000"], {
    cwd: checkDir,
    windowsHide: true,
    env: cleanEnv({ AI_TOOLBOX_RUNTIME_DIR: probeRuntimeDir }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  try {
    const diagnosticsPath = path.join(probeRuntimeDir, "desktop-startup-diagnostics.json");
    assert(await waitForFile(diagnosticsPath, 20000), `desktop startup diagnostics missing; stdout=${stdout}; stderr=${stderr}`);
    const diagnostics = await waitForSidecarReady(diagnosticsPath, 20000);
    assert(diagnostics, `desktop startup diagnostics unreadable; stdout=${stdout}; stderr=${stderr}`);
    assert(diagnostics.stage === "sidecar-ready", `sidecar not ready: ${diagnostics.stage || ""} ${diagnostics.error || ""}`);
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(diagnostics.baseUrl || ""), `invalid sidecar baseUrl: ${diagnostics.baseUrl || ""}`);

    const health = await fetch(`${diagnostics.baseUrl}/health`);
    assert(health.status === 200, `health status ${health.status}`);
    const healthPayload = await health.json();
    assert(healthPayload.ok === true && healthPayload.manifestReady === true, "health should be ok and manifest-ready");

    const preflight = await fetch(`${diagnostics.baseUrl}/api/env/manifest`, {
      method: "OPTIONS",
      headers: {
        origin: "wails://wails.localhost",
        "access-control-request-method": "GET",
        "access-control-request-headers": "x-ai-toolbox-token,content-type",
      },
    });
    assert(preflight.status === 204, `CORS preflight status ${preflight.status}`);
    const allowOrigin = preflight.headers.get("access-control-allow-origin") || "";
    const allowHeaders = preflight.headers.get("access-control-allow-headers") || "";
    assert(allowOrigin === "*", `CORS allow-origin mismatch: ${allowOrigin}`);
    assert(allowHeaders.toLowerCase().includes("x-ai-toolbox-token"), `CORS allow-headers missing token: ${allowHeaders}`);

    const manifest = await fetch(`${diagnostics.baseUrl}/api/env/manifest`);
    assert(manifest.status === 200, `manifest status ${manifest.status}`);
    const manifestPayload = await manifest.json();
    assert(Array.isArray(manifestPayload.manifest?.items) && manifestPayload.manifest.items.length === 9, "manifest should expose nine items including optional desktop apps");
    assert(manifestPayload.manifest.items.filter((item) => item.required !== false).length === 7, "manifest should keep seven required P0 items");

    console.log("PASS extracted customer package sidecar HTTP/CORS probe");
    console.log(`PASS zip: ${path.relative(root, zipPath)}`);
    console.log(`PASS check dir: ${path.relative(root, checkDir)}`);
    console.log(`INFO baseUrl: ${diagnostics.baseUrl}`);
    console.log(`INFO allowHeaders: ${allowHeaders}`);
  } finally {
    if (!child.killed) child.kill();
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
