const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const runtimeRoot = path.join(root, "runtime");
const summaryJsonName = "LOCAL-REAL-INSTALL-SMOKE-SUMMARY.json";
const summaryMarkdownName = "LOCAL-REAL-INSTALL-SMOKE-SUMMARY.md";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function exists(file) {
  return fs.existsSync(file);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

function tryReadJson(file) {
  if (!exists(file)) return null;
  try {
    return readJson(file);
  } catch {
    return null;
  }
}

function listDirs(dir) {
  if (!exists(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const file = path.join(dir, entry.name);
      return { name: entry.name, file, mtimeMs: fs.statSync(file).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function listFiles(dir) {
  if (!exists(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const file = path.join(dir, entry.name);
      return { name: entry.name, file, mtimeMs: fs.statSync(file).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function countFilesRecursive(dir) {
  if (!exists(dir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFilesRecursive(file);
    if (entry.isFile()) count += 1;
  }
  return count;
}

function resolveMaybePath(file) {
  if (!file) return "";
  if (path.isAbsolute(file)) return file;
  return path.resolve(root, file);
}

function latestRuntimeDir() {
  const candidates = listDirs(runtimeRoot)
    .filter((entry) => entry.name.startsWith("local-real-install-smoke-"));
  assert(candidates.length > 0, "no local-real-install-smoke runtime directories found");
  return candidates[0].file;
}

function discoverDiagnosticsBundle(runtimeDir, diagnosticsPayload) {
  const candidates = [];
  if (diagnosticsPayload?.diagnosticsBundleDir) candidates.push(resolveMaybePath(diagnosticsPayload.diagnosticsBundleDir));
  const diagnosticsRoot = path.join(runtimeDir, "diagnostics");
  for (const entry of listDirs(diagnosticsRoot)) {
    candidates.push(entry.file);
  }
  if (exists(path.join(runtimeDir, "SUMMARY.txt")) || exists(path.join(runtimeDir, "runtime-artifacts.json"))) {
    candidates.push(runtimeDir);
  }
  return candidates.find((candidate) => candidate && exists(candidate)) || "";
}

function latestDiagnosticsPayload(runtimeDir) {
  const files = listFiles(runtimeDir)
    .filter((entry) => /^local-smoke-diagnostics-response.*\.json$/i.test(entry.name));
  for (const entry of files) {
    const json = tryReadJson(entry.file);
    if (json) return { file: entry.file, json };
  }
  return { file: "", json: null };
}

function summarizeArtifactDirs(bundleDir) {
  return ["install-runs", "real-run-locks", "command-logs", "handler-transactions"].map((name) => {
    const dir = bundleDir ? path.join(bundleDir, name) : "";
    return {
      name,
      path: dir,
      exists: Boolean(dir && exists(dir) && fs.statSync(dir).isDirectory()),
      fileCount: dir && exists(dir) ? countFilesRecursive(dir) : 0,
    };
  });
}

function requiredDiagnosticsFiles(bundleDir) {
  return ["SUMMARY.txt", "runtime-artifacts.json", "app.log"].map((name) => {
    const file = bundleDir ? path.join(bundleDir, name) : "";
    return {
      name,
      path: file,
      exists: Boolean(file && exists(file) && fs.statSync(file).isFile()),
    };
  });
}

function classifySmoke({ targets, check, finalJob }) {
  const targetIds = Array.isArray(targets?.targets) ? targets.targets : [];
  const execute = targets?.execute === true;
  const previewMissing = targets?.previewMissing === true;
  const checkSummary = check?.summary || {};
  const total = Number(checkSummary.total || 0);
  const passedCount = Number(checkSummary.passedCount || 0);
  const allEnvironmentPassed = checkSummary.ready === true && total > 0 && passedCount === total && targetIds.length === 0;
  const finalStatus = finalJob?.status || "";

  if (previewMissing) return "preview-only-missing-plan";
  if (!execute && allEnvironmentPassed) return "all-installed-no-targets";
  if (execute && allEnvironmentPassed) return "execute-skipped-no-targets";
  if (!execute && targetIds.length > 0) return "preflight-targets-present";
  if (execute && targetIds.length > 0 && finalStatus === "completed") return "executed-completed";
  if (execute && targetIds.length > 0 && ["failed", "blocked", "cancelled"].includes(finalStatus)) {
    return "executed-failed-diagnosable";
  }
  if (execute && targetIds.length > 0) return "execute-started-no-final-job";
  return "unknown";
}

function summarizeLocalRealInstallSmoke(runtimeDir) {
  assert(exists(runtimeDir), `local smoke runtime directory does not exist: ${runtimeDir}`);
  const check = tryReadJson(path.join(runtimeDir, "local-smoke-check.json"));
  const targets = tryReadJson(path.join(runtimeDir, "local-smoke-targets.json"));
  const plan = tryReadJson(path.join(runtimeDir, "local-smoke-plan.json"));
  const installStart = tryReadJson(path.join(runtimeDir, "local-smoke-install-start.json"));
  const finalJob = tryReadJson(path.join(runtimeDir, "local-smoke-job-final.json"));
  const diagnostics = latestDiagnosticsPayload(runtimeDir);
  const diagnosticsBundleDir = discoverDiagnosticsBundle(runtimeDir, diagnostics.json);
  const artifactDirs = summarizeArtifactDirs(diagnosticsBundleDir);
  const requiredFiles = requiredDiagnosticsFiles(diagnosticsBundleDir);
  const diagnosticsComplete = Boolean(
    diagnosticsBundleDir &&
    requiredFiles.every((item) => item.exists) &&
    artifactDirs.every((item) => item.exists),
  );
  const targetIds = Array.isArray(targets?.targets) ? targets.targets : [];
  const checkSummary = check?.summary || {};
  const classification = classifySmoke({ targets, check, finalJob });
  const mutationArtifactNames = ["install-runs", "command-logs", "handler-transactions"];
  const mutationArtifactsPresent = mutationArtifactNames.every((name) => {
    const artifact = artifactDirs.find((item) => item.name === name);
    return artifact?.exists === true && artifact.fileCount > 0;
  });
  const realInstallMutationProven = classification === "executed-completed" && mutationArtifactsPresent;
  const localEnvironmentReady = checkSummary.ready === true && Number(checkSummary.blockingIds?.length || 0) === 0;
  const noTargetsBecauseAlreadyInstalled = ["all-installed-no-targets", "execute-skipped-no-targets"].includes(classification);

  const nextActions = [];
  if (noTargetsBecauseAlreadyInstalled) {
    nextActions.push("This host has no install or repair targets; this proves local environment readiness, not real mutation install success.");
    nextActions.push("Use a clean VM/customer machine with missing targets, or rerun controlled --execute when the approval service is available on a host that actually has install/repair targets.");
  }
  if (classification === "preflight-targets-present") {
    nextActions.push("Run the controlled local smoke with --execute after approval to produce install-runs, command-logs, handler-transactions, and final job evidence.");
  }
  if (classification === "preview-only-missing-plan") {
    nextActions.push("Preview-missing mode is non-mutating by design; do not count it as real install evidence.");
  }
  if (classification === "executed-failed-diagnosable") {
    nextActions.push("Inspect the latest failed job plus command logs and handler transactions, then fix the failing handler or recovery path.");
  }
  if (!diagnosticsComplete) {
    nextActions.push("Regenerate diagnostics; SUMMARY.txt, runtime-artifacts.json, app.log, install-runs, command-logs, and handler-transactions must be present.");
  }
  if (!nextActions.length && realInstallMutationProven) {
    nextActions.push("Real mutation install evidence is present; use this as local proof, then collect clean VM/customer-machine evidence for P0.");
  }

  return {
    mode: "ai-code-hub-local-real-install-smoke-summary",
    generatedAt: new Date().toISOString(),
    runtimeDir,
    classification,
    localEnvironmentReady,
    realInstallMutationProven,
    noTargetsBecauseAlreadyInstalled,
    doesNotReplaceVmSmoke: true,
    execute: targets?.execute === true,
    previewMissing: targets?.previewMissing === true,
    targetIds,
    checkSummary,
    planAdmission: plan?.admission ? {
      canStart: plan.admission.canStart === true,
      willExecute: plan.admission.willExecute === true,
      willMutateSystem: plan.admission.willMutateSystem === true,
      installIds: plan.admission.queues?.installIds || [],
      skipIds: plan.admission.queues?.skipIds || [],
      blockers: plan.admission.blockers || [],
    } : null,
    installStart: installStart?.job ? {
      id: installStart.job.id || "",
      status: installStart.job.status || "",
    } : null,
    finalJob: finalJob ? {
      id: finalJob.id || "",
      status: finalJob.status || "",
      itemStates: Array.isArray(finalJob.items)
        ? finalJob.items.map((item) => ({ id: item.id, state: item.state, detail: item.detail || "" }))
        : [],
    } : null,
    diagnostics: {
      responseFile: diagnostics.file,
      bundleDir: diagnosticsBundleDir,
      complete: diagnosticsComplete,
      requiredFiles,
      artifactDirs,
    },
    nextActions,
  };
}

function writeSummary(runtimeDir, summary) {
  const jsonPath = path.join(runtimeDir, summaryJsonName);
  const mdPath = path.join(runtimeDir, summaryMarkdownName);
  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const lines = [
    "# Local Real Install Smoke Summary",
    "",
    `Runtime: ${summary.runtimeDir}`,
    `Classification: ${summary.classification}`,
    `Local environment ready: ${summary.localEnvironmentReady}`,
    `Real install mutation proven: ${summary.realInstallMutationProven}`,
    `Does not replace VM smoke: ${summary.doesNotReplaceVmSmoke}`,
    `Diagnostics complete: ${summary.diagnostics.complete}`,
    "",
    "## Next Actions",
    ...summary.nextActions.map((item) => `- ${item}`),
    "",
  ];
  fs.writeFileSync(mdPath, `${lines.join("\n")}\n`, "utf8");
  return { jsonPath, mdPath };
}

function main() {
  const runtimeDir = process.argv[2] ? path.resolve(process.argv[2]) : latestRuntimeDir();
  const summary = summarizeLocalRealInstallSmoke(runtimeDir);
  const written = writeSummary(runtimeDir, summary);
  console.log(`PASS local real install smoke summarized: ${path.relative(root, written.jsonPath)}`);
  console.log(`INFO classification: ${summary.classification}`);
  console.log(`INFO realInstallMutationProven: ${summary.realInstallMutationProven}`);
  for (const action of summary.nextActions) console.log(`NEXT ${action}`);
}

if (require.main === module) {
  main();
}

module.exports = {
  summarizeLocalRealInstallSmoke,
  writeSummary,
  classifySmoke,
};
