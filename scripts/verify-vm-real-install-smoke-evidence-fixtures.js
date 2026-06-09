const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const tempDir = path.join(root, "runtime", "p0-status", "vm-smoke-fixtures");
const templatePath = path.join(tempDir, "template.json");
const validEvidencePath = path.join(tempDir, "valid-vm-real-install-smoke.json");
const missingConfirmationPath = path.join(tempDir, "missing-confirmation-vm-real-install-smoke.json");
const wrongPackageHashPath = path.join(tempDir, "wrong-package-hash-vm-real-install-smoke.json");
const defaultEvidencePath = path.join(root, "runtime", "p0-status", "vm-real-install-smoke.json");
const p0StatusPath = path.join(root, "runtime", "p0-status", "p0-status.json");
const packageZipSha256Path = path.join(root, "runtime", "vm-real-install-smoke-package.zip.sha256");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runNodeScript(script, args = [], env = {}) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    env: {
      ...process.env,
      ...env,
    },
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, `${script} failed`);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function readCurrentPackageZipSha256() {
  assert(fs.existsSync(packageZipSha256Path), "VM smoke package zip sha256 should exist before fixture evidence is built");
  const hash = fs.readFileSync(packageZipSha256Path, "utf8").trim().split(/\s+/)[0]?.toLowerCase() || "";
  assert(/^[0-9a-f]{64}$/.test(hash), "VM smoke package zip sha256 should be a lowercase 64-char hash");
  return hash;
}

function fixtureEvidence(overrides = {}) {
  const evidence = readJson(templatePath);
  evidence.verified = true;
  evidence.verifiedAt = "2026-06-09T00:00:00.000Z";
  evidence.tester = "fixture-test";
  evidence.vm.provider = "fixture";
  evidence.vm.name = "fixture-clean-windows-vm";
  evidence.vm.os = "Windows 11";
  evidence.vm.cleanSnapshot = true;
  evidence.vm.disposable = true;
  evidence.run.runId = "fixture-run-0001";
  evidence.artifacts.diagnosticsExportPath = "C:\\fixture\\diagnostics.zip";
  evidence.artifacts.installRunSnapshotPath = "C:\\fixture\\install-run.json";
  evidence.artifacts.commandLogRoot = "C:\\fixture\\command-logs";
  evidence.operatorConfirmedAllEvidenceChecked = true;
  evidence.package.zipSha256 = readCurrentPackageZipSha256();
  evidence.notes = "Fixture evidence for verifier coverage only; not real VM evidence.";
  return {
    ...evidence,
    ...overrides,
  };
}

function readCurrentReport() {
  return readJson(p0StatusPath);
}

fs.rmSync(tempDir, { recursive: true, force: true });
fs.mkdirSync(tempDir, { recursive: true });

try {
  runNodeScript("pack-vm-real-install-smoke-package.js");
  runNodeScript("write-vm-real-install-smoke-template.js", [templatePath]);

  writeJson(validEvidencePath, fixtureEvidence());
  runNodeScript("write-p0-status-report.js", [], {
    AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH: validEvidencePath,
  });
  const validReport = readCurrentReport();
  assert(validReport.status === "p0-complete", "valid fixture evidence should complete P0 in preview");
  assert(validReport.vmRealInstallSmoke?.valid === true, "valid fixture evidence should be accepted");
  assert(validReport.vmRealInstallSmoke?.runId === "fixture-run-0001", "valid fixture runId should be recorded");
  assert(!validReport.blockers?.includes("vm-real-install-smoke-required"), "valid fixture should clear VM smoke blocker in preview");

  writeJson(missingConfirmationPath, fixtureEvidence({
    operatorConfirmedAllEvidenceChecked: false,
  }));
  runNodeScript("write-p0-status-report.js", [], {
    AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH: missingConfirmationPath,
  });
  const missingConfirmationReport = readCurrentReport();
  assert(missingConfirmationReport.status === "blocked-by-vm-real-install-smoke", "missing confirmation fixture should not complete P0");
  assert(missingConfirmationReport.vmRealInstallSmoke?.valid === false, "missing confirmation fixture should be invalid");
  assert(
    missingConfirmationReport.vmRealInstallSmoke?.missing?.includes("operator-confirmation-required"),
    "missing confirmation fixture should report operator-confirmation-required",
  );

  writeJson(wrongPackageHashPath, fixtureEvidence({
    package: {
      zipSha256: "0".repeat(64),
    },
  }));
  runNodeScript("write-p0-status-report.js", [], {
    AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH: wrongPackageHashPath,
  });
  const wrongPackageHashReport = readCurrentReport();
  assert(wrongPackageHashReport.status === "blocked-by-vm-real-install-smoke", "wrong package hash fixture should not complete P0");
  assert(wrongPackageHashReport.vmRealInstallSmoke?.valid === false, "wrong package hash fixture should be invalid");
  assert(
    wrongPackageHashReport.vmRealInstallSmoke?.missing?.includes("package-zip-sha256-mismatch"),
    "wrong package hash fixture should report package-zip-sha256-mismatch",
  );

  runNodeScript("verify-p0-status-report.js");
  const defaultReport = readCurrentReport();
  assert(defaultReport.vmRealInstallSmoke?.path === defaultEvidencePath, "default report should return to the default evidence path");
  assert(defaultReport.status === "blocked-by-vm-real-install-smoke", "default report should remain blocked without real VM evidence");

  console.log("PASS VM real install smoke evidence fixtures verified");
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
