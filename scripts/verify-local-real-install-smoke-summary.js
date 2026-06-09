const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const scriptPath = path.join(root, "scripts", "summarize-local-real-install-smoke.js");
const fixturesRoot = path.join(root, "runtime", "local-real-install-smoke-summary-fixtures");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeDiagnosticsBundle(runtimeDir, options = {}) {
  const bundleDir = path.join(runtimeDir, "diagnostics", "desktop-diagnostics-fixture");
  fs.mkdirSync(bundleDir, { recursive: true });
  fs.writeFileSync(path.join(bundleDir, "SUMMARY.txt"), "AppLogCopied=true\n", "utf8");
  fs.writeFileSync(path.join(bundleDir, "runtime-artifacts.json"), JSON.stringify({
    mode: "sidecar-diagnostics-runtime-artifacts",
    artifacts: ["install-runs", "real-run-locks", "command-logs", "handler-transactions", "app.log"].map((name) => ({ name })),
  }, null, 2), "utf8");
  fs.writeFileSync(path.join(bundleDir, "app.log"), "fixture app log\n", "utf8");
  for (const dirName of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
    const dir = path.join(bundleDir, dirName);
    fs.mkdirSync(dir, { recursive: true });
    if (options.withMutationArtifacts && dirName !== "real-run-locks") {
      fs.writeFileSync(path.join(dir, `${dirName}-fixture.json`), "{}\n", "utf8");
    }
  }
  return bundleDir;
}

function makeFixture(name, options) {
  const runtimeDir = path.join(fixturesRoot, `local-real-install-smoke-${name}`);
  fs.mkdirSync(runtimeDir, { recursive: true });
  const checkSummary = options.checkSummary || {
    total: 7,
    passedCount: options.allPassed === false ? 6 : 7,
    missingCount: options.allPassed === false ? 1 : 0,
    repairCount: 0,
    manualCount: 0,
    failedCount: 0,
    ready: options.allPassed !== false,
    blockingIds: options.allPassed === false ? ["git"] : [],
    blockingItems: [],
  };
  writeJson(path.join(runtimeDir, "local-smoke-check.json"), {
    ok: true,
    summary: checkSummary,
    results: [],
  });
  writeJson(path.join(runtimeDir, "local-smoke-targets.json"), {
    targets: options.targets || [],
    explicitTargetIds: [],
    previewMissingTargetIds: options.previewMissing ? (options.targets || []) : [],
    previewMissing: options.previewMissing === true,
    execute: options.execute === true,
  });
  writeJson(path.join(runtimeDir, "local-smoke-plan.json"), {
    ok: true,
    admission: {
      canStart: options.execute === true && (options.targets || []).length > 0,
      willExecute: options.execute === true && (options.targets || []).length > 0,
      willMutateSystem: options.execute === true && (options.targets || []).length > 0,
      queues: {
        installIds: options.targets || [],
        skipIds: options.targets?.length ? [] : ["webview2", "git", "python", "node", "npm", "claude", "codex"],
      },
      blockers: [],
    },
  });
  if (options.installStart) {
    writeJson(path.join(runtimeDir, "local-smoke-install-start.json"), { job: { id: "fixture-job", status: "running" } });
  }
  if (options.finalJobStatus) {
    writeJson(path.join(runtimeDir, "local-smoke-job-final.json"), {
      id: "fixture-job",
      status: options.finalJobStatus,
      items: (options.targets || []).map((id) => ({ id, state: options.finalJobStatus === "completed" ? "installed_verified" : "failed" })),
    });
  }
  const bundleDir = writeDiagnosticsBundle(runtimeDir, { withMutationArtifacts: options.withMutationArtifacts });
  writeJson(path.join(runtimeDir, "local-smoke-diagnostics-response.json"), {
    ok: true,
    diagnosticsBundleDir: bundleDir,
  });
  return runtimeDir;
}

function runSummary(runtimeDir) {
  const result = spawnSync(process.execPath, [scriptPath, runtimeDir], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, `summarizer failed for ${runtimeDir}`);
  return readJson(path.join(runtimeDir, "LOCAL-REAL-INSTALL-SMOKE-SUMMARY.json"));
}

assert(fs.existsSync(scriptPath), "summarize-local-real-install-smoke.js missing");
const script = fs.readFileSync(scriptPath, "utf8");
assert(script.includes("all-installed-no-targets"), "summary script should classify all-installed no-target evidence");
assert(script.includes("execute-skipped-no-targets"), "summary script should classify execute no-target skips");
assert(script.includes("realInstallMutationProven"), "summary script should expose real mutation proof");
assert(script.includes("doesNotReplaceVmSmoke"), "summary script should warn that local no-target evidence does not replace VM smoke");

assert(fixturesRoot.startsWith(path.join(root, "runtime") + path.sep), "fixture root must stay inside runtime");
fs.rmSync(fixturesRoot, { recursive: true, force: true });
fs.mkdirSync(fixturesRoot, { recursive: true });

const allInstalled = runSummary(makeFixture("all-installed", {
  execute: false,
  targets: [],
}));
assert(allInstalled.classification === "all-installed-no-targets", "all-installed fixture should be classified as all-installed-no-targets");
assert(allInstalled.localEnvironmentReady === true, "all-installed fixture should prove local readiness");
assert(allInstalled.realInstallMutationProven === false, "all-installed fixture must not prove real install mutation");
assert(allInstalled.doesNotReplaceVmSmoke === true, "all-installed fixture must not replace VM smoke");
assert(allInstalled.nextActions.some((item) => item.includes("clean VM/customer machine")), "all-installed fixture should point to clean VM/customer evidence");

const executeSkipped = runSummary(makeFixture("execute-skipped", {
  execute: true,
  targets: [],
}));
assert(executeSkipped.classification === "execute-skipped-no-targets", "execute skipped fixture should be classified as execute-skipped-no-targets");
assert(executeSkipped.realInstallMutationProven === false, "execute skipped fixture must not prove mutation");

const previewOnly = runSummary(makeFixture("preview-only", {
  execute: false,
  targets: ["git"],
  previewMissing: true,
  allPassed: false,
}));
assert(previewOnly.classification === "preview-only-missing-plan", "preview fixture should be preview-only");
assert(previewOnly.nextActions.some((item) => item.includes("non-mutating")), "preview fixture should warn about non-mutation");

const completed = runSummary(makeFixture("completed", {
  execute: true,
  targets: ["git"],
  allPassed: false,
  installStart: true,
  finalJobStatus: "completed",
  withMutationArtifacts: true,
}));
assert(completed.classification === "executed-completed", "completed fixture should be executed-completed");
assert(completed.realInstallMutationProven === true, "completed fixture with mutation artifacts should prove local mutation evidence");
assert(completed.doesNotReplaceVmSmoke === true, "completed local mutation evidence still must not replace clean VM/customer smoke");

const failed = runSummary(makeFixture("failed", {
  execute: true,
  targets: ["git"],
  allPassed: false,
  installStart: true,
  finalJobStatus: "failed",
  withMutationArtifacts: true,
}));
assert(failed.classification === "executed-failed-diagnosable", "failed fixture should be executed-failed-diagnosable");
assert(failed.nextActions.some((item) => item.includes("Inspect the latest failed job")), "failed fixture should point to logs and handler transactions");

console.log("PASS local real install smoke summary verified");
