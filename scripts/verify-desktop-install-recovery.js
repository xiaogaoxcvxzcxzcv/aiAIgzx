const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const releaseDir = path.join(root, "build", "bin");
const exePath = path.join(releaseDir, "AI-Toolbox.exe");
const releaseManifestPath = path.join(releaseDir, "env", "manifest.json");
const releaseSidecarPath = path.join(releaseDir, "sidecars", "env-sidecar.exe");
const runtimeDir = path.join(root, "runtime", "verify-desktop-install-recovery");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function requestJson(baseUrl, pathname, token, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      "x-ai-toolbox-token": token,
      ...(options.headers || {}),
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
      reject(new Error(`desktop recovery smoke did not print bootstrap. stdout=${stdout} stderr=${stderr}`));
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
        reject(new Error(`desktop recovery smoke exited early with code ${code}. stderr=${stderr}`));
      }
    });
  });
}

async function waitForJob(baseUrl, token, jobId) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const payload = await requestJson(baseUrl, `/api/env/jobs/${jobId}`, token);
    if (payload.job.status !== "queued" && payload.job.status !== "running") {
      return payload.job;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`install recovery job ${jobId} did not finish`);
}

async function waitForLatestRun(baseUrl, token, runId) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const payload = await requestJson(baseUrl, "/api/env/jobs/latest", token);
    if (payload.runs?.some((run) => run.runId === runId)) {
      return payload;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`latest runs did not include ${runId}`);
}

