const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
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

function latestJobRetryZip() {
  const entries = fs.readdirSync(runtimeDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^AI-Code-Hub-customer-real-use-job-retry-fix-.*\.zip$/i.test(entry.name))
    .map((entry) => {
      const file = path.join(runtimeDir, entry.name);
      return { file, mtimeMs: fs.statSync(file).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  assert(entries.length > 0, "no job-retry customer zip found under runtime/");
  return entries[0].file;
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex").toUpperCase();
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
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

function assertPackageDiagnosticsBundle(diagnostics) {
  assert(diagnostics.filePath, "package diagnostics should return a file path");
  assert(diagnostics.installRunsDir, "package diagnostics should expose install runs dir");
  assert(Array.isArray(diagnostics.installRuns), "package diagnostics should include install runs");
  assert(diagnostics.diagnosticsBundleDir, "package diagnostics should expose a complete diagnostics bundle directory");
  assert(diagnostics.summaryPath, "package diagnostics should expose SUMMARY.txt path");
  assert(diagnostics.runtimeArtifactsPath, "package diagnostics should expose runtime-artifacts.json path");
  assert(diagnostics.runtimeArtifacts?.mode === "sidecar-diagnostics-runtime-artifacts", "package diagnostics should include runtime artifact summary");
  assert(fs.statSync(diagnostics.filePath).isFile(), "package diagnostics report should exist on disk");
  assert(fs.statSync(diagnostics.summaryPath).isFile(), "package diagnostics SUMMARY.txt should exist on disk");
  assert(fs.statSync(diagnostics.runtimeArtifactsPath).isFile(), "package diagnostics runtime-artifacts.json should exist on disk");
  assert(fs.statSync(path.join(diagnostics.diagnosticsBundleDir, "app.log")).isFile(), "package diagnostics bundle should copy app.log");
  for (const artifactDir of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
    assert(
      fs.statSync(path.join(diagnostics.diagnosticsBundleDir, artifactDir)).isDirectory(),
      `package diagnostics bundle should include ${artifactDir} directory even when it is empty`,
    );
  }
  const summaryText = fs.readFileSync(diagnostics.summaryPath, "utf8");
  assert(summaryText.includes("AppLogCopied=true"), "package diagnostics summary should record copied app log");
  assert(summaryText.includes("InstallRunsCopied=true"), "package diagnostics summary should record copied install runs after blocked job snapshot");
}

async function main() {
  const zipPath = latestJobRetryZip();
  const shaPath = `${zipPath}.sha256`;
  const checkDir = path.join(runtimeDir, `verify-job-retry-package-${timestamp()}`);
  const probeRuntimeDir = path.join(checkDir, "runtime-probe");
  assert(fs.existsSync(shaPath), "customer zip sha256 sidecar missing");
  const expectedSha = fs.readFileSync(shaPath, "utf8").trim().split(/\s+/)[0]?.toUpperCase();
  assert(expectedSha, "customer zip sha256 sidecar is empty");
  assert(sha256File(zipPath) === expectedSha, "customer zip sha256 sidecar mismatch");
  expandZip(zipPath, checkDir);

  const exePath = path.join(checkDir, "AI-Toolbox.exe");
  const packageManifestPath = path.join(checkDir, "env", "manifest.json");
  const packageSidecarPath = path.join(checkDir, "sidecars", "env-sidecar.exe");
  assert(fs.existsSync(exePath), "extracted package missing AI-Toolbox.exe");
  assert(fs.existsSync(packageManifestPath), "extracted package missing env/manifest.json");
  assert(fs.existsSync(packageSidecarPath), "extracted package missing sidecars/env-sidecar.exe");
  assert(fs.existsSync(path.join(checkDir, "COLLECT-DESKTOP-DIAGNOSTICS.cmd")), "extracted package missing diagnostics helper");
  assert(
    fs.readFileSync(packageManifestPath, "utf8") === fs.readFileSync(path.join(root, "build", "bin", "env", "manifest.json"), "utf8"),
    "package manifest must match build/bin/env/manifest.json",
  );
  assert(
    Buffer.compare(fs.readFileSync(packageSidecarPath), fs.readFileSync(path.join(root, "build", "bin", "sidecars", "env-sidecar.exe"))) === 0,
    "package sidecar must match build/bin/sidecars/env-sidecar.exe",
  );
  const packageManifest = readJson(packageManifestPath);
  const npmItem = packageManifest.items?.find((item) => item.id === "npm");
  assert(npmItem, "package manifest missing npm item");
  assert(npmItem.dependsOn?.includes("node"), "package npm item should depend on node");
  for (const sourceName of ["domestic", "global"]) {
    assert(npmItem.install?.[sourceName]?.type === "bundled-with-node", `package npm ${sourceName} source should be bundled-with-node`);
    assert(npmItem.install?.[sourceName]?.source === "node", `package npm ${sourceName} provider should be node`);
  }
  const diagnosticsScript = fs.readFileSync(path.join(checkDir, "COLLECT-DESKTOP-DIAGNOSTICS.ps1"), "utf8");
  for (const artifactName of ["install-runs", "real-run-locks", "command-logs", "handler-transactions", "runtime-artifacts.json", "sidecar-http-probe-after-exit.json", "Find-RuntimeCandidates", "RuntimeSourceCount", "SidecarHttpProbeAfterExitExists", "$env:APPDATA", "$env:LOCALAPPDATA"]) {
    assert(diagnosticsScript.includes(artifactName), `diagnostics helper should collect ${artifactName}`);
  }
  for (const safeCopyTerm of ["Copy-DiagnosticItem", "copy-summary.json", "CopySummaryExists", "WARN diagnostics copy failed", "rt-$('{0:D2}' -f $sourceIndex)", "copyError"]) {
    assert(diagnosticsScript.includes(safeCopyTerm), `diagnostics helper should include safe copy contract: ${safeCopyTerm}`);
  }
  for (const robustWriteTerm of ["function Write-JsonFile", "function Write-TextFile", "Write-JsonFile $SidecarProbePath", "Write-JsonFile $SidecarProbeAfterExitPath", "Write-JsonFile $RuntimeProbePath", "Write-JsonFile $CopySummaryPath"]) {
    assert(diagnosticsScript.includes(robustWriteTerm), `diagnostics helper should include robust write contract: ${robustWriteTerm}`);
  }
  assert(!diagnosticsScript.includes("| ConvertTo-Json -Depth 6 | Set-Content"), "diagnostics helper must not pipe ConvertTo-Json directly into Set-Content");
  const optionalDesktopIds = ["claude-desktop", "codex-desktop"];
  for (const id of optionalDesktopIds) {
    const item = packageManifest.items?.find((entry) => entry.id === id);
    assert(item?.required === false, `package manifest should include optional ${id}`);
    assert(item.install?.domestic?.type === "manual", `${id} should use manual official install entry until installer contract is pinned`);
  }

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
    assert(bootstrap.realInstallEnabled === true, "bootstrap should expose realInstallEnabled true");

    const health = await fetch(`${diagnostics.baseUrl}/health`, {
      headers: { "x-ai-toolbox-token": token },
    });
    const healthPayload = await health.json();
    assert(health.status === 200, `health returned ${health.status}`);
    assert(healthPayload.realInstallEnabled === true, "health should expose realInstallEnabled true when manifest enables real install");
    const rejectedToolLaunch = await fetch(`${diagnostics.baseUrl}/api/tools/launch`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ai-toolbox-token": token,
      },
      body: JSON.stringify({ toolId: "powershell" }),
    });
    const rejectedToolLaunchPayload = await rejectedToolLaunch.json();
    assert(rejectedToolLaunch.status === 400, "package sidecar should reject non-whitelisted tool launch requests");
    assert(rejectedToolLaunchPayload.error === "unsupported-tool", "package sidecar rejected tool launch should expose unsupported-tool");
    assert(rejectedToolLaunchPayload.supportedToolIds?.includes("claude"), "package sidecar tool launch allowlist should include Claude");
    const servedManifest = await fetch(`${diagnostics.baseUrl}/api/env/manifest`, {
      headers: { "x-ai-toolbox-token": token },
    });
    const servedManifestPayload = await servedManifest.json();
    assert(servedManifest.status === 200, `manifest returned ${servedManifest.status}`);
    const servedNpm = servedManifestPayload.manifest?.items?.find((item) => item.id === "npm");
    assert(servedNpm?.install?.domestic?.type === "bundled-with-node", "served package manifest should keep npm domestic bundled-with-node");
    assert(servedNpm?.install?.global?.type === "bundled-with-node", "served package manifest should keep npm global bundled-with-node");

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

    const bundledPlanResponse = await fetch(`${diagnostics.baseUrl}/api/env/install/plan`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ai-toolbox-token": token,
      },
      body: JSON.stringify({
        targetIds: ["npm", "claude", "codex"],
        results: [
          { id: "webview2", name: "WebView2 Runtime", state: "passed" },
          { id: "git", name: "Git", state: "passed" },
          { id: "python", name: "Python", state: "passed" },
          { id: "node", name: "Node.js", state: "passed", version: "24.16.0" },
          { id: "npm", name: "npm", state: "repair", detail: "npm command is broken after Node detection" },
          { id: "claude", name: "Claude Code", state: "install" },
          { id: "codex", name: "Codex", state: "install" },
        ],
        userAuthorized: true,
        executorEnabled: true,
        desktopOneClick: true,
        origin: "desktop-env-one-click",
        freshEnvironmentCheckReady: true,
        runId: "customer-package-bundled-npm",
      }),
    });
    const bundledPlanPayload = await bundledPlanResponse.json();
    assert(bundledPlanResponse.status === 200, `bundled npm plan returned ${bundledPlanResponse.status}`);
    assert(bundledPlanPayload.previewResultCount === 7, "package sidecar should accept controlled preview results for bundled npm plan");
    assert(bundledPlanPayload.previewResultsControlled === true, "package sidecar should report controlled preview results");
    const bundledPlan = bundledPlanPayload.plan;
    const preflightNode = bundledPlan?.workOrder?.items?.find((item) => item.itemId === "node");
    const npmVerifyStage = bundledPlan?.executorRuntimePlan?.stages?.find((stage) => stage.itemId === "npm" && stage.stage === "verify");
    assert(preflightNode?.providerRepairRequired === true, "package sidecar should mark Node as provider repair for bundled npm");
    assert(preflightNode?.repairProviderFor?.includes("npm"), "package sidecar Node provider repair should name npm");
    assert(npmVerifyStage?.verifyOnly === true, "package sidecar bundled npm verify should be verify-only");
    assert(npmVerifyStage?.verifyAfterPreviousMutationRequired === false, "package sidecar bundled npm verify should not require self-mutation evidence");
    assert(npmVerifyStage?.bundledProviderIds?.includes("node"), "package sidecar bundled npm verify should name node provider");
    assert(!JSON.stringify(npmVerifyStage).includes("previous-mutation-success-required"), "package npm verify stage should not carry previous mutation success blocker");
    assert(!JSON.stringify(npmVerifyStage).includes("previous-mutation-evidence-missing"), "package npm verify stage should not carry previous mutation evidence blocker");

    const forbiddenRealInstallResponse = await fetch(`${diagnostics.baseUrl}/api/env/install`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ai-toolbox-token": token,
      },
      body: JSON.stringify({ ids: ["codex"], realInstall: true }),
    });
    const forbiddenRealInstall = await forbiddenRealInstallResponse.json();
    assert(forbiddenRealInstallResponse.status === 403, `package sidecar should reject unauthorised real install: ${forbiddenRealInstallResponse.status}`);
    assert(forbiddenRealInstall.job?.realInstallBlocked === true, "package sidecar should write a blocked real-install snapshot");

    const packageDiagnosticsResponse = await fetch(`${diagnostics.baseUrl}/api/diagnostics/export`, {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
    });
    const packageDiagnostics = await packageDiagnosticsResponse.json();
    assert(packageDiagnosticsResponse.status === 200, `package diagnostics returned ${packageDiagnosticsResponse.status}`);
    assertPackageDiagnosticsBundle(packageDiagnostics);
    assert(
      packageDiagnostics.installRuns.some((run) => run.runId === forbiddenRealInstall.job.runId && run.realInstallBlocked === true),
      "package diagnostics should include blocked real-install run snapshot",
    );

    console.log("PASS extracted job-retry customer package verified");
    console.log(`PASS zip: ${path.relative(root, zipPath)}`);
    console.log(`PASS check dir: ${path.relative(root, checkDir)}`);
  } finally {
    if (child.exitCode === null && !child.killed) {
      try {
        child.kill();
      } catch {
        // Process may have already exited.
      }
    }
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
