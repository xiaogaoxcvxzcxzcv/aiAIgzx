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
      reject(new Error(`desktop install smoke did not print bootstrap. stdout=${stdout} stderr=${stderr}`));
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
        reject(new Error(`desktop install smoke exited early with code ${code}. stderr=${stderr}`));
      }
    });
  });
}

async function waitForJob(baseUrl, token, jobId) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const payload = await requestJson(baseUrl, `/api/env/jobs/${jobId}`, token);
    if (payload.job.status !== "queued" && payload.job.status !== "running") {
      return payload.job;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`install dry-run job ${jobId} did not finish`);
}

async function main() {
  assert(fs.existsSync(exePath), "build/bin/AI-Toolbox.exe is missing; run node scripts\\build-desktop.js first");
  assert(fs.existsSync(releaseManifestPath), "build/bin/env/manifest.json is missing; run node scripts\\build-desktop.js first");
  assert(fs.existsSync(releaseSidecarPath), "build/bin/sidecars/env-sidecar.exe is missing; run node scripts\\build-desktop.js first");
  const releaseManifest = JSON.parse(fs.readFileSync(releaseManifestPath, "utf8"));

  const child = spawn(exePath, ["--smoke-bootstrap", "--smoke-keepalive-ms=20000"], {
    cwd: releaseDir,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  try {
    const bootstrap = await waitForBootstrap(child);
    assert(bootstrap.defaultView === "env", "desktop install smoke should default to env");
    assert(bootstrap.sidecar?.mode === "managed-env-sidecar", "desktop install smoke should use release sidecar");
    assert(path.resolve(bootstrap.sidecar?.manifestPath || "") === releaseManifestPath, "desktop install smoke should use release manifest");

    const baseUrl = bootstrap.sidecar?.baseUrl;
    const token = bootstrap.sidecar?.token;
    assert(baseUrl && token, "desktop install smoke should expose sidecar baseUrl and token");

    const preflight = await requestJson(baseUrl, "/api/env/install/preflight", token, {
      method: "POST",
      body: JSON.stringify({ ids: ["codex"] }),
    });
    assert(preflight.preflight?.realInstallEnabled === true, "desktop install preflight should expose the enabled real install manifest switch");
    assert(
      JSON.stringify(preflight.preflight?.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "desktop install preflight should expand codex dependencies",
    );
    assert(
      preflight.preflight?.items?.every((item) => item.sourceAttempts?.[0]?.source === "domestic"),
      "desktop install preflight should keep domestic source first",
    );
    assert(
      preflight.preflight?.items?.some((item) => item.sourceAttempts?.some((attempt) => attempt.source === "global")),
      "desktop install preflight should include global fallback attempts",
    );

    const install = await requestJson(baseUrl, "/api/env/install", token, {
      method: "POST",
      body: JSON.stringify({ ids: ["codex"] }),
    });
    assert(install.job?.id, "desktop install dry-run should create a job");
    assert(install.job?.realInstallEnabled === false, "desktop install dry-run job should keep real install disabled");
    assert(
      JSON.stringify(install.job?.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "desktop install dry-run job should expand codex dependencies",
    );

    const completed = await waitForJob(baseUrl, token, install.job.id);
    assert(completed.status === "completed", `desktop install dry-run should complete, got ${completed.status}`);
    assert(completed.realInstallEnabled === false, "completed dry-run job should keep real install disabled");
    assert(completed.completionCheck?.summary?.total === 9, "completed dry-run job should run completion recheck for all manifest items");
    assert(completed.completionCheck?.summary?.requiredTotal === 7, "completed dry-run job should keep 7 required P0 items");
    assert(
      completed.completionCheck?.manifestVersion === releaseManifest.version,
      "completed dry-run completion recheck should preserve release manifest version",
    );
    assert(
      Array.isArray(completed.completionCheck?.results) && completed.completionCheck.results.length === 9,
      "completed dry-run completion recheck should expose all manifest recheck results",
    );
    assert(
      Array.isArray(completed.completionCheck?.summary?.blockingIds),
      "completed dry-run completion recheck should expose blocking ids",
    );
    assert(completed.items?.length >= 1, "completed dry-run job should contain item results");
    const installItems = completed.items.filter((item) => item.state !== "skipped");
    const codexItem = completed.items.find((item) => item.id === "codex");
    assert(codexItem, "completed dry-run job should contain codex result");
    assert(installItems.length >= 1 || codexItem.state === "skipped", "completed dry-run job should either install codex or skip it after precheck");
    assert(installItems.every((item) => item.sourceAttempts?.[0]?.source === "domestic"), "completed dry-run install queue should start with domestic source");
    assert(
      installItems.length === 0 || installItems.some((item) => item.sourceAttempts?.some((attempt) => attempt.source === "global")),
      "completed dry-run install queue should include global fallback attempts when install work is needed",
    );
    assert(
      completed.items.every((item) => item.verifyResult && typeof item.verifyResult.checkedAt === "string"),
      "completed dry-run items should expose structured verify results",
    );
    assert(
      installItems.every((item) => item.verifyResult?.ok === true && item.verifyResult?.mode === "dry-run"),
      "completed dry-run install queue items should record successful dry-run verify results",
    );
    assert(
      completed.items
        .filter((item) => item.state === "skipped")
        .every((item) => item.verifyResult?.ok === true && item.verifyResult?.mode === "precheck-skip"),
      "completed dry-run skipped items should record successful precheck verify results",
    );
    assert(
      completed.events?.some((event) => event.state === "completion-check"),
      "completed dry-run job should log structured completion recheck event",
    );

    console.log("PASS desktop release install dry-run smoke verified");
  } finally {
    child.kill();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
