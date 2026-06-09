const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { validateManifestForRealInstall } = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const reportDir = path.join(root, "runtime", "desktop-readiness");
const reportPath = path.join(reportDir, "desktop-readiness.json");

function commandStatus(command, args = []) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  const output = `${result.stdout || ""}${result.stderr || ""}`.trim();
  return {
    command: [command, ...args].join(" "),
    ok: result.status === 0,
    status: result.status,
    missing: result.error?.code === "ENOENT",
    output: output.split(/\r?\n/).filter(Boolean).slice(0, 4),
    error: result.error ? result.error.message : "",
  };
}

function fileStatus(relativePath) {
  const absolutePath = path.join(root, relativePath);
  return {
    path: relativePath,
    exists: fs.existsSync(absolutePath),
  };
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

function firstOutputLine(status) {
  return status.output.find(Boolean) || "";
}

const toolchain = {
  go: commandStatus("go", ["version"]),
  gofmt: commandStatus("gofmt"),
  wails: commandStatus("wails", ["version"]),
  node: commandStatus("node", ["--version"]),
};

const files = {
  wailsConfig: fileStatus("wails.json"),
  goMod: fileStatus("go.mod"),
  mainGo: fileStatus("main.go"),
  appGo: fileStatus("app.go"),
  frontendDist: fileStatus("frontend/dist/index.html"),
  manifest: fileStatus("env/manifest.json"),
  devSidecar: fileStatus("sidecar-src/dev-sidecar.js"),
  releaseSidecar: fileStatus("sidecars/env-sidecar.exe"),
};

const manifest = files.manifest.exists ? readJson("env/manifest.json") : null;
const realInstallValidation = manifest ? validateManifestForRealInstall(manifest) : null;
const wailsConfig = files.wailsConfig.exists ? readJson("wails.json") : null;
const realInstallEnabled = manifest?.realInstallEnabled === true;
const envItemIds = Array.isArray(manifest?.items) ? manifest.items.map((item) => item.id).filter(Boolean) : [];

const desktopRunReady = toolchain.go.ok && toolchain.gofmt.ok && toolchain.wails.ok && files.frontendDist.exists && files.manifest.exists;
const devSidecarReady = toolchain.node.ok && files.devSidecar.exists;
const releaseSidecarReady = files.releaseSidecar.exists;
const realInstallReady = realInstallEnabled === true;

const blockers = [];
if (!toolchain.go.ok) blockers.push("Go is not available in PATH");
if (!toolchain.gofmt.ok) blockers.push("gofmt is not available in PATH");
if (!toolchain.wails.ok) blockers.push("Wails CLI is not available in PATH");
if (!files.frontendDist.exists) blockers.push("frontend/dist/index.html is missing");
if (!files.manifest.exists) blockers.push("env/manifest.json is missing");
if (!releaseSidecarReady) blockers.push("sidecars/env-sidecar.exe is not built yet");
if (!realInstallReady) blockers.push("realInstallEnabled is false; real download/install must remain blocked");

const nextActions = [
  "Keep environment detection and one-click install as the desktop first screen.",
  "Keep real installs blocked until direct URLs, hashes, fixed versions, silent args, and verify logic are complete.",
];
if (!toolchain.go.ok || !toolchain.gofmt.ok || !toolchain.wails.ok) {
  nextActions.splice(1, 0, "Install or configure Go, gofmt, and Wails CLI only after explicit user authorization.");
} else {
  nextActions.splice(1, 0, "Run build/bin/AI-Toolbox.exe or Wails dev and verify the first screen is env.");
}
if (!releaseSidecarReady) {
  nextActions.splice(2, 0, "Run node scripts\\build-sidecar-sea.js, then node scripts\\verify-release-sidecar.js.");
} else {
  nextActions.splice(2, 0, "Verify Wails starts sidecars/env-sidecar.exe and injects baseUrl/token/runtimeDir.");
}

const report = {
  generatedAt: new Date().toISOString(),
  objective: "Windows desktop AI toolbox: environment detection + one-click install first",
  realInstallEnabled,
  desktopRunReady,
  devSidecarReady,
  releaseSidecarReady,
  realInstallReady,
  toolchain: {
    go: { ...toolchain.go, version: firstOutputLine(toolchain.go) },
    gofmt: { ...toolchain.gofmt, version: firstOutputLine(toolchain.gofmt) || (toolchain.gofmt.ok ? "available" : "") },
    wails: { ...toolchain.wails, version: firstOutputLine(toolchain.wails) },
    node: { ...toolchain.node, version: firstOutputLine(toolchain.node) },
  },
  files,
  manifest: manifest
    ? {
        schemaVersion: manifest.schemaVersion || "",
        version: manifest.version || "",
        defaultSource: manifest.defaultSource || "",
        fallbackSource: manifest.fallbackSource || "",
        itemCount: envItemIds.length,
        itemIds: envItemIds,
      }
    : null,
  realInstallValidation: realInstallValidation
    ? {
        readyForRealInstall: realInstallValidation.readyForRealInstall,
        blockingCount: realInstallValidation.blockingCount,
        dependencyOk: realInstallValidation.dependencyValidation?.ok === true,
        readinessMatrix: {
          itemCount: realInstallValidation.readinessMatrix?.itemCount || 0,
          blockingCount: realInstallValidation.readinessMatrix?.blockingCount || 0,
          missingCheckCount: realInstallValidation.readinessMatrix?.missingCheckCount || 0,
          rows: (realInstallValidation.readinessMatrix?.rows || []).map((row) => ({
            id: row.id,
            name: row.name,
            readyForRealInstall: row.readyForRealInstall,
            missingCheckCount: row.missingCheckCount,
            missingChecks: (row.missingChecks || []).map((check) => ({
              key: check.key,
              source: check.source || "",
              detail: check.detail || "",
            })),
          })),
        },
      }
    : null,
  wails: wailsConfig
    ? {
        outputfilename: wailsConfig.outputfilename || "",
        devServerUrl: wailsConfig["frontend:dev:serverUrl"] || "",
      }
    : null,
  blockers,
  nextActions,
};

fs.mkdirSync(reportDir, { recursive: true });
fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

console.log(`PASS desktop readiness report written: ${path.relative(root, reportPath)}`);
console.log(`INFO desktopRunReady: ${desktopRunReady}`);
console.log(`INFO devSidecarReady: ${devSidecarReady}`);
console.log(`INFO releaseSidecarReady: ${releaseSidecarReady}`);
console.log(`INFO realInstallReady: ${realInstallReady}`);
if (blockers.length) {
  console.log(`INFO blockers: ${blockers.join("; ")}`);
}
