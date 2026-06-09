const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const tempDir = path.join(root, "runtime", "p0-status", "vm-smoke-collection-fixtures");
const templatePath = path.join(tempDir, "template.json");
const validEvidencePath = path.join(tempDir, "returned-vm-real-install-smoke.json");
const returnedTransferDir = path.join(tempDir, "returned-transfer");
const returnedTransferRootEvidencePath = path.join(returnedTransferDir, "vm-real-install-smoke.json");
const returnedTransferPackageEvidencePath = path.join(returnedTransferDir, "vm-real-install-smoke-package", "evidence", "vm-real-install-smoke.json");
const missingEvidencePath = path.join(tempDir, "missing-vm-real-install-smoke.json");
const missingTransferDir = path.join(tempDir, "missing-transfer");
const defaultEvidencePath = path.join(root, "runtime", "p0-status", "vm-real-install-smoke.json");
const p0StatusPath = path.join(root, "runtime", "p0-status", "p0-status.json");
const packageZipSha256Path = path.join(root, "runtime", "vm-real-install-smoke-package.zip.sha256");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runNodeScript(script, args = [], options = {}) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    env: {
      ...process.env,
      ...(options.env || {}),
    },
  });
  if (options.expectFailure) {
    assert(result.status !== 0, `${script} should have failed`);
    if (options.expectedError) {
      assert(
        `${result.stdout || ""}${result.stderr || ""}`.includes(options.expectedError),
        `${script} should have failed with: ${options.expectedError}`,
      );
    }
  } else {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    assert(result.status === 0, `${script} failed`);
  }
  return result;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function readCurrentPackageZipSha256() {
  assert(fs.existsSync(packageZipSha256Path), "VM smoke package zip sha256 should exist before collection fixture evidence is built");
  const hash = fs.readFileSync(packageZipSha256Path, "utf8").trim().split(/\s+/)[0]?.toLowerCase() || "";
  assert(/^[0-9a-f]{64}$/.test(hash), "VM smoke package zip sha256 should be a lowercase 64-char hash");
  return hash;
}

function fixtureEvidence() {
  const evidence = readJson(templatePath);
  evidence.verified = true;
  evidence.verifiedAt = "2026-06-09T00:00:00.000Z";
  evidence.tester = "collection-fixture-test";
  evidence.vm.provider = "fixture";
  evidence.vm.name = "fixture-clean-windows-vm";
  evidence.vm.os = "Windows 11";
  evidence.vm.cleanSnapshot = true;
  evidence.vm.disposable = true;
  evidence.package.zipSha256 = readCurrentPackageZipSha256();
  evidence.run.runId = "collection-fixture-run-0001";
  evidence.artifacts.diagnosticsExportPath = "C:\\fixture\\diagnostics.zip";
  evidence.artifacts.installRunSnapshotPath = "C:\\fixture\\install-run.json";
  evidence.artifacts.commandLogRoot = "C:\\fixture\\command-logs";
  evidence.operatorConfirmedAllEvidenceChecked = true;
  evidence.notes = "Collection fixture evidence for verifier coverage only; not real VM evidence.";
  return evidence;
}

function readCurrentReport() {
  return readJson(p0StatusPath);
}

function removeDefaultEvidenceIfFixture() {
  if (!fs.existsSync(defaultEvidencePath)) return;
  const evidence = readJson(defaultEvidencePath);
  if (String(evidence.notes || "").includes("Collection fixture evidence")) {
    fs.rmSync(defaultEvidencePath, { force: true });
  }
}

fs.rmSync(tempDir, { recursive: true, force: true });
fs.mkdirSync(tempDir, { recursive: true });

try {
  runNodeScript("pack-vm-real-install-smoke-package.js");
  runNodeScript("write-vm-real-install-smoke-template.js", [templatePath]);

  writeJson(validEvidencePath, fixtureEvidence());
  runNodeScript("collect-vm-real-install-smoke-evidence.js", [validEvidencePath]);
  const acceptedReport = readCurrentReport();
  assert(acceptedReport.status === "p0-complete", "collector should accept valid returned evidence and complete P0 in fixture preview");
  assert(acceptedReport.vmRealInstallSmoke?.valid === true, "collector should leave valid evidence in the P0 report");
  assert(acceptedReport.vmRealInstallSmoke?.runId === "collection-fixture-run-0001", "collector should preserve returned runId");
  assert(fs.existsSync(defaultEvidencePath), "collector should copy accepted evidence to the default evidence path");

  removeDefaultEvidenceIfFixture();

  writeJson(returnedTransferRootEvidencePath, fixtureEvidence());
  runNodeScript("collect-vm-real-install-smoke-evidence.js", [returnedTransferDir]);
  const acceptedTransferReport = readCurrentReport();
  assert(acceptedTransferReport.status === "p0-complete", "collector should accept a returned transfer folder with root evidence");
  assert(acceptedTransferReport.vmRealInstallSmoke?.runId === "collection-fixture-run-0001", "collector should preserve returned transfer runId");

  removeDefaultEvidenceIfFixture();
  fs.rmSync(returnedTransferRootEvidencePath, { force: true });
  writeJson(returnedTransferPackageEvidencePath, fixtureEvidence());
  runNodeScript("collect-vm-real-install-smoke-evidence.js", [returnedTransferDir]);
  const acceptedPackageTransferReport = readCurrentReport();
  assert(acceptedPackageTransferReport.status === "p0-complete", "collector should accept a returned transfer folder with package evidence");

  removeDefaultEvidenceIfFixture();

  fs.mkdirSync(missingTransferDir, { recursive: true });
  runNodeScript("collect-vm-real-install-smoke-evidence.js", [missingTransferDir], {
    expectFailure: true,
    expectedError: "You can also pass the returned transfer folder",
  });

  runNodeScript("collect-vm-real-install-smoke-evidence.js", [missingEvidencePath], {
    expectFailure: true,
    expectedError: "VM smoke evidence not found",
  });

  runNodeScript("verify-p0-status-report.js");
  const defaultReport = readCurrentReport();
  assert(defaultReport.status === "blocked-by-vm-real-install-smoke", "collection fixture should restore the default VM smoke blocker");
  assert(defaultReport.vmRealInstallSmoke?.path === defaultEvidencePath, "default report should return to the default evidence path");

  console.log("PASS VM real install smoke evidence collection fixtures verified");
} finally {
  removeDefaultEvidenceIfFixture();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
