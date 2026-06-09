const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const reportJsonPath = path.join(root, "runtime", "real-install-gap", "real-install-gap.json");
const reportMarkdownPath = path.join(root, "runtime", "real-install-gap", "real-install-gap.md");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const result = spawnSync(process.execPath, [path.join(root, "scripts", "write-real-install-gap-report.js")], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
});

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
assert(result.status === 0, "write-real-install-gap-report.js should complete successfully");

const report = JSON.parse(fs.readFileSync(reportJsonPath, "utf8"));
const markdown = fs.readFileSync(reportMarkdownPath, "utf8");
const actionItems = report.actionItems || [];
const workstreams = report.workstreams || [];
const missingChecks = report.rows.flatMap((row) => row.missingChecks || []);

assert(report.realInstallEnabled === true, "gap report should reflect enabled gated real install");
assert(report.readyForRealInstall === true, "gap report should show manifest metadata is ready for gated real install");
assert(report.summary.itemCount === 9, "gap report should cover all 9 environment/catalog items");
assert(report.rows.filter((row) => row.required !== false).length === 7, "gap report should keep 7 required P0 environment items");
assert(report.summary.blockingCount === 0, "gap report should have no manifest-data blockers after WebView2 metadata is pinned");
assert(report.summary.missingCheckCount === missingChecks.length, "gap report missingCheckCount should match row missing checks");
assert(report.summary.missingCheckCount === 0, "gap report should have no remaining manifest-data missing checks");
assert(actionItems.length === missingChecks.length, "gap report actionItems should map one-to-one with missing checks");
assert(actionItems.length === 0, "gap report should have no action items once manifest data is complete");
assert(workstreams.length === 0, "gap report should have no workstreams once manifest data is complete");

for (const item of actionItems) {
  assert(item.itemId, "each action item should include itemId");
  assert(item.key, "each action item should include key");
  assert(item.category, "each action item should include category");
  assert(item.manifestPath, "each action item should include manifestPath");
  assert(item.expected, "each action item should include expected value guidance");
  assert(item.detail, "each action item should include readiness detail");
}

const workstreamById = new Map(workstreams.map((stream) => [stream.id, stream]));
assert(!workstreamById.has("npm-package"), "gap report should not include npm-package workstream after Claude/Codex package versions and integrity are pinned");

const paths = new Set(actionItems.map((item) => item.manifestPath));
for (const resolvedPath of [
  "items[webview2].targetVersion",
  "items[webview2].install.domestic.directUrl",
  "items[webview2].install.domestic.fileName",
  "items[webview2].install.domestic.checksum.value",
  "items[webview2].install.domestic.installer.args",
  "items[webview2].install.domestic.provenance.referenceUrl",
  "items[webview2].install.domestic.provenance.verifiedAt",
  "items[webview2].install.domestic.provenance.verificationMethod",
  "items[webview2].install.global.directUrl",
  "items[webview2].install.global.fileName",
  "items[webview2].install.global.checksum.value",
  "items[webview2].install.global.installer.args",
  "items[webview2].install.global.provenance.referenceUrl",
  "items[webview2].install.global.provenance.verifiedAt",
  "items[webview2].install.global.provenance.verificationMethod",
  "items[node].targetVersion",
  "items[node].install.domestic.directUrl",
  "items[node].install.domestic.checksum.value",
  "items[node].install.domestic.installer.args",
  "items[node].install.global.directUrl",
  "items[node].install.global.checksum.value",
  "items[node].install.global.installer.args",
  "items[claude].targetVersion",
  "items[claude].install.global.packageVersion",
  "items[claude].install.global.integrity",
  "items[codex].targetVersion",
  "items[codex].install.domestic.packageVersion",
  "items[codex].install.domestic.integrity",
  "items[npm].install.domestic.provenance.referenceUrl",
  "items[npm].install.domestic.provenance.verifiedAt",
  "items[npm].install.domestic.provenance.verificationMethod",
  "items[npm].install.global.provenance.referenceUrl",
  "items[npm].install.global.provenance.verifiedAt",
  "items[npm].install.global.provenance.verificationMethod",
  "items[git].targetVersion",
  "items[git].install.domestic.directUrl",
  "items[git].install.domestic.fileName",
  "items[git].install.domestic.checksum.value",
  "items[git].install.domestic.installer.args",
  "items[git].install.domestic.provenance.referenceUrl",
  "items[git].install.domestic.provenance.verifiedAt",
  "items[git].install.domestic.provenance.verificationMethod",
  "items[git].install.global.directUrl",
  "items[git].install.global.fileName",
  "items[git].install.global.checksum.value",
  "items[git].install.global.installer.args",
  "items[git].install.global.provenance.referenceUrl",
  "items[git].install.global.provenance.verifiedAt",
  "items[git].install.global.provenance.verificationMethod",
  "items[python].targetVersion",
  "items[python].install.domestic.directUrl",
  "items[python].install.domestic.fileName",
  "items[python].install.domestic.checksum.value",
  "items[python].install.domestic.provenance.referenceUrl",
  "items[python].install.domestic.provenance.verifiedAt",
  "items[python].install.domestic.provenance.verificationMethod",
  "items[python].install.global.directUrl",
  "items[python].install.global.fileName",
  "items[python].install.global.checksum.value",
  "items[python].install.global.provenance.referenceUrl",
  "items[python].install.global.provenance.verifiedAt",
  "items[python].install.global.provenance.verificationMethod",
]) {
  assert(!paths.has(resolvedPath), `gap report should not include resolved npm metadata path: ${resolvedPath}`);
}

assert(markdown.includes("## Action Items"), "gap report markdown should include action items");
assert(markdown.includes("## Workstreams"), "gap report markdown should include workstreams");
assert(markdown.includes("Manifest path"), "gap report markdown should expose manifest paths");
assert(markdown.includes("Missing checks: 0"), "gap report markdown should show zero missing checks");
assert(markdown.includes("| webview2 | ready | none |"), "gap report markdown should show WebView2 as ready");
assert(markdown.includes("clean Windows VM"), "gap report markdown should point next work at clean-VM real install smoke once manifest data is complete");
assert(!markdown.includes("Fill http(s) direct URLs"), "gap report markdown should stop asking for URL/hash metadata after gaps are closed");

console.log("PASS real install gap report action items verified");
