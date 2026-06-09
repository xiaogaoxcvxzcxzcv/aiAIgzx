const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const sourceTransferDir = path.join(runtimeDir, "vm-real-install-smoke-transfer");
const destinationArg = process.argv[2] || "";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runNodeScript(script, args = []) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, `${script} failed`);
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function removeAndCopyDirectory(source, target) {
  assert(fs.existsSync(source), `source transfer folder missing: ${source}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(source, target, { recursive: true });
}

function evidenceCandidatesFromTransferDir(dir) {
  return [
    path.join(dir, "vm-real-install-smoke.json"),
    path.join(dir, "vm-real-install-smoke-package", "evidence", "vm-real-install-smoke.json"),
  ];
}

function assertNoReturnedEvidenceWouldBeOverwritten(dir) {
  if (!fs.existsSync(dir)) return;
  const existingEvidence = evidenceCandidatesFromTransferDir(dir).filter((file) => fs.existsSync(file));
  assert(existingEvidence.length === 0, [
    `destination transfer folder already contains returned VM evidence: ${dir}`,
    "Collect the evidence first with COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd, or choose a new empty destination folder.",
    ...existingEvidence.map((file) => `existing evidence: ${file}`),
  ].join("\n"));
}

function cleanInputPath(value) {
  return String(value || "").trim().replace(/^["']|["']$/g, "");
}

const destinationRoot = cleanInputPath(destinationArg);

assert(destinationRoot, [
  "usage: node scripts\\copy-vm-real-install-smoke-transfer.js <destination-folder>",
  "Example destination folders:",
  "  D:\\VM-SMOKE",
  "  E:\\AI-Code-Hub-VM-Smoke",
  "  \\\\vm-host-share\\AI-Code-Hub-VM-Smoke",
].join("\n"));

const destinationRootResolved = path.resolve(destinationRoot);
assert(!isInside(root, destinationRootResolved), "destination must be outside the project folder; copy to a VM shared folder, removable drive, or other handoff folder");

const destinationTransferDir = path.join(destinationRootResolved, "vm-real-install-smoke-transfer");

assertNoReturnedEvidenceWouldBeOverwritten(destinationTransferDir);
runNodeScript("verify-vm-real-install-smoke-ready.js");
assertNoReturnedEvidenceWouldBeOverwritten(destinationTransferDir);
removeAndCopyDirectory(sourceTransferDir, destinationTransferDir);
runNodeScript("verify-vm-real-install-smoke-transfer.js", [destinationTransferDir]);

const nextActionPath = path.join(destinationTransferDir, "NEXT-ACTION.txt");
const zipSha256Path = path.join(destinationTransferDir, "vm-real-install-smoke-package.zip.sha256");
const zipSha256 = fs.readFileSync(zipSha256Path, "utf8").trim();

console.log("");
console.log(`PASS VM smoke transfer copied and verified: ${destinationTransferDir}`);
console.log(`INFO copied package SHA-256: ${zipSha256}`);
console.log("Next:");
console.log(`1. Copy or mount this folder in the clean VM: ${destinationTransferDir}`);
console.log(`2. Open NEXT-ACTION.txt in that folder: ${nextActionPath}`);
console.log("3. Inside the VM, double-click START-HERE-VM-SMOKE.cmd.");
