const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const execute = process.argv.includes("--execute");
const targetArg = process.argv.find((arg) => arg.startsWith("--targets="));
const previewMissingArg = process.argv.find((arg) => arg.startsWith("--preview-missing-targets="));
function listArgValues(arg, prefix) {
  return arg ? arg.slice(prefix.length).split(",").map((value) => value.trim()).filter(Boolean) : [];
}
const explicitTargetIds = listArgValues(targetArg, "--targets=");
const previewMissingTargetIds = listArgValues(previewMissingArg, "--preview-missing-targets=");
const targetIds = explicitTargetIds.length ? explicitTargetIds : (previewMissingTargetIds.length ? previewMissingTargetIds : null);
const runtimeRoot = path.join(root, "runtime", `local-real-install-smoke-${uniqueRunStamp()}`);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function timestamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function uniqueRunStamp() {
  const now = new Date();
  const pad = (value, size = 2) => String(value).padStart(size, "0");
  return [
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${pad(now.getMilliseconds(), 3)}`,
    `pid${process.pid}`,
  ].join("-");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { raw: text };
  }
  return { response, payload, text };
}

async function waitForLine(readable, predicate, timeoutMs) {
  let buffer = "";
  const startedAt = Date.now();
  return await new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      if (Date.now() - startedAt > timeoutMs) {
        clearInterval(timer);
        cleanup();
        reject(new Error(`Timed out waiting for sidecar startup. Output:\n${buffer}`));
      }
    }, 250);
    function cleanup() {
      clearInterval(timer);
      readable.off("data", onData);
    }
    function onData(chunk) {
      buffer += chunk.toString();
      for (const line of buffer.split(/\r?\n/)) {
        if (!line.trim()) continue;
        let parsed = null;
        try {
          parsed = JSON.parse(line);
        } catch {
          continue;
        }
        if (predicate(parsed)) {
          cleanup();
          resolve(parsed);
          return;
        }
      }
    }
    readable.on("data", onData);
  });
}

function selectedTargetsFromCheck(checkPayload) {
  if (targetIds?.length) return targetIds;
  const items = checkPayload.results || checkPayload.items || [];
  return items
    .filter((item) => ["install", "repair", "failed", "missing"].includes(item.state))
    .map((item) => item.id)
    .filter(Boolean);
}

function previewResultsWithMissingTargets(checkPayload, missingIds = []) {
  const missingSet = new Set(missingIds);
  const results = (checkPayload.results || checkPayload.items || []).map((item) => {
    if (!item?.id || !missingSet.has(item.id)) return item;
    return {
      ...item,
      state: "install",
      version: "",
      detail: "preview-only forced missing target for local smoke planning; no system mutation",
    };
  });
  const coveredIds = new Set(results.map((item) => item?.id).filter(Boolean));
  for (const id of missingSet) {
    if (!coveredIds.has(id)) {
      results.push({
        id,
        name: id,
        state: "install",
        version: "",
        detail: "preview-only forced missing target for local smoke planning; no system mutation",
      });
    }
  }
  return results;
}

async function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function assertDiagnosticsBundle(diagnostics) {
  assert(diagnostics.filePath, "diagnostics should return a report file path");
  assert(diagnostics.diagnosticsBundleDir, "diagnostics should return a complete bundle directory");
  assert(diagnostics.summaryPath, "diagnostics should return SUMMARY.txt path");
  assert(diagnostics.runtimeArtifactsPath, "diagnostics should return runtime-artifacts.json path");
  assert(diagnostics.runtimeArtifacts?.mode === "sidecar-diagnostics-runtime-artifacts", "diagnostics should include runtime artifact summary");
  assert(fs.statSync(diagnostics.filePath).isFile(), "diagnostics report should exist on disk");
  assert(fs.statSync(diagnostics.summaryPath).isFile(), "diagnostics SUMMARY.txt should exist on disk");
  assert(fs.statSync(diagnostics.runtimeArtifactsPath).isFile(), "diagnostics runtime-artifacts.json should exist on disk");
  assert(fs.statSync(path.join(diagnostics.diagnosticsBundleDir, "app.log")).isFile(), "diagnostics bundle should copy app.log");
  for (const artifactDir of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
    assert(
      fs.statSync(path.join(diagnostics.diagnosticsBundleDir, artifactDir)).isDirectory(),
      `diagnostics bundle should include ${artifactDir} directory even when it is empty`,
    );
  }
  const runtimeArtifacts = JSON.parse(fs.readFileSync(diagnostics.runtimeArtifactsPath, "utf8"));
  const artifactNames = new Set((runtimeArtifacts.artifacts || []).map((artifact) => artifact.name));
  for (const artifactName of ["install-runs", "real-run-locks", "command-logs", "handler-transactions", "app.log"]) {
    assert(artifactNames.has(artifactName), `runtime-artifacts.json should list ${artifactName}`);
  }
  const summaryText = fs.readFileSync(diagnostics.summaryPath, "utf8");
  assert(summaryText.includes("AppLogCopied=true"), "diagnostics summary should record copied app log");
}

async function exportAndVerifyDiagnostics(baseUrl, runtimeRoot, label) {
  const diagnostics = await fetchJson(`${baseUrl}/api/diagnostics/export`, { method: "POST" });
  await writeJson(path.join(runtimeRoot, `local-smoke-diagnostics-response-${label}.json`), diagnostics.payload);
  await writeJson(path.join(runtimeRoot, "local-smoke-diagnostics-response.json"), diagnostics.payload);
  assert(diagnostics.response.status === 200 && diagnostics.payload?.ok === true, `diagnostics export failed: ${diagnostics.text}`);
  assertDiagnosticsBundle(diagnostics.payload);
  return diagnostics.payload;
}

async function main() {
  assert(
    !(execute && previewMissingTargetIds.length),
    "--preview-missing-targets is preflight-only and cannot be combined with --execute",
  );

  fs.mkdirSync(runtimeRoot, { recursive: true });
  const manifestPath = path.join(root, "env", "manifest.json");
  const sidecarPath = path.join(root, "sidecar-src", "dev-sidecar.js");
  assert(fs.existsSync(manifestPath), "env/manifest.json missing");
  assert(fs.existsSync(sidecarPath), "sidecar-src/dev-sidecar.js missing");

  const child = spawn(process.execPath, [sidecarPath], {
    cwd: root,
    windowsHide: true,
    env: cleanEnv({
      PORT: "0",
      HOST: "127.0.0.1",
      AI_TOOLBOX_RUNTIME_DIR: runtimeRoot,
      AI_TOOLBOX_MANIFEST_PATH: manifestPath,
    }),
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  try {
    const started = await waitForLine(child.stdout, (payload) => payload.ok === true && payload.baseUrl, 15000);
    const baseUrl = started.baseUrl;
    console.log(`INFO sidecar: ${baseUrl}`);
    console.log(`INFO runtime: ${runtimeRoot}`);

    const health = await fetchJson(`${baseUrl}/health`);
    await writeJson(path.join(runtimeRoot, "local-smoke-health.json"), health.payload);
    assert(health.response.status === 200 && health.payload?.ok === true, `health failed: ${health.text}`);

    const check = await fetchJson(`${baseUrl}/api/env/check`, { method: "POST" });
    await writeJson(path.join(runtimeRoot, "local-smoke-check.json"), check.payload);
    assert(check.response.status === 200 && check.payload?.ok === true, `check failed: ${check.text}`);

    const targets = selectedTargetsFromCheck(check.payload);
    await writeJson(path.join(runtimeRoot, "local-smoke-targets.json"), {
      targets,
      explicitTargetIds,
      previewMissingTargetIds,
      previewMissing: previewMissingTargetIds.length > 0,
      execute,
    });
    console.log(`INFO targets: ${targets.join(",") || "(none)"}`);
    if (previewMissingTargetIds.length) {
      console.log(`INFO preview missing targets: ${previewMissingTargetIds.join(",")}`);
    }

    const previewResults = previewMissingTargetIds.length
      ? previewResultsWithMissingTargets(check.payload, previewMissingTargetIds)
      : null;
    if (previewResults) {
      await writeJson(path.join(runtimeRoot, "local-smoke-preview-results.json"), {
        mode: "preview-missing-targets",
        warning: "preflight-only; no system mutation; do not combine with --execute",
        previewMissingTargetIds,
        results: previewResults,
      });
    }

    const planBody = {
      ids: targets,
      realInstall: true,
      userAuthorized: true,
      executorEnabled: true,
      desktopOneClick: true,
      origin: "desktop-env-one-click",
      ...(previewResults ? { results: previewResults } : {}),
    };
    const plan = await fetchJson(`${baseUrl}/api/env/install/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(planBody),
    });
    await writeJson(path.join(runtimeRoot, "local-smoke-plan.json"), plan.payload);
    assert(plan.response.status === 200 && plan.payload?.ok === true, `install plan failed: ${plan.text}`);
    if (previewResults) {
      const installIds = plan.payload?.admission?.queues?.installIds || [];
      assert(plan.payload.previewResultsControlled === true, "preview missing targets should use controlled preview results");
      assert(plan.payload.admission?.queues?.installCount > 0, "preview missing targets should produce a non-empty install queue");
      for (const id of previewMissingTargetIds) {
        assert(installIds.includes(id), `preview install queue should include ${id}`);
      }
      await writeJson(path.join(runtimeRoot, "local-smoke-plan-summary.json"), {
        previewResultsControlled: plan.payload.previewResultsControlled,
        requestedTargetIds: plan.payload.admission?.requestedTargetIds || [],
        expandedTargetIds: plan.payload.admission?.expandedTargetIds || [],
        installIds,
        skipIds: plan.payload.admission?.queues?.skipIds || [],
        canStart: plan.payload.admission?.canStart === true,
        willMutateSystem: plan.payload.admission?.willMutateSystem === true,
      });
    }

    if (!execute) {
      const diagnostics = await exportAndVerifyDiagnostics(baseUrl, runtimeRoot, "preflight");
      console.log("PASS local real install smoke preflight only. Re-run with --execute to mutate the machine.");
      console.log(`INFO diagnostics: ${diagnostics.diagnosticsBundleDir}`);
      return;
    }

    if (!targets.length) {
      const diagnostics = await exportAndVerifyDiagnostics(baseUrl, runtimeRoot, "execute-no-targets");
      console.log("PASS local real install smoke execute skipped: no install/repair targets found.");
      console.log(`INFO diagnostics: ${diagnostics.diagnosticsBundleDir}`);
      return;
    }

    const install = await fetchJson(`${baseUrl}/api/env/install`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(planBody),
    });
    await writeJson(path.join(runtimeRoot, "local-smoke-install-start.json"), install.payload);
    assert(install.response.status < 400 && install.payload?.job?.id, `install start failed: ${install.text}`);

    const jobId = install.payload.job.id;
    const startedAt = Date.now();
    let latest = install.payload.job;
    while (Date.now() - startedAt < 90 * 60 * 1000) {
      const job = await fetchJson(`${baseUrl}/api/env/jobs/${jobId}`, { method: "GET" });
      await writeJson(path.join(runtimeRoot, "local-smoke-job-latest.json"), job.payload);
      if (job.payload?.job) latest = job.payload.job;
      if (["completed", "failed", "blocked", "cancelled"].includes(latest.status)) break;
      await wait(2000);
    }
    await writeJson(path.join(runtimeRoot, "local-smoke-job-final.json"), latest);

    const diagnostics = await exportAndVerifyDiagnostics(baseUrl, runtimeRoot, "execute-final");

    console.log(`PASS local real install smoke finished with status: ${latest.status}`);
    console.log(`INFO diagnostics: ${diagnostics.diagnosticsBundleDir}`);
    if (latest.status !== "completed") process.exitCode = 2;
  } finally {
    if (child.exitCode === null && !child.killed) {
      try {
        child.kill();
      } catch {
        // Process may already be gone.
      }
    }
    if (stderr.trim()) {
      fs.writeFileSync(path.join(runtimeRoot, "local-smoke-stderr.txt"), stderr, "utf8");
    }
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
