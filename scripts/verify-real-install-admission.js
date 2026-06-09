const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const {
  buildRealInstallAdmission,
  buildRealInstallExecutionPlan,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const sidecarPath = path.join(root, "sidecar-src", "dev-sidecar.js");
const runtimeDir = path.join(root, "runtime", "verify-real-install-admission");
const token = "verify-real-install-admission-token";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function requestJson(baseUrl, pathname, options = {}) {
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

async function requestStatus(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      "x-ai-toolbox-token": token,
      ...(options.headers || {}),
    },
  });
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  return { status: response.status, payload };
}

async function waitForStartup(child) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`sidecar did not announce startup. stdout=${stdout} stderr=${stderr}`));
    }, 6000);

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
      reject(new Error(`sidecar exited early with code ${code}. stdout=${stdout} stderr=${stderr}`));
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    root,
    runId: "admission-static-run",
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
  });
  const admission = buildRealInstallAdmission(manifest, [], ["codex"], {
    root,
    runId: "admission-static-run",
    plan,
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
  });

  assert(admission.mode === "real-install-admission", "admission should expose canonical mode");
  assert(admission.status === "blocked-before-start", "admission should block before start");
  assert(admission.canStart === false, "admission must not start while real executor is blocked");
  assert(admission.runtimeGuarantees.willMutateSystem === false, "admission must not mutate system");
  assert(JSON.stringify(admission.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]), "admission should expand codex dependencies");
  assert(admission.queues.installIds.includes("codex"), "admission should include codex in install queue");
  assert(admission.queues.dependencyIds.includes("node") && admission.queues.dependencyIds.includes("npm"), "admission should identify dependency ids");
  assert(admission.sourcePolicy.domesticFirst === true, "admission should preserve domestic-first source policy");
  assert(admission.sourcePolicy.fallbackAfterFailureOnly === true, "admission should preserve global fallback policy");
  assert(admission.freshEnvironmentCheck.required === true, "admission should require fresh env check");
  assert(admission.freshEnvironmentCheck.attached === true, "admission should attach fresh env check evidence");
  assert(admission.runLock.mode === "real-install-run-lock-plan", "admission should expose run lock plan");
  assert(admission.runLock.acquired === false && admission.runLock.willAcquire === false, "admission should not acquire lock while blocked");
  assert(admission.authorizationTicket?.issued === true, "admission should preserve per-run preview ticket");
  assert(admission.blockers.includes("real-executor-not-implemented"), "admission should preserve executor blocker");
  assert(admission.blockedSnapshot?.mode === "real-install-blocked-snapshot", "admission should include blocked snapshot");

  fs.rmSync(runtimeDir, { recursive: true, force: true });
  fs.mkdirSync(runtimeDir, { recursive: true });
  const child = spawn(process.execPath, [sidecarPath], {
    cwd: root,
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: "0",
      AI_TOOLBOX_SIDECAR_TOKEN: token,
      AI_TOOLBOX_RUNTIME_DIR: runtimeDir,
      AI_TOOLBOX_APP_ROOT: root,
      AI_TOOLBOX_MANIFEST_PATH: manifestPath,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  try {
    const startup = await waitForStartup(child);
    const apiAdmission = await requestJson(startup.baseUrl, "/api/env/install/admission", {
      method: "POST",
      body: JSON.stringify({
        ids: ["codex"],
        authorizationPreview: true,
        userAuthorized: true,
        executorEnabled: true,
        desktopOneClick: true,
        origin: "desktop-env-one-click",
        runId: "api-admission-run",
      }),
    });
    assert(apiAdmission.admission?.mode === "real-install-admission", "admission API should expose canonical mode");
    assert(apiAdmission.admission?.canStart === false, "admission API should fail closed");
    assert(apiAdmission.admission?.freshEnvironmentCheck?.attached === true, "admission API should attach fresh check");
    assert(apiAdmission.admission?.runLock?.willAcquire === false, "admission API should not acquire run lock");

    const apiPlan = await requestJson(startup.baseUrl, "/api/env/install/plan", {
      method: "POST",
      body: JSON.stringify({ ids: ["codex"] }),
    });
    assert(apiPlan.admission?.mode === "real-install-admission", "real install plan API should expose admission");
    assert(apiPlan.admission?.runtimeGuarantees?.willMutateSystem === false, "plan admission must not mutate system");

    const forbiddenRealInstall = await requestStatus(startup.baseUrl, "/api/env/install", {
      method: "POST",
      body: JSON.stringify({
        ids: ["codex"],
        realInstall: true,
        authorizationPreview: true,
        userAuthorized: true,
        executorEnabled: true,
        desktopOneClick: true,
        origin: "desktop-env-one-click",
      }),
    });
    assert(forbiddenRealInstall.status === 403, "real install request should still be rejected");
    assert(forbiddenRealInstall.payload.admission?.mode === "real-install-admission", "rejected real install should return admission");
    assert(forbiddenRealInstall.payload.admission?.canStart === false, "rejected real install admission should fail closed");
    assert(forbiddenRealInstall.payload.job?.realInstallAdmission?.mode === "real-install-admission", "blocked job snapshot should persist admission");
    assert(forbiddenRealInstall.payload.job?.realInstallAdmission?.runId === forbiddenRealInstall.payload.job?.runId, "job admission should bind run id");
    assert(forbiddenRealInstall.payload.job?.realInstallAdmission?.runtimeGuarantees?.willMutateSystem === false, "job admission must guarantee no mutation");
    assert(fs.existsSync(forbiddenRealInstall.payload.job?.snapshotPath || ""), "blocked job snapshot should be persisted");

    console.log("PASS real install admission verified");
  } finally {
    child.kill();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
