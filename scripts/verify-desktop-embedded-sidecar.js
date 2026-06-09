const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const releaseDir = path.join(root, "build", "bin");
const exePath = path.join(releaseDir, "AI-Toolbox.exe");
const isolatedDir = path.join(root, "runtime", "verify-desktop-embedded-sidecar");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(fs.existsSync(exePath), "build/bin/AI-Toolbox.exe is missing; run node scripts\\build-desktop.js first");

fs.rmSync(isolatedDir, { recursive: true, force: true });
fs.mkdirSync(isolatedDir, { recursive: true });

const isolatedExePath = path.join(isolatedDir, "AI-Toolbox.exe");
fs.copyFileSync(exePath, isolatedExePath);

assert(!fs.existsSync(path.join(isolatedDir, "sidecars", "env-sidecar.exe")), "isolated smoke must not start with an external sidecar");
assert(!fs.existsSync(path.join(isolatedDir, "env", "manifest.json")), "isolated smoke must not start with an external manifest");

const runtimeDir = path.join(isolatedDir, "runtime");

function waitForBootstrap(child) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`isolated desktop bootstrap timed out. stdout=${stdout} stderr=${stderr}`));
    }, 10000);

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
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`isolated desktop bootstrap exited early with ${code}. stdout=${stdout} stderr=${stderr}`));
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function main() {
  const child = spawn(isolatedExePath, ["--smoke-bootstrap", "--smoke-keepalive-ms=9000"], {
    cwd: isolatedDir,
    windowsHide: true,
    env: {
      ...process.env,
      AI_TOOLBOX_RUNTIME_DIR: runtimeDir,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    const bootstrap = await waitForBootstrap(child);

    assert(bootstrap.shell === "wails-webview2", "isolated bootstrap should still identify Wails/WebView2");
    assert(bootstrap.sidecar?.enabled === true, "isolated bootstrap should start the embedded sidecar");
    assert(bootstrap.sidecar?.managedByShell === true, "isolated bootstrap should manage the embedded sidecar");
    assert(bootstrap.sidecar?.mode === "managed-embedded-env-sidecar", "isolated bootstrap should use embedded sidecar mode");
    assert(bootstrap.sidecar?.baseUrl?.startsWith("http://127.0.0.1:"), "isolated bootstrap should expose embedded sidecar baseUrl");
    assert(bootstrap.sidecar?.token, "isolated bootstrap should expose sidecar token");
    assert(path.resolve(bootstrap.sidecar?.runtimeDir || "") === runtimeDir, "isolated bootstrap should use the isolated runtime dir");
    assert(path.resolve(bootstrap.sidecar?.appRoot || "").startsWith(path.join(runtimeDir, "embedded-release")), "embedded app root should stay inside isolated runtime");
    assert(fs.existsSync(path.join(bootstrap.sidecar.appRoot, "sidecars", "env-sidecar.exe")), "embedded sidecar should be materialized into runtime");
    assert(fs.existsSync(path.join(bootstrap.sidecar.appRoot, "env", "manifest.json")), "embedded manifest should be materialized into runtime");
    assert(path.resolve(bootstrap.sidecar?.manifestPath || "") === path.join(bootstrap.sidecar.appRoot, "env", "manifest.json"), "embedded manifestPath should point to materialized manifest");

    const response = await fetch(`${bootstrap.sidecar.baseUrl}${bootstrap.sidecar.healthPath || "/health"}`, {
      headers: { "x-ai-toolbox-token": bootstrap.sidecar.token },
    });
    const health = await response.json();
    assert(response.ok && health.ok === true && health.manifestReady === true, `embedded sidecar health failed: ${JSON.stringify(health)}`);

    console.log("PASS desktop embedded sidecar smoke verified from isolated exe-only layout");
  } finally {
    child.kill();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
