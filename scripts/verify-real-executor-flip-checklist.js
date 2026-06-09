const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const {
  buildInstallCapabilities,
  buildRealExecutorFlipChecklist,
  buildRealInstallExecutionPlan,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const sidecarPath = path.join(root, "sidecar-src", "dev-sidecar.js");
const runtimeDir = path.join(root, "runtime", "verify-real-executor-flip-checklist");
const token = "verify-real-executor-flip-checklist-token";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function blockerSet(checklist) {
  return new Set(checklist.blockers || []);
}

const releaseSmokeEvidence = {
  verified: true,
  scripts: [
    "scripts/verify-release-sidecar.js",
    "scripts/verify-release-layout.js",
  ],
  source: "verify-real-executor-flip-checklist",
};

const desktopSmokeEvidence = {
  verified: true,
  scripts: [
    "scripts/verify-desktop-bootstrap.js",
    "scripts/verify-desktop-env-check.js",
    "scripts/verify-desktop-install-dry-run.js",
    "scripts/verify-desktop-install-recovery.js",
  ],
  source: "verify-real-executor-flip-checklist",
};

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
  const defaultChecklist = buildRealExecutorFlipChecklist(manifest, { root });
  assert(defaultChecklist.mode === "real-executor-flip-checklist", "checklist should expose canonical mode");
  assert(defaultChecklist.status === "blocked", "default checklist should stay blocked");
  assert(defaultChecklist.runtimeGuarantees.willMutateSystem === false, "checklist must not mutate system");
  assert(defaultChecklist.developmentAuthorization.authorized === true, "development authorization should be recorded");
  assert(defaultChecklist.runAuthorization.previewOnly === true, "default run authorization should remain preview-only");
  assert(defaultChecklist.runAuthorization.canExecute === false, "default run authorization must not execute");
  assert(defaultChecklist.checks.some((check) => check.key === "desktop-ui-env-first-gate" && check.satisfied === true), "checklist should verify desktop env-first gate");
  assert(defaultChecklist.checks.some((check) => check.key === "frontend-real-install-payload-gate" && check.satisfied === true), "checklist should verify frontend real-install payload gate");
  assert(defaultChecklist.checks.some((check) => check.key === "manifest-real-install-enabled" && check.satisfied === true), "checklist should verify manifest real install switch is enabled");
  assert(defaultChecklist.checks.some((check) => check.key === "executor-constant-implemented" && check.satisfied === true), "checklist should verify executor implementation switch is enabled");
  assert(blockerSet(defaultChecklist).has("desktop-one-click-origin-missing"), "default checklist should require desktop origin");
  assert(blockerSet(defaultChecklist).has("fresh-environment-check-missing"), "default checklist should require fresh check");
  assert(blockerSet(defaultChecklist).has("release-smoke-not-verified"), "default checklist should require release smoke evidence");
  assert(blockerSet(defaultChecklist).has("desktop-smoke-not-verified"), "default checklist should require desktop smoke evidence");
  assert(defaultChecklist.smokeEvidence?.release?.missingScripts?.includes("scripts/verify-release-sidecar.js"), "default checklist should explain missing release smoke scripts");
  assert(defaultChecklist.smokeEvidence?.desktop?.missingScripts?.includes("scripts/verify-desktop-install-recovery.js"), "default checklist should explain missing desktop smoke scripts");

  const booleanSmokeChecklist = buildRealExecutorFlipChecklist(manifest, {
    root,
    targetIds: ["codex"],
    runId: "flip-checklist-boolean-smoke",
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    releaseSmokeVerified: true,
    desktopSmokeVerified: true,
  });
  assert(blockerSet(booleanSmokeChecklist).has("release-smoke-not-verified"), "bare releaseSmokeVerified boolean should not satisfy smoke evidence gate");
  assert(blockerSet(booleanSmokeChecklist).has("desktop-smoke-not-verified"), "bare desktopSmokeVerified boolean should not satisfy smoke evidence gate");
  assert(booleanSmokeChecklist.smokeEvidence?.release?.rawBoolean === true, "checklist should expose raw boolean release smoke evidence as insufficient");
  assert(booleanSmokeChecklist.smokeEvidence?.desktop?.rawBoolean === true, "checklist should expose raw boolean desktop smoke evidence as insufficient");

  const partialSmokeChecklist = buildRealExecutorFlipChecklist(manifest, {
    root,
    targetIds: ["codex"],
    runId: "flip-checklist-partial-smoke",
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    releaseSmokeEvidence: {
      verified: true,
      scripts: ["scripts/verify-release-sidecar.js"],
    },
    desktopSmokeEvidence,
  });
  assert(blockerSet(partialSmokeChecklist).has("release-smoke-not-verified"), "partial release smoke script evidence should not satisfy smoke gate");
  assert(partialSmokeChecklist.smokeEvidence?.release?.missingScripts?.includes("scripts/verify-release-layout.js"), "partial release smoke evidence should list missing release layout verifier");
  assert(!blockerSet(partialSmokeChecklist).has("desktop-smoke-not-verified"), "complete desktop smoke evidence should satisfy desktop smoke gate");

  const preparedChecklist = buildRealExecutorFlipChecklist(manifest, {
    root,
    targetIds: ["codex"],
    runId: "flip-checklist-run-001",
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    releaseSmokeEvidence,
    desktopSmokeEvidence,
  });
  const preparedBlockers = blockerSet(preparedChecklist);
  assert(preparedChecklist.runAuthorization.issued === true, "prepared checklist should issue a bound run ticket");
  assert(preparedChecklist.runAuthorization.previewOnly === false, "prepared checklist ticket should be executable after final switches are enabled");
  assert(preparedChecklist.runAuthorization.canExecute === true, "prepared checklist ticket should execute when every per-run gate passes");
  assert(!preparedBlockers.has("real-install-disabled"), "prepared checklist should not require manifest flip after it is enabled");
  assert(!preparedBlockers.has("real-executor-not-implemented"), "prepared checklist should not require executor flip after it is implemented");
  assert(!preparedBlockers.has("authorization-ticket-not-executable"), "prepared checklist should accept the executable desktop ticket");
  assert(!preparedBlockers.has("desktop-one-click-origin-missing"), "prepared checklist should satisfy desktop one-click origin");
  assert(!preparedBlockers.has("authorization-ticket-missing"), "prepared checklist should satisfy ticket issuance");
  assert(!preparedBlockers.has("fresh-environment-check-missing"), "prepared checklist should satisfy fresh check");
  assert(!preparedBlockers.has("release-smoke-not-verified"), "prepared checklist should accept release smoke evidence");
  assert(!preparedBlockers.has("desktop-smoke-not-verified"), "prepared checklist should accept desktop smoke evidence");
  assert(preparedChecklist.smokeEvidence?.release?.satisfied === true, "prepared checklist should expose satisfied release smoke evidence");
  assert(preparedChecklist.smokeEvidence?.desktop?.satisfied === true, "prepared checklist should expose satisfied desktop smoke evidence");
  assert(preparedChecklist.checks.some((check) => check.key === "command-spawn-gates-ready-except-executor" && check.satisfied === true), "prepared checklist should prove command spawn gates are ready except executor");
  assert(!preparedBlockers.has("release-manifest-not-synced"), "prepared checklist requires release manifest sync");
  assert(preparedChecklist.status === "ready-to-enable-real-execution", "prepared checklist should be ready once switches, gates, smoke, and release sync are satisfied");
  assert(preparedChecklist.canFlipExecutorConstant === true, "prepared checklist should allow the already-reviewed executor state");

  const capabilities = buildInstallCapabilities(manifest, { root });
  assert(capabilities.realExecutorFlipChecklist?.mode === "real-executor-flip-checklist", "capabilities should expose flip checklist");
  assert(capabilities.realExecutorFlipChecklist.runtimeGuarantees.willSpawn === false, "capabilities checklist must not spawn");
  assert(!capabilities.realExecutorFlipChecklist.blockers.includes("real-executor-not-implemented"), "capabilities checklist should not preserve executor blocker after implementation");

  const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
    root,
    authorizationPreview: true,
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    runId: "flip-checklist-plan-run",
    freshEnvironmentCheckReady: true,
  });
  assert(plan.realExecutorFlipChecklist?.mode === "real-executor-flip-checklist", "real install plan should expose flip checklist");
  assert(!plan.realExecutorFlipChecklist.blockers.includes("real-executor-not-implemented"), "plan checklist should not preserve executor blocker after implementation");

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
    const apiChecklist = await requestJson(startup.baseUrl, "/api/env/install/real-executor-checklist", {
      method: "POST",
      body: JSON.stringify({
        ids: ["codex"],
        authorizationPreview: true,
        userAuthorized: true,
        executorEnabled: true,
        desktopOneClick: true,
        origin: "desktop-env-one-click",
        runId: "api-flip-checklist-run",
        freshEnvironmentCheckReady: true,
        releaseSmokeEvidence,
        desktopSmokeEvidence,
      }),
    });
    assert(apiChecklist.checklist?.mode === "real-executor-flip-checklist", "API should expose checklist");
    assert(apiChecklist.checklist?.status === "ready-to-enable-real-execution", "API checklist should report ready after final switches are enabled");
    assert(apiChecklist.checklist?.runtimeGuarantees?.willMutateSystem === false, "API checklist must not mutate system");

    const apiCapabilities = await requestJson(startup.baseUrl, "/api/env/install/capabilities");
    assert(apiCapabilities.installCapabilities?.realExecutorFlipChecklist?.mode === "real-executor-flip-checklist", "capabilities API should expose checklist");

    console.log("PASS real executor flip checklist verified");
  } finally {
    child.kill();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
