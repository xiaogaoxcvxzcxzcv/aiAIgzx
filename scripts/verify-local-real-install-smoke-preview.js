const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const scriptPath = path.join(root, "scripts", "run-local-real-install-smoke.js");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function cleanEnv() {
  const env = {};
  const seen = new Set();
  for (const [key, value] of Object.entries(process.env)) {
    const normalized = key.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    env[key] = value;
  }
  return env;
}

assert(fs.existsSync(scriptPath), "run-local-real-install-smoke.js missing");
const script = fs.readFileSync(scriptPath, "utf8");
assert(script.includes("--preview-missing-targets="), "local smoke should support preflight-only missing-target previews");
assert(script.includes("cannot be combined with --execute"), "local smoke should reject preview missing targets with --execute");
assert(script.includes("local-smoke-preview-results.json"), "local smoke should write preview result evidence");
assert(script.includes("previewResultsControlled === true"), "local smoke should assert controlled preview results");
assert(script.includes("uniqueRunStamp"), "local smoke should use a unique runtime directory stamp");
assert(script.includes("process.pid"), "local smoke runtime directory should include process id to avoid parallel evidence collisions");

const executePreviewResult = spawnSync(process.execPath, [
  scriptPath,
  "--execute",
  "--preview-missing-targets=git",
], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
  env: cleanEnv(),
});
assert(executePreviewResult.status !== 0, "preview missing targets must fail when combined with --execute");
assert(
  `${executePreviewResult.stdout || ""}${executePreviewResult.stderr || ""}`.includes("cannot be combined with --execute"),
  "execute+preview failure should explain that the mode is preflight-only",
);

const result = spawnSync(process.execPath, [
  scriptPath,
  "--targets=git",
  "--preview-missing-targets=git",
], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
  env: cleanEnv(),
});

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
assert(result.status === 0, "preview missing-target local smoke should pass");
assert(result.stdout.includes("INFO preview missing targets: git"), "preview run should print preview missing targets");
assert(result.stdout.includes("PASS local real install smoke preflight only"), "preview run should remain non-mutating preflight");

const runtimeMatch = result.stdout.match(/INFO runtime: (.+)/);
assert(runtimeMatch, "preview run should print runtime directory");
const runtimeDir = runtimeMatch[1].trim();

const targets = readJson(path.join(runtimeDir, "local-smoke-targets.json"));
assert(targets.execute === false, "preview run must not execute");
assert(targets.previewMissing === true, "preview targets metadata should mark previewMissing true");
assert(targets.previewMissingTargetIds.includes("git"), "preview targets should include git");

const preview = readJson(path.join(runtimeDir, "local-smoke-preview-results.json"));
assert(preview.mode === "preview-missing-targets", "preview results mode mismatch");
assert(preview.warning.includes("no system mutation"), "preview results should warn about non-mutation");
assert(preview.results.some((item) => item.id === "git" && item.state === "install"), "preview results should mark git for install");

const plan = readJson(path.join(runtimeDir, "local-smoke-plan.json"));
assert(plan.previewResultsControlled === true, "plan should report controlled preview results");
assert(plan.admission?.queues?.installIds?.includes("git"), "plan install queue should include git");
assert(plan.admission?.queues?.installCount > 0, "plan install queue should be non-empty");
assert(plan.admission?.willMutateSystem === false, "preflight admission should not mutate system");

const summary = readJson(path.join(runtimeDir, "local-smoke-plan-summary.json"));
assert(summary.previewResultsControlled === true, "plan summary should record controlled preview results");
assert(summary.installIds.includes("git"), "plan summary should include git install id");
assert(summary.willMutateSystem === false, "plan summary should record no mutation");

const diagnostics = readJson(path.join(runtimeDir, "local-smoke-diagnostics-response.json"));
assert(diagnostics.ok === true, "preview run should export diagnostics");
assert(diagnostics.diagnosticsBundleDir, "preview diagnostics should include bundle dir");
for (const artifactName of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
  assert(
    fs.statSync(path.join(diagnostics.diagnosticsBundleDir, artifactName)).isDirectory(),
    `preview diagnostics should include ${artifactName}`,
  );
}

console.log("PASS local real install smoke preview verified");
