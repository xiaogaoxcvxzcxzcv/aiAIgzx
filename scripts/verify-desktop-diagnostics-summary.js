const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const scriptPath = path.join(root, "scripts", "summarize-desktop-diagnostics.js");
const oldDiagnosticsDir = path.join(root, "qqqqqqqqqq", "desktop-diagnostics-20260609-142225");
const completeDiagnosticsDir = path.join(
  root,
  "runtime",
  "local-real-install-smoke-20260609-163609008-pid25552",
  "diagnostics",
  "desktop-diagnostics-2026-06-09T08-36-11-281Z",
);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runSummary(dir) {
  const result = spawnSync(process.execPath, [scriptPath, dir], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, `summarize diagnostics failed for ${dir}`);
  const jsonPath = path.join(dir, "AI-CODE-HUB-DIAGNOSTICS-SUMMARY.json");
  const mdPath = path.join(dir, "AI-CODE-HUB-DIAGNOSTICS-SUMMARY.md");
  assert(fs.existsSync(jsonPath), "summary json should be written");
  assert(fs.existsSync(mdPath), "summary markdown should be written");
  return JSON.parse(fs.readFileSync(jsonPath, "utf8"));
}

assert(fs.existsSync(scriptPath), "summarize-desktop-diagnostics.js missing");
const script = fs.readFileSync(scriptPath, "utf8");
for (const required of [
  "SUMMARY.txt",
  "runtime-artifacts.json",
  "install-runs",
  "command-logs",
  "handler-transactions",
  "stale-customer-package",
  "diagnostics-bundle-incomplete",
  "customer-real-use-handoff-latest",
]) {
  assert(script.includes(required), `summary script should inspect ${required}`);
}

assert(fs.existsSync(oldDiagnosticsDir), "old customer diagnostics fixture missing");
assert(fs.existsSync(completeDiagnosticsDir), "complete local diagnostics fixture missing; run verify-local-real-install-smoke-preview.js first");

const oldSummary = runSummary(oldDiagnosticsDir);
assert(oldSummary.stalePackage === true, "old customer diagnostics should be marked stale");
assert(oldSummary.detectedPackage.includes("20260609-140647"), "old diagnostics should identify package 140647");
assert(oldSummary.completeBundle === false, "old customer diagnostics should be marked incomplete");
assert(oldSummary.findings.includes("diagnostics-bundle-incomplete"), "old diagnostics should report incomplete bundle");
assert(oldSummary.findings.includes("stale-customer-package"), "old diagnostics should report stale package");
assert(oldSummary.nextActions.some((item) => item.includes("customer-real-use-handoff-latest")), "old diagnostics should point to latest handoff");

const completeSummary = runSummary(completeDiagnosticsDir);
assert(completeSummary.stalePackage === false, "complete local diagnostics should not be stale");
assert(completeSummary.completeBundle === true, "complete local diagnostics should be structurally complete");
for (const artifactName of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
  const artifact = completeSummary.artifactDirs.find((item) => item.name === artifactName);
  assert(artifact?.exists === true, `complete diagnostics should include ${artifactName}`);
}
assert(!completeSummary.findings.includes("diagnostics-bundle-incomplete"), "complete diagnostics should not report incomplete bundle");

console.log("PASS desktop diagnostics summary verified");
