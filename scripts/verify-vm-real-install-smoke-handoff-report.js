const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const reportJsonPath = path.join(runtimeDir, "vm-real-install-smoke-handoff.json");
const reportMdPath = path.join(runtimeDir, "vm-real-install-smoke-handoff.md");
const p0StatusPath = path.join(runtimeDir, "p0-status", "p0-status.json");
const zipPath = path.join(runtimeDir, "vm-real-install-smoke-package.zip");
const zipSha256Path = `${zipPath}.sha256`;
const helperPath = path.join(runtimeDir, "VERIFY-AND-EXTRACT-VM-SMOKE.ps1");
const packageManifestPath = path.join(runtimeDir, "vm-real-install-smoke-package", "PACKAGE-MANIFEST.json");
const evidenceWriterPath = path.join(runtimeDir, "vm-real-install-smoke-package", "WRITE-VM-SMOKE-EVIDENCE.ps1");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function rel(file) {
  return path.relative(root, file).replace(/\\/g, "/");
}

function statBytes(file) {
  return fs.statSync(file).size;
}

assert(fs.existsSync(reportJsonPath), "handoff JSON report missing");
assert(fs.existsSync(reportMdPath), "handoff Markdown report missing");
assert(fs.existsSync(p0StatusPath), "P0 status report missing");
assert(fs.existsSync(zipPath), "VM smoke zip missing");
assert(fs.existsSync(zipSha256Path), "VM smoke zip sha256 missing");
assert(fs.existsSync(helperPath), "VM smoke helper missing");
assert(fs.existsSync(packageManifestPath), "package manifest missing");
assert(fs.existsSync(evidenceWriterPath), "VM evidence writer missing");

const report = readJson(reportJsonPath);
const p0Status = readJson(p0StatusPath);
const packageManifest = readJson(packageManifestPath);
const markdown = fs.readFileSync(reportMdPath, "utf8");
const zipSha256 = fs.readFileSync(zipSha256Path, "utf8").trim();

assert(report.root === root, "handoff report root mismatch");
assert(report.p0Status?.status === p0Status.status, "handoff P0 status mismatch");
assert(report.p0Status?.complete === `${p0Status.summary?.completeCount}/${p0Status.summary?.requirementCount}`, "handoff P0 completion mismatch");
assert(JSON.stringify(report.p0Status?.blockers || []) === JSON.stringify(p0Status.blockers || []), "handoff P0 blockers mismatch");
assert(report.zipSha256 === zipSha256, "handoff zip sha256 is stale");
assert(report.copyToVm?.some((item) => item.path === rel(zipPath) && item.bytes === statBytes(zipPath)), "handoff missing current zip file entry");
assert(report.copyToVm?.some((item) => item.path === rel(zipSha256Path) && item.bytes === statBytes(zipSha256Path)), "handoff missing current zip sha256 entry");
assert(report.copyToVm?.some((item) => item.path === rel(helperPath) && item.bytes === statBytes(helperPath)), "handoff missing current helper entry");
assert(JSON.stringify(report.releaseFiles || []) === JSON.stringify(packageManifest.files || []), "handoff release file list mismatch");
assert(markdown.includes(report.zipSha256), "handoff Markdown should include current zip sha256");
assert(markdown.includes("runtime/vm-real-install-smoke-package.zip"), "handoff Markdown should name the zip");
assert(markdown.includes("VERIFY-AND-EXTRACT-VM-SMOKE.ps1"), "handoff Markdown should name the VM helper");
assert(markdown.includes("P0 remains blocked until valid VM evidence is accepted."), "handoff Markdown should preserve P0 blocker warning");
assert((report.vmSteps || []).some((step) => step.includes("EVIDENCE-CHECKLIST.md")), "handoff should tell operator to use the evidence checklist");
assert((report.vmSteps || []).some((step) => step.includes("same folder in the VM")), "handoff should tell operator where to copy files");
assert((report.vmSteps || []).some((step) => step.includes("ExecutionPolicy Bypass")), "handoff should include a local script fallback command");
assert((report.vmSteps || []).some((step) => step.includes("SHA256SUMS.txt")), "handoff should say the VM helper verifies extracted package file hashes");
assert((report.vmSteps || []).some((step) => step.includes("not with --smoke-bootstrap")), "handoff should state normal app launch mode");
assert((report.vmSteps || []).some((step) => step.includes("WRITE-VM-SMOKE-EVIDENCE.ps1")), "handoff should tell operator to use the VM evidence writer");
assert((report.vmSteps || []).some((step) => step.includes("ConfirmAllEvidenceChecked")), "handoff should require explicit operator checklist confirmation");
assert((report.vmSteps || []).some((step) => step.includes("vm-real-install-smoke.json")), "handoff should state final evidence file name");
assert((report.vmSteps || []).some((step) => step.includes("accept-vm-real-install-smoke-evidence.js")), "handoff should include the accept command");
assert((report.safety || []).some((item) => item.includes("does not launch AI-Toolbox.exe")), "handoff should state helper does not launch app");

console.log(`PASS VM real install smoke handoff report verified: ${path.relative(root, reportJsonPath)}, ${path.relative(root, reportMdPath)}`);
