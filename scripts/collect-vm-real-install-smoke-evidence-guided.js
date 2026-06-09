const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline/promises");
const { stdin: input, stdout: output } = require("node:process");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const defaultTransferDir = path.join(root, "runtime", "vm-real-install-smoke-transfer");
const returnInboxDir = path.join(root, "runtime", "vm-real-install-smoke-return-inbox");
const transferFolderName = "vm-real-install-smoke-transfer";
const evidenceFileName = "vm-real-install-smoke.json";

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

function candidateEvidencePaths(sourcePath) {
  if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isDirectory()) return [sourcePath];
  return [
    path.join(sourcePath, evidenceFileName),
    path.join(sourcePath, "vm-real-install-smoke-package", "evidence", evidenceFileName),
  ];
}

function firstExistingEvidence(sourcePath) {
  return candidateEvidencePaths(sourcePath).find((file) => fs.existsSync(file)) || "";
}

function cleanInputPath(value) {
  return value.trim().replace(/^["']|["']$/g, "");
}

function pushUnique(list, value) {
  if (!value) return;
  const resolved = path.resolve(value);
  if (!list.includes(resolved)) list.push(resolved);
}

function pushOneLevelReturnCandidates(roots, parentDir) {
  if (!parentDir || !fs.existsSync(parentDir) || !fs.statSync(parentDir).isDirectory()) return;
  for (const entry of fs.readdirSync(parentDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const child = path.join(parentDir, entry.name);
    pushUnique(roots, path.join(child, transferFolderName));
    pushUnique(roots, path.join(child, evidenceFileName));
  }
}

function commonSearchRoots() {
  const roots = [];
  const home = process.env.USERPROFILE || process.env.HOME || "";
  pushUnique(roots, returnInboxDir);
  pushUnique(roots, path.join(returnInboxDir, transferFolderName));
  pushUnique(roots, path.join(returnInboxDir, evidenceFileName));
  pushOneLevelReturnCandidates(roots, returnInboxDir);
  pushUnique(roots, defaultTransferDir);
  if (home) {
    pushUnique(roots, path.join(home, "Desktop", transferFolderName));
    pushUnique(roots, path.join(home, "Downloads", transferFolderName));
    pushUnique(roots, path.join(home, "Documents", transferFolderName));
    pushUnique(roots, path.join(home, "Desktop", evidenceFileName));
    pushUnique(roots, path.join(home, "Downloads", evidenceFileName));
    pushOneLevelReturnCandidates(roots, path.join(home, "Desktop"));
    pushOneLevelReturnCandidates(roots, path.join(home, "Downloads"));
    pushOneLevelReturnCandidates(roots, path.join(home, "Documents"));
  }
  pushUnique(roots, path.join(root, transferFolderName));
  pushUnique(roots, path.join(root, evidenceFileName));
  pushUnique(roots, path.join(root, "runtime", evidenceFileName));
  return roots;
}

function discoveredEvidenceSources() {
  const found = [];
  for (const source of commonSearchRoots()) {
    const evidence = firstExistingEvidence(source);
    if (evidence) {
      found.push({ source, evidence });
    }
  }
  return found;
}

function printDiscoveredSources(discovered) {
  if (!discovered.length) {
    console.log("No returned evidence found in the common locations yet.");
    return;
  }
  console.log("Discovered returned evidence candidates:");
  discovered.forEach((item, index) => {
    console.log(`${index + 1}. ${item.source}`);
    console.log(`   evidence: ${item.evidence}`);
  });
}

function resolveSourceAnswer(answer, discovered, defaultSource) {
  const cleanedAnswer = cleanInputPath(answer);
  if (!cleanedAnswer) return defaultSource;

  if (/^\d+$/.test(cleanedAnswer)) {
    const index = Number(cleanedAnswer);
    const selected = discovered[index - 1];
    assert(selected, `candidate number out of range: ${cleanedAnswer}`);
    return selected.source;
  }

  return path.resolve(cleanedAnswer);
}

async function main() {
  fs.mkdirSync(returnInboxDir, { recursive: true });
  console.log("AI Code Hub guided VM smoke evidence collector");
  console.log("Use this after the clean VM smoke run has produced vm-real-install-smoke.json.");
  console.log("You can provide either the returned transfer folder or the evidence JSON path.");
  console.log(`Return inbox: ${returnInboxDir}`);
  console.log("Copy the returned VM transfer folder or vm-real-install-smoke.json into the return inbox if auto-discovery misses it.");
  console.log("");
  const discovered = discoveredEvidenceSources();
  printDiscoveredSources(discovered);
  const defaultSource = discovered[0]?.source || defaultTransferDir;
  console.log("");
  console.log(`Default source: ${defaultSource}`);
  console.log("");

  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question("Returned transfer folder, evidence JSON path, or candidate number [Enter for default source]: ");
    const source = resolveSourceAnswer(answer, discovered, defaultSource);
    const previewEvidence = firstExistingEvidence(source);

    console.log("");
    console.log(`Using source: ${source}`);
    if (previewEvidence) {
      console.log(`Found evidence candidate: ${previewEvidence}`);
    } else {
      console.log("No evidence candidate found yet; strict collector will print the exact missing path and accepted inputs.");
    }
    console.log("");

    runNodeScript("collect-vm-real-install-smoke-evidence.js", [source]);
  } finally {
    rl.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error?.stack || error?.message || String(error));
    process.exit(1);
  });
}

module.exports = {
  candidateEvidencePaths,
  firstExistingEvidence,
  cleanInputPath,
  commonSearchRoots,
  discoveredEvidenceSources,
  returnInboxDir,
  pushOneLevelReturnCandidates,
  resolveSourceAnswer,
};
