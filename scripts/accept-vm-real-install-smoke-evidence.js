const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const sourceArg = process.argv[2];
const defaultEvidencePath = path.join(root, "runtime", "p0-status", "vm-real-install-smoke.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runNodeScript(script, env) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script)], {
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

function readJsonFileAllowBom(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

assert(sourceArg, "usage: node scripts/accept-vm-real-install-smoke-evidence.js <path-to-filled-vm-real-install-smoke.json>");

const sourcePath = path.resolve(sourceArg);
assert(fs.existsSync(sourcePath), `source evidence file missing: ${sourcePath}`);
assert(sourcePath !== path.resolve(defaultEvidencePath), "source evidence is already the default evidence path; run verify-vm-real-install-smoke-evidence.js instead");

const sourceEvidence = readJsonFileAllowBom(sourcePath);
assert(sourceEvidence.schemaVersion === "2026.06-p0-vm-real-install-smoke.v1", "source evidence schema mismatch");
assert(sourceEvidence.verified === true, "source evidence must be verified=true after the clean VM run");

runNodeScript("write-p0-status-report.js", {
  AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH: sourcePath,
});

const previewReport = JSON.parse(fs.readFileSync(path.join(root, "runtime", "p0-status", "p0-status.json"), "utf8"));
assert(previewReport.status === "p0-complete", "source evidence did not complete P0 in preview validation");
assert(previewReport.vmRealInstallSmoke?.valid === true, "source evidence did not validate in preview report");

fs.mkdirSync(path.dirname(defaultEvidencePath), { recursive: true });
fs.copyFileSync(sourcePath, defaultEvidencePath);

runNodeScript("verify-vm-real-install-smoke-evidence.js");

console.log(`PASS VM real install smoke evidence accepted: ${path.relative(root, defaultEvidencePath)}`);
