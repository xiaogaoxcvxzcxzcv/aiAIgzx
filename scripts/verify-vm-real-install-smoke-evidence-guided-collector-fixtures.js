const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const {
  candidateEvidencePaths,
  firstExistingEvidence,
  cleanInputPath,
  commonSearchRoots,
  pushOneLevelReturnCandidates,
  resolveSourceAnswer,
} = require("./collect-vm-real-install-smoke-evidence-guided.js");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const fixtureRoot = path.join(root, "runtime", "vm-smoke-guided-collector-fixtures");
const transferDir = path.join(fixtureRoot, "vm-real-install-smoke-transfer");
const packageEvidenceDir = path.join(transferDir, "vm-real-install-smoke-package", "evidence");
const rootEvidence = path.join(transferDir, "vm-real-install-smoke.json");
const packageEvidence = path.join(packageEvidenceDir, "vm-real-install-smoke.json");
const directEvidence = path.join(fixtureRoot, "vm-real-install-smoke.json");
const returnInboxFixture = path.join(fixtureRoot, "return-inbox");
const returnInboxTransferDir = path.join(returnInboxFixture, "vm-real-install-smoke-transfer");
const returnInboxEvidence = path.join(returnInboxTransferDir, "vm-real-install-smoke.json");
const returnInboxDirectEvidence = path.join(returnInboxFixture, "vm-real-install-smoke.json");
const desktopFixture = path.join(fixtureRoot, "Desktop");
const nestedReturnDir = path.join(desktopFixture, "Returned From VM", "vm-real-install-smoke-transfer");
const nestedReturnEvidence = path.join(nestedReturnDir, "vm-real-install-smoke.json");
const nestedDirectEvidence = path.join(desktopFixture, "Manual Return", "vm-real-install-smoke.json");

fs.rmSync(fixtureRoot, { recursive: true, force: true });
fs.mkdirSync(packageEvidenceDir, { recursive: true });
fs.mkdirSync(returnInboxTransferDir, { recursive: true });
fs.mkdirSync(nestedReturnDir, { recursive: true });
fs.mkdirSync(path.dirname(nestedDirectEvidence), { recursive: true });

try {
  assert(cleanInputPath('"C:\\returned\\vm-real-install-smoke.json"') === "C:\\returned\\vm-real-install-smoke.json", "quoted Windows paths should be normalized");

  const missingCandidates = candidateEvidencePaths(transferDir);
  assert(missingCandidates.includes(rootEvidence), "directory candidates should include transfer-root evidence");
  assert(missingCandidates.includes(packageEvidence), "directory candidates should include package evidence");
  assert(firstExistingEvidence(transferDir) === "", "empty transfer should have no existing evidence");

  fs.writeFileSync(packageEvidence, "{}", "utf8");
  assert(firstExistingEvidence(transferDir) === packageEvidence, "package evidence should be discovered when root evidence is absent");

  fs.writeFileSync(rootEvidence, "{}", "utf8");
  assert(firstExistingEvidence(transferDir) === rootEvidence, "transfer-root evidence should be preferred over package evidence");

  fs.writeFileSync(directEvidence, "{}", "utf8");
  assert(firstExistingEvidence(directEvidence) === directEvidence, "direct evidence JSON should resolve to itself");

  fs.writeFileSync(returnInboxEvidence, "{}", "utf8");
  fs.writeFileSync(returnInboxDirectEvidence, "{}", "utf8");
  assert(firstExistingEvidence(returnInboxFixture) === returnInboxDirectEvidence, "return inbox should accept direct evidence JSON files");
  assert(firstExistingEvidence(returnInboxTransferDir) === returnInboxEvidence, "return inbox should accept returned transfer folders");

  fs.writeFileSync(nestedReturnEvidence, "{}", "utf8");
  fs.writeFileSync(nestedDirectEvidence, "{}", "utf8");
  const oneLevelCandidates = [];
  pushOneLevelReturnCandidates(oneLevelCandidates, desktopFixture);
  assert(oneLevelCandidates.includes(nestedReturnDir), "one-level scan should include nested returned transfer folders");
  assert(oneLevelCandidates.includes(nestedDirectEvidence), "one-level scan should include nested direct evidence JSON files");

  const defaultRoots = commonSearchRoots();
  assert(defaultRoots.some((source) => source.includes("vm-real-install-smoke-return-inbox")), "common search roots should include the fixed return inbox");

  const discovered = [
    { source: transferDir, evidence: rootEvidence },
    { source: directEvidence, evidence: directEvidence },
  ];
  const fallback = path.join(fixtureRoot, "fallback");
  assert(resolveSourceAnswer("", discovered, fallback) === fallback, "empty answer should use default source");
  assert(resolveSourceAnswer("1", discovered, fallback) === transferDir, "candidate number 1 should select the first discovered source");
  assert(resolveSourceAnswer("2", discovered, fallback) === directEvidence, "candidate number 2 should select the second discovered source");

  const pasted = path.join(fixtureRoot, "manual", "vm-real-install-smoke.json");
  assert(resolveSourceAnswer(`"${pasted}"`, discovered, fallback) === pasted, "quoted manual path should resolve");

  let outOfRangeFailed = false;
  try {
    resolveSourceAnswer("3", discovered, fallback);
  } catch (error) {
    outOfRangeFailed = String(error.message || error).includes("candidate number out of range");
  }
  assert(outOfRangeFailed, "out-of-range candidate numbers should fail clearly");

  console.log("PASS VM real install smoke guided collector fixtures verified");
} finally {
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
}
