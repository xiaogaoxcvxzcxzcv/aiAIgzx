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

function latestCacheSafeZip() {
  const entries = fs.readdirSync(runtimeDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^AI-Code-Hub-customer-real-use-cache-safe-fix-.*\.zip$/i.test(entry.name))
    .map((entry) => {
      const file = path.join(runtimeDir, entry.name);
      return { file, mtimeMs: fs.statSync(file).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  assert(entries.length > 0, "no cache-safe customer zip found under runtime/");
  return entries[0].file;
}

function timestamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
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
  const zipPath = latestCacheSafeZip();
  const checkDir = path.join(runtimeDir, `verify-cache-safe-package-${timestamp()}`);
  const probeRuntimeDir = path.join(checkDir, "runtime-probe");
  expandZip(zipPath, checkDir);

  const exePath = path.join(checkDir, "AI-Toolbox.exe");
  assert(fs.existsSync(exePath), "extracted package missing AI-Toolbox.exe");

  fs.mkdirSync(probeRuntimeDir, { recursive: true });
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  const minimalPath = [
    path.join(systemRoot, "System32"),
    systemRoot,
  ].join(";");
  const child = spawn(exePath, ["--smoke-bootstrap", "--smoke-keepalive-ms=30000"], {
    cwd: checkDir,
    windowsHide: true,
    env: cleanEnv({
      AI_TOOLBOX_RUNTIME_DIR: probeRuntimeDir,
      Path: minimalPath,
    }),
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
    const diagnostics = await waitForSidecarReady(diagnosticsPath, 20000);
    assert(diagnostics?.stage === "sidecar-ready", `sidecar not ready; stdout=${stdout}; stderr=${stderr}`);

    const bootstrapLine = stdout.split(/\r?\n/).find((line) => line.trim().startsWith("{"));
    assert(bootstrapLine, `bootstrap JSON missing; stdout=${stdout}; stderr=${stderr}`);
    const bootstrap = JSON.parse(bootstrapLine);
    const token = bootstrap.sidecar?.token || "";
    assert(token, "bootstrap sidecar token missing");

    const response = await fetch(`${diagnostics.baseUrl}/api/env/install/plan`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ai-toolbox-token": token,
      },
      body: JSON.stringify({ ids: ["git"], realInstall: true }),
    });
    const payload = await response.json();
    assert(response.ok, `install plan returned ${response.status}: ${JSON.stringify(payload).slice(0, 1000)}`);
    const row = payload.plan?.executorDispatchPlan?.dispatchRows?.find((entry) => entry.itemId === "git" && entry.stage === "download");
    assert(row, "Git download dispatch row missing");
    assert(row.cache?.safePath === true, `Git download cache safePath should be true: ${JSON.stringify(row.cache)}`);
    assert(row.cache?.fileName === "Git-2.54.0-64-bit.exe", `Git cache filename mismatch: ${row.cache?.fileName || ""}`);
    assert(String(row.cache?.filePath || "").includes("Git-2.54.0-64-bit.exe"), `Git cache file path missing installer name: ${row.cache?.filePath || ""}`);
    assert(!row.cache?.downloadRequest?.blockers?.includes("download: cache path is unsafe"), "Git download request should not include unsafe cache blocker");

    console.log("PASS extracted cache-safe package Git install plan verified");
    console.log(`PASS zip: ${path.relative(root, zipPath)}`);
    console.log(`PASS check dir: ${path.relative(root, checkDir)}`);
    console.log(`INFO Git cache: ${row.cache.filePath}`);
  } finally {
    if (child.exitCode === null && !child.killed) {
      try {
        child.kill();
      } catch {
        // Process may have already exited while the probe was finishing.
      }
    }
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
