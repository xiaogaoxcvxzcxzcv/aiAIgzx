const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const reportJsonPath = path.join(root, "runtime", "p0-status", "p0-status.json");
const reportMarkdownPath = path.join(root, "runtime", "p0-status", "p0-status.md");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const result = spawnSync(process.execPath, [path.join(root, "scripts", "write-p0-status-report.js")], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
});

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
assert(result.status === 0, "write-p0-status-report.js should complete successfully");

const report = JSON.parse(fs.readFileSync(reportJsonPath, "utf8"));
const markdown = fs.readFileSync(reportMarkdownPath, "utf8");
const byId = new Map((report.requirements || []).map((item) => [item.id, item]));

assert(report.status === "blocked-by-vm-real-install-smoke", "P0 status should now be blocked only by VM real install smoke");
assert(path.resolve(report.root) === root, "P0 status should use the current canonical project directory");
assert(report.summary.requirementCount === 10, "P0 status should cover the expected P0 requirement set including VM smoke");
assert(report.summary.completeCount === 9, "P0 status should show all code-level P0 requirements complete");
assert(report.summary.blockedCount === 1, "P0 status should show exactly one blocked requirement");
assert(report.summary.incompleteCount === 0, "P0 status should show no incomplete non-switch requirements");
assert(report.summary.manifestMissingCheckCount === 0, "P0 status should show no manifest missing checks");
assert(report.summary.manifestBlockingCount === 0, "P0 status should show no manifest blocking items");
assert(report.summary.dependencyOk === true, "P0 status should show dependency graph is valid");

for (const id of [
  "desktop-env-first",
  "manifest-catalog",
  "manifest-real-install-data",
  "one-click-dry-run",
  "progress-logs-recovery",
  "login-gate",
  "release-artifacts",
  "final-flip-checklist",
]) {
  assert(byId.get(id)?.status === "complete", `${id} should be complete`);
}

assert(byId.get("real-install-enabled")?.status === "complete", "real install enablement should be complete after final switches are enabled");
assert(byId.get("real-install-vm-smoke")?.status === "blocked", "VM real install smoke should remain the final blocker");
assert(report.vmRealInstallSmoke?.exists === false || report.vmRealInstallSmoke?.valid === false, "default P0 report should not accept missing or invalid VM smoke evidence");
assert(report.vmRealInstallSmoke?.missing?.includes("vm-smoke-evidence-file-missing") || report.vmRealInstallSmoke?.valid === false, "default P0 report should explain missing VM smoke evidence");
assert(report.switches.manifestRealInstallEnabled === true, "manifest realInstallEnabled switch should be on");
assert(report.switches.executorImplemented === true, "executor implementation switch should be on");
assert(report.switches.desktopBootstrapRealInstallEnabled === true, "desktop bootstrap realInstallEnabled switch should be on");
assert(report.switches.defaultMode === "dry-run", "default install mode should remain dry-run");

assert(report.blockers.length === 1 && report.blockers[0] === "vm-real-install-smoke-required", "P0 status should only require VM real install smoke");
assert(report.flipChecklist.status === "ready-to-enable-real-execution", "flip checklist should be ready after final switches are enabled");
assert(report.release.executableExists === true, "release executable should exist for P0 status");
assert(report.release.manifest.synced === true, "release manifest should be synchronized");
assert(report.release.sidecar.synced === true, "release sidecar should be synchronized");
assert(report.release.sourceDistUiSynced.html === true, "source/dist HTML should be synchronized");
assert(report.release.sourceDistUiSynced.appJs === true, "source/dist app JS should be synchronized");
assert(report.release.sourceDistUiSynced.css === true, "source/dist CSS should be synchronized");

assert(markdown.includes("# P0 Status Report"), "markdown report should include title");
assert(markdown.includes("Status: blocked-by-vm-real-install-smoke"), "markdown report should include current status");
assert(markdown.includes("| Real guarded install is intentionally enabled | complete |"), "markdown report should show real install switches complete");
assert(markdown.includes("| Real install VM smoke proves the end-to-end desktop flow | blocked |"), "markdown report should show VM smoke as final blocker");
assert(markdown.includes("Do not run real install smoke on the developer host."), "markdown report should preserve VM safety gate");

console.log("PASS P0 status report verified");


