const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const defaultDiagnosticsDir = path.join(root, "qqqqqqqqqq", "desktop-diagnostics-20260609-142225");
const inputDir = process.argv[2] ? path.resolve(process.argv[2]) : defaultDiagnosticsDir;
const latestHandoffDir = path.join(root, "runtime", "customer-real-use-handoff-latest");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function exists(file) {
  return fs.existsSync(file);
}

function readText(file) {
  return fs.readFileSync(file, "utf8");
}

function tryReadText(file) {
  return exists(file) ? readText(file) : "";
}

function tryReadJson(file) {
  if (!exists(file)) return null;
  try {
    return JSON.parse(readText(file).replace(/^\uFEFF/, ""));
  } catch {
    return null;
  }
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

function firstExisting(candidates) {
  return candidates.find((candidate) => exists(candidate)) || "";
}

function discoverRuntimeDir(diagDir) {
  const directRuntime = path.join(diagDir, "runtime");
  if (exists(directRuntime)) return directRuntime;
  if (exists(path.join(diagDir, "SUMMARY.txt")) || exists(path.join(diagDir, "runtime-artifacts.json"))) return diagDir;
  const nestedRuntime = listDirs(diagDir).map((entry) => path.join(entry.file, "runtime")).find((candidate) => exists(candidate));
  return nestedRuntime || "";
}

function isRuntimeSourceDirName(name) {
  return name.startsWith("runtime-source-") || /^rt-\d{2}-/.test(name);
}

function discoverArtifactRoots(diagDir, runtimeDir) {
  const roots = [];
  for (const dir of [diagDir, runtimeDir].filter(Boolean)) {
    if (exists(dir) && !roots.includes(dir)) roots.push(dir);
  }
  for (const entry of listDirs(diagDir)) {
    if (isRuntimeSourceDirName(entry.name) && !roots.includes(entry.file)) roots.push(entry.file);
  }
  return roots;
}

function latestPackageInfo() {
  const infoPath = path.join(latestHandoffDir, "CURRENT-PACKAGE.json");
  const info = tryReadJson(infoPath);
  return {
    file: info?.packageFile || "",
    sha256: info?.packageSha256 || "",
    handoffDir: exists(latestHandoffDir) ? latestHandoffDir : "",
  };
}

function packageFromText(text) {
  const matches = [...text.matchAll(/AI-Code-Hub-customer-real-use-job-retry-fix-(\d{8}-\d{6})/g)];
  if (!matches.length) return "";
  return matches.at(-1)[0];
}

function latestJsonSnapshot(dir) {
  const files = listFiles(dir).filter((entry) => entry.name.toLowerCase().endsWith(".json"));
  for (const entry of files) {
    const json = tryReadJson(entry.file);
    if (json) return { file: entry.file, json };
  }
  return { file: "", json: null };
}

function summarizeRun(run = {}) {
  const results = Array.isArray(run.results) ? run.results : (Array.isArray(run.items) ? run.items : []);
  const failed = results.filter((item) => ["failed", "blocked", "repair"].includes(item?.state) || item?.ok === false);
  return {
    runId: run.runId || run.id || "",
    status: run.status || "",
    mode: run.mode || "",
    realInstallBlocked: run.realInstallBlocked === true,
    targetIds: run.requestedTargetIds || run.targetIds || run.recoveryAvailability?.targetIds || [],
    failedItems: failed.map((item) => ({
      id: item.id || item.itemId || "",
      name: item.name || "",
      state: item.state || "",
      detail: item.detail || item.error || item.reason || "",
    })),
  };
}

function summarizeDiagnostics(diagDir) {
  assert(exists(diagDir), `diagnostics directory does not exist: ${diagDir}`);
  const latestPackage = latestPackageInfo();
  const runtimeDir = discoverRuntimeDir(diagDir);
  const artifactRoots = discoverArtifactRoots(diagDir, runtimeDir);
  const appLogPath = firstExisting([
    ...artifactRoots.map((dir) => path.join(dir, "app.log")),
  ]);
  const summaryPath = firstExisting([
    ...artifactRoots.map((dir) => path.join(dir, "SUMMARY.txt")),
  ]);
  const runtimeArtifactsPath = firstExisting([
    ...artifactRoots.map((dir) => path.join(dir, "runtime-artifacts.json")),
  ]);
  const startupPath = firstExisting([
    ...artifactRoots.map((dir) => path.join(dir, "desktop-startup-diagnostics.json")),
  ]);
  const sidecarProbePath = path.join(diagDir, "sidecar-http-probe.json");
  const appLog = tryReadText(appLogPath);
  const summaryText = tryReadText(summaryPath);
  const startup = tryReadJson(startupPath);
  const sidecarProbe = tryReadJson(sidecarProbePath);
  const runtimeArtifacts = tryReadJson(runtimeArtifactsPath);
  const packageText = [appLog, summaryText, JSON.stringify(startup || {}), JSON.stringify(sidecarProbe || {})].join("\n");
  const detectedPackage = packageFromText(packageText);

  const artifactDirs = ["install-runs", "real-run-locks", "command-logs", "handler-transactions"].map((name) => {
    const dir = firstExisting(artifactRoots.map((rootDir) => path.join(rootDir, name)));
    return {
      name,
      path: dir,
      exists: Boolean(dir),
      fileCount: dir ? countFilesRecursive(dir) : 0,
    };
  });

  const installRunsDir = artifactDirs.find((item) => item.name === "install-runs")?.path || "";
  const installRunSnapshots = listFiles(installRunsDir).filter((entry) => entry.name.toLowerCase().endsWith(".json"));
  const latestRunSnapshot = latestJsonSnapshot(installRunsDir);
  const latestRun = latestRunSnapshot.json ? summarizeRun(latestRunSnapshot.json) : null;

  const commandLogDir = artifactDirs.find((item) => item.name === "command-logs")?.path || "";
  const handlerDir = artifactDirs.find((item) => item.name === "handler-transactions")?.path || "";
  const commandLogs = listFiles(commandLogDir).slice(0, 10).map((entry) => entry.name);
  const handlerTransactions = listFiles(handlerDir).slice(0, 10).map((entry) => entry.name);

  const completeBundle = Boolean(summaryPath && runtimeArtifactsPath && appLogPath && artifactDirs.every((item) => item.exists));
  const latestPackageName = latestPackage.file.replace(/\.zip$/i, "");
  const stalePackage = Boolean(detectedPackage && latestPackageName && detectedPackage !== latestPackageName);
  const healthProbe = Array.isArray(sidecarProbe)
    ? sidecarProbe.find((entry) => entry?.name === "health")
    : null;

  const findings = [];
  if (!completeBundle) findings.push("diagnostics-bundle-incomplete");
  if (stalePackage) findings.push("stale-customer-package");
  if (!installRunSnapshots.length) findings.push("install-run-snapshot-missing");
  if (!commandLogs.length) findings.push("command-logs-missing-or-empty");
  if (!handlerTransactions.length) findings.push("handler-transactions-missing-or-empty");
  if (healthProbe?.ok === true) findings.push("sidecar-health-ok");
  if (startup?.stage) findings.push(`startup-stage-${startup.stage}`);

  const nextActions = [];
  if (stalePackage) {
    nextActions.push(`Retest only with ${path.join("runtime", "customer-real-use-handoff-latest")}; detected old package ${detectedPackage}.`);
  }
  if (!completeBundle) {
    nextActions.push("Collect diagnostics again with the latest package helper so SUMMARY.txt, runtime-artifacts.json, install-runs, command-logs, and handler-transactions are present.");
  }
  if (!installRunSnapshots.length) {
    nextActions.push("Need an install run snapshot before diagnosing a real install failure; run one-click install/repair, then COLLECT-DESKTOP-DIAGNOSTICS.cmd.");
  }
  if (!nextActions.length && latestRun?.failedItems?.length) {
    nextActions.push(`Inspect latest failed item ${latestRun.failedItems[0].id || latestRun.failedItems[0].name} in command logs and handler transactions.`);
  }
  if (!nextActions.length) {
    nextActions.push("Diagnostics bundle is structurally complete; inspect latest install run and command logs for failure-specific details.");
  }

  return {
    mode: "ai-code-hub-desktop-diagnostics-summary",
    generatedAt: new Date().toISOString(),
    diagnosticsDir: diagDir,
    runtimeDir,
    artifactRoots,
    latestExpectedPackage: latestPackage,
    detectedPackage,
    stalePackage,
    completeBundle,
    files: {
      summaryPath,
      runtimeArtifactsPath,
      appLogPath,
      startupPath,
      sidecarProbePath: exists(sidecarProbePath) ? sidecarProbePath : "",
    },
    artifactDirs,
    runtimeArtifacts: runtimeArtifacts ? {
      mode: runtimeArtifacts.mode || "",
      artifactCount: Array.isArray(runtimeArtifacts.artifacts) ? runtimeArtifacts.artifacts.length : 0,
    } : null,
    sidecarProbe: Array.isArray(sidecarProbe)
      ? sidecarProbe.map((entry) => ({
        name: entry.name,
        ok: entry.ok === true,
        status: entry.status || null,
      }))
      : [],
    startup: startup ? {
      stage: startup.stage || "",
      baseUrl: startup.baseUrl || "",
      error: startup.error || "",
      runtimeDir: startup.runtimeDir || "",
    } : null,
    latestRun,
    commandLogs,
    handlerTransactions,
    findings,
    nextActions,
  };
}

function writeSummary(summary) {
  const outJson = path.join(summary.diagnosticsDir, "AI-CODE-HUB-DIAGNOSTICS-SUMMARY.json");
  const outMd = path.join(summary.diagnosticsDir, "AI-CODE-HUB-DIAGNOSTICS-SUMMARY.md");
  fs.writeFileSync(outJson, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const lines = [
    "# AI Code Hub Diagnostics Summary",
    "",
    `Diagnostics: \`${summary.diagnosticsDir}\``,
    `Runtime: \`${summary.runtimeDir || "(missing)"}\``,
    `Artifact roots: ${summary.artifactRoots.length}`,
    `Detected package: \`${summary.detectedPackage || "(unknown)"}\``,
    `Expected latest package: \`${summary.latestExpectedPackage.file || "(unknown)"}\``,
    `Complete bundle: ${summary.completeBundle ? "yes" : "no"}`,
    `Stale package: ${summary.stalePackage ? "yes" : "no"}`,
    "",
    "## Findings",
    ...summary.findings.map((item) => `- ${item}`),
    "",
    "## Next Actions",
    ...summary.nextActions.map((item) => `- ${item}`),
    "",
    "## Artifact Dirs",
    ...summary.artifactDirs.map((item) => `- ${item.name}: ${item.exists ? item.fileCount : "missing"} files`),
  ];
  fs.writeFileSync(outMd, `${lines.join("\n")}\n`, "utf8");
  return { outJson, outMd };
}

if (require.main === module) {
  const summary = summarizeDiagnostics(inputDir);
  const outputs = writeSummary(summary);
  console.log(`PASS desktop diagnostics summarized: ${path.relative(root, outputs.outJson)}`);
  console.log(`PASS report: ${path.relative(root, outputs.outMd)}`);
  if (summary.findings.length) console.log(`INFO findings: ${summary.findings.join(", ")}`);
  for (const action of summary.nextActions) console.log(`NEXT ${action}`);
}

module.exports = {
  summarizeDiagnostics,
  writeSummary,
};