async function main() {
  assert(fs.existsSync(exePath), "build/bin/AI-Toolbox.exe is missing; run node scripts\\build-desktop.js first");
  assert(fs.existsSync(releaseManifestPath), "build/bin/env/manifest.json is missing; run node scripts\\build-desktop.js first");
  assert(fs.existsSync(releaseSidecarPath), "build/bin/sidecars/env-sidecar.exe is missing; run node scripts\\build-desktop.js first");
  const releaseManifest = JSON.parse(fs.readFileSync(releaseManifestPath, "utf8"));
  fs.rmSync(runtimeDir, { recursive: true, force: true });

  const child = spawn(exePath, ["--smoke-bootstrap", "--smoke-keepalive-ms=30000"], {
    cwd: releaseDir,
    env: {
      ...process.env,
      AI_TOOLBOX_RUNTIME_DIR: runtimeDir,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  try {
    const bootstrap = await waitForBootstrap(child);
    assert(bootstrap.defaultView === "env", "desktop recovery smoke should default to env");
    assert(bootstrap.sidecar?.mode === "managed-env-sidecar", "desktop recovery smoke should use release sidecar");
    assert(path.resolve(bootstrap.sidecar?.manifestPath || "") === releaseManifestPath, "desktop recovery smoke should use release manifest");
    assert(path.resolve(bootstrap.sidecar?.runtimeDir || "") === runtimeDir, "desktop recovery smoke should use isolated runtime dir");

    const baseUrl = bootstrap.sidecar?.baseUrl;
    const token = bootstrap.sidecar?.token;
    assert(baseUrl && token, "desktop recovery smoke should expose sidecar baseUrl and token");

    const failedInstall = await requestJson(baseUrl, "/api/env/install", token, {
      method: "POST",
      body: JSON.stringify({ ids: ["codex"], simulateFailureIds: ["codex"] }),
    });
    assert(failedInstall.job?.id, "desktop recovery smoke should create a failing dry-run job");
    assert(failedInstall.job?.runId, "desktop recovery smoke should expose the failing run id");
    assert(failedInstall.job?.simulateFailureIds?.includes("codex"), "failing job should preserve requested simulation id");
    assert(
      JSON.stringify(failedInstall.job?.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "failing job should expand codex dependencies immediately",
    );

    const failed = await waitForJob(baseUrl, token, failedInstall.job.id);
    assert(failed.status === "failed", `desktop recovery smoke should fail the simulated run, got ${failed.status}`);
    assert(failed.resumeState === "retryable", "failed dry-run job should be retryable");
    assert(failed.runId === failedInstall.job.runId, "failed dry-run job should preserve run id");
    assert(
      JSON.stringify(failed.requestedTargetIds) === JSON.stringify(["codex"]),
      "failed dry-run job should preserve requested target",
    );
    assert(
      JSON.stringify(failed.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "failed dry-run job should preserve dependency expansion",
    );
    assert(
      JSON.stringify(failed.dependencyTargetIds) === JSON.stringify(["node", "npm"]),
      "failed dry-run job should mark node/npm as dependency targets",
    );
    const failedCodex = failed.items?.find((item) => item.id === "codex" && item.state === "failed");
    assert(failedCodex, "failed dry-run job should contain failed codex item");
    assert(failedCodex.sourceAttempts?.[0]?.source === "domestic", "failed codex item should try domestic source first");
    assert(
      failedCodex.sourceAttempts?.some((attempt) => attempt.source === "global"),
      "failed codex item should include global fallback source",
    );
    assert(failedCodex.verifyResult?.ok === false && failedCodex.verifyResult.mode === "dry-run", "failed codex item should record failed verify result");
    assert(failed.recoveryAvailability?.available === true, "failed dry-run job should expose recovery availability");
    assert(failed.recoveryAvailability?.resumable === true, "failed dry-run job should expose resumable recovery state");
    assert(failed.recoveryAvailability?.reason === "resumable-items-found", "failed dry-run job should explain resumable item recovery");
    assert(
      JSON.stringify(failed.recoveryAvailability?.targetIds) === JSON.stringify(["codex"]),
      "failed dry-run job recovery should target failed codex item only",
    );
    assert(failed.recoveryAvailability?.itemCount === 1, "failed dry-run job recovery should count failed target");
    assert(
      failed.recoveryAvailability?.persistedResume?.exposesLocalPaths === false,
      "failed dry-run job recovery should not expose local resume hint paths",
    );

    const latest = await waitForLatestRun(baseUrl, token, failed.runId);
    const latestFailed = latest.runs?.find((run) => run.runId === failed.runId);
    assert(latestFailed, "latest runs should include failed run before resume");
    assert(latestFailed.recoveryAvailability?.available === true, "latest failed run should expose recovery availability");
    assert(
      JSON.stringify(latestFailed.recoveryAvailability?.targetIds) === JSON.stringify(["codex"]),
      "latest failed run recovery should expose failed codex target",
    );

    const resumed = await requestJson(baseUrl, `/api/env/jobs/${failed.runId}/resume`, token, {
      method: "POST",
    });
    assert(resumed.resumed === true, "resume should start a repair run");
    assert(JSON.stringify(resumed.targetIds) === JSON.stringify(["codex"]), "resume should target failed codex item only");
    assert(resumed.job?.resumeFromRunId === failed.runId, "resume job should point to failed run");
    assert(resumed.recoveryAvailability?.available === true, "resume response should include recovery availability");
    assert(
      JSON.stringify(resumed.recoveryAvailability?.targetIds) === JSON.stringify(["codex"]),
      "resume response recovery should preserve failed codex target",
    );
    assert(resumed.job?.recoveryFromPrevious?.runId === failed.runId, "resume job should preserve previous recovery run id");
    assert(resumed.job?.recoveryFromPrevious?.available === true, "resume job should preserve previous recovery availability");

    const completed = await waitForJob(baseUrl, token, resumed.job.id);
    assert(completed.status === "completed", `resumed dry-run repair should complete, got ${completed.status}`);
    assert(completed.resumeState === "completed", "resumed dry-run repair should expose completed resume state");
    assert(completed.resumeFromRunId === failed.runId, "completed repair should preserve previous run id");
    assert(
      JSON.stringify(completed.requestedTargetIds) === JSON.stringify(["codex"]),
      "completed repair should preserve requested failed target",
    );
    assert(
      JSON.stringify(completed.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "completed repair should expand codex dependencies",
    );
    assert(
      JSON.stringify(completed.dependencyTargetIds) === JSON.stringify(["node", "npm"]),
      "completed repair should mark node/npm dependencies",
    );
    assert(completed.realInstallEnabled === false, "completed repair should keep real install disabled");
    assert(completed.completionCheck?.summary?.total === 9, "completed repair should run final environment recheck for all manifest items");
    assert(completed.completionCheck?.summary?.requiredTotal === 7, "completed repair should keep 7 required P0 items");
    assert(
      completed.completionCheck?.manifestVersion === releaseManifest.version,
      "completed repair completion recheck should preserve release manifest version",
    );
    assert(
      Array.isArray(completed.completionCheck?.results) && completed.completionCheck.results.length === 9,
      "completed repair completion recheck should expose all manifest recheck results",
    );
    assert(
      Array.isArray(completed.completionCheck?.summary?.blockingIds),
      "completed repair completion recheck should expose blocking ids",
    );
    assert(
      completed.events?.some((event) => event.state === "completion-check"),
      "completed repair should log structured completion recheck event",
    );
    assert(
      completed.items.every((item) => item.verifyResult && typeof item.verifyResult.checkedAt === "string"),
      "completed repair items should expose structured verify results",
    );
    const repairedItems = completed.items.filter((item) => ["node", "npm", "codex"].includes(item.id));
    assert(repairedItems.length === 3, "completed repair should include codex and dependency item results");
    assert(
      repairedItems.every((item) => item.verifyResult?.ok === true),
      "completed repair should record successful verify results for codex and dependencies",
    );
    assert(
      completed.items?.some((item) => item.id === "codex" && item.verifyResult?.ok === true && ["dry-run", "precheck-skip"].includes(item.verifyResult?.mode)),
      "completed repair should verify codex item with a dry-run or precheck-skip verify result",
    );
    assert(completed.recoveryAvailability?.available === false, "completed repair should no longer expose active recovery availability");
    assert(completed.recoveryFromPrevious?.available === true, "completed repair should preserve previous recovery evidence");

    console.log("PASS desktop release install recovery smoke verified");
  } finally {
    child.kill();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
