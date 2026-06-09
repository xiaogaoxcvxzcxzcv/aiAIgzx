const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");

function commandStatus(command, args = []) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  const output = `${result.stdout || ""}${result.stderr || ""}`.trim();
  return {
    command,
    ok: result.status === 0,
    status: result.status,
    output,
    missing: result.error && result.error.code === "ENOENT",
    error: result.error ? result.error.message : "",
  };
}

function summarize(label, status) {
  if (status.ok) {
    const firstLine = status.output.split(/\r?\n/).find(Boolean) || "available";
    console.log(`PASS ${label}: ${firstLine}`);
    return;
  }
  if (status.missing) {
    console.log(`INFO ${label}: not found in PATH`);
    return;
  }
  console.log(`INFO ${label}: unavailable (${status.output || status.error || `exit ${status.status}`})`);
}

const checks = [
  ["Go", commandStatus("go", ["version"])],
  ["gofmt", commandStatus("gofmt")],
  ["Wails CLI", commandStatus("wails", ["version"])],
  ["Node.js", commandStatus("node", ["--version"])],
];

for (const [label, status] of checks) {
  summarize(label, status);
}

const releaseSidecarPath = path.join(root, "sidecars", "env-sidecar.exe");
if (fs.existsSync(releaseSidecarPath)) {
  console.log("PASS release sidecar: sidecars/env-sidecar.exe exists");
} else {
  console.log("INFO release sidecar: sidecars/env-sidecar.exe not built yet");
}

const goReady = checks[0][1].ok && checks[1][1].ok;
const wailsReady = checks[2][1].ok;
const nodeReady = checks[3][1].ok;

if (goReady && wailsReady) {
  console.log("PASS desktop toolchain ready for Wails compile/run checks");
} else {
  console.log("INFO desktop toolchain not ready for Wails run/build; keep using static desktop contract checks until Go/Wails are installed");
}

if (!nodeReady) {
  console.log("INFO development sidecar fallback also needs Node.js to run sidecar-src/dev-sidecar.js from Wails");
}
