const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const reportJsonPath = path.join(runtimeDir, "vm-real-install-smoke-handoff.json");
const reportMdPath = path.join(runtimeDir, "vm-real-install-smoke-handoff.md");
const packageManifestPath = path.join(runtimeDir, "vm-real-install-smoke-package", "PACKAGE-MANIFEST.json");
const zipPath = path.join(runtimeDir, "vm-real-install-smoke-package.zip");
const zipSha256Path = `${zipPath}.sha256`;
const helperPath = path.join(runtimeDir, "VERIFY-AND-EXTRACT-VM-SMOKE.ps1");
const evidenceWriterPath = path.join(runtimeDir, "vm-real-install-smoke-package", "WRITE-VM-SMOKE-EVIDENCE.ps1");
const p0StatusPath = path.join(runtimeDir, "p0-status", "p0-status.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runNodeScript(script) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script)], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, `${script} failed`);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function statFor(file) {
  const stat = fs.statSync(file);
  return {
    path: path.relative(root, file).replace(/\\/g, "/"),
    bytes: stat.size,
    lastWriteTime: stat.mtime.toISOString(),
  };
}

runNodeScript("pack-vm-real-install-smoke-package.js");
runNodeScript("verify-vm-real-install-smoke-package-zip.js");
runNodeScript("verify-p0-status-report.js");

assert(fs.existsSync(packageManifestPath), "package manifest missing after pack");
assert(fs.existsSync(zipPath), "zip missing after pack");
assert(fs.existsSync(zipSha256Path), "zip sha256 missing after pack");
assert(fs.existsSync(helperPath), "VM helper missing after pack");
assert(fs.existsSync(evidenceWriterPath), "VM evidence writer missing after pack");
assert(fs.existsSync(p0StatusPath), "P0 status missing after verification");

const packageManifest = readJson(packageManifestPath);
const p0Status = readJson(p0StatusPath);
const zipSha256Line = fs.readFileSync(zipSha256Path, "utf8").trim();

const report = {
  generatedAt: new Date().toISOString(),
  root,
  p0Status: {
    status: p0Status.status,
    complete: `${p0Status.summary?.completeCount}/${p0Status.summary?.requirementCount}`,
    blockers: p0Status.blockers || [],
  },
  copyToVm: [
    statFor(zipPath),
    statFor(zipSha256Path),
    statFor(helperPath),
  ],
  zipSha256: zipSha256Line,
  releaseFiles: packageManifest.files || [],
  vmSteps: [
    "Restore a clean Windows 10/11 VM snapshot or use another disposable Windows machine with network access.",
    "Copy runtime\\vm-real-install-smoke-package.zip, runtime\\vm-real-install-smoke-package.zip.sha256, and runtime\\VERIFY-AND-EXTRACT-VM-SMOKE.ps1 into the same folder in the VM, for example C:\\VM-SMOKE.",
    "Open PowerShell in that VM folder and run: .\\VERIFY-AND-EXTRACT-VM-SMOKE.ps1. If PowerShell blocks local scripts, run only this copied helper with: powershell -ExecutionPolicy Bypass -File .\\VERIFY-AND-EXTRACT-VM-SMOKE.ps1.",
    "Confirm the helper prints PASS after verifying the zip hash and every extracted file listed in SHA256SUMS.txt. The helper extracts only; it must not launch AI-Toolbox.exe.",
    "Open vm-real-install-smoke-package\\EVIDENCE-CHECKLIST.md and keep it beside the app while testing.",
    "Launch vm-real-install-smoke-package\\release\\AI-Toolbox.exe manually, normally, not with --smoke-bootstrap.",
    "From the first environment detection screen, confirm login/main features are blocked, click the environment page one-click install/repair button, and run the real desktop one-click install smoke.",
    "Record progress, logs, domestic-first source behavior, fallback behavior if used, checksum/integrity checks, each P0 item result, completion re-check, diagnostics export path, install run snapshot path, and command log root.",
    "After every item in EVIDENCE-CHECKLIST.md is checked, run vm-real-install-smoke-package\\WRITE-VM-SMOKE-EVIDENCE.ps1 with RunId, Tester, VmName, DiagnosticsExportPath, InstallRunSnapshotPath, CommandLogRoot, and -ConfirmAllEvidenceChecked to generate vm-real-install-smoke-package\\evidence\\vm-real-install-smoke.json.",
    "Bring the filled JSON back to the developer project and run: node scripts\\accept-vm-real-install-smoke-evidence.js C:\\path\\to\\vm-real-install-smoke.json.",
  ],
  safety: [
    "Do not run the real smoke on the developer host.",
    "The VM helper verifies and extracts only; it does not launch AI-Toolbox.exe.",
    "P0 remains blocked until valid VM evidence is accepted.",
  ],
};

const markdown = [
  "# VM Real Install Smoke Handoff",
  "",
  `Generated: ${report.generatedAt}`,
  `Project: ${root}`,
  `P0 status: ${report.p0Status.status}`,
  `P0 complete: ${report.p0Status.complete}`,
  `P0 blockers: ${report.p0Status.blockers.join(", ") || "none"}`,
  "",
  "## Copy These Files Into The Clean VM",
  "",
  ...report.copyToVm.map((file) => `- \`${file.path}\` (${file.bytes} bytes)`),
  "",
  "## Zip SHA-256",
  "",
  "```text",
  report.zipSha256,
  "```",
  "",
  "## Release Files Inside The Package",
  "",
  ...report.releaseFiles.map((file) => `- \`${file.file}\` (${file.bytes} bytes, sha256 ${file.sha256})`),
  "",
  "## VM Steps",
  "",
  ...report.vmSteps.map((step, index) => `${index + 1}. ${step}`),
  "",
  "## Safety",
  "",
  ...report.safety.map((item) => `- ${item}`),
  "",
].join("\n");

fs.writeFileSync(reportJsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
fs.writeFileSync(reportMdPath, markdown, "utf8");

console.log(`PASS VM real install smoke handoff report written: ${path.relative(root, reportJsonPath)}, ${path.relative(root, reportMdPath)}`);

runNodeScript("verify-vm-real-install-smoke-handoff-report.js");
