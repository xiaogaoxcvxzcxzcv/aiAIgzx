const fs = require("node:fs");
const path = require("node:path");
const { summarizeDiagnostics, writeSummary } = require("./summarize-desktop-diagnostics");

const root = path.resolve(__dirname, "..");
const outputDir = path.join(root, "runtime", "latest-desktop-diagnostics-analysis");
const inboxDir = path.join(root, "runtime", "latest-desktop-diagnostics-inbox");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function exists(file) {
  return fs.existsSync(file);
}

function statDirectory(file) {
  try {
    const stat = fs.statSync(file);
    return stat.isDirectory() ? stat : null;
  } catch {
    return null;
  }
}

function listDirs(dir) {
  if (!statDirectory(dir)) return [];
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const file = path.join(dir, entry.name);
      const stat = statDirectory(file);
      return stat ? { name: entry.name, file, mtimeMs: stat.mtimeMs } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function looksLikeDiagnosticsDir(dir) {
  if (!exists(dir)) return false;
  const base = path.basename(dir).toLowerCase();
  if (base.startsWith("desktop-diagnostics-") || base.startsWith("ai-code-hub-desktop-diagnostics-")) return true;
  return false;
}

function addCandidate(candidates, file, reason) {
  const stat = file ? statDirectory(file) : null;
  if (!stat) return;
  if (!looksLikeDiagnosticsDir(file)) return;
  const resolved = path.resolve(file);
  if (candidates.some((candidate) => candidate.dir === resolved)) return;
  candidates.push({
    dir: resolved,
    reason,
    mtimeMs: stat.mtimeMs,
  });
}

function normalizeCandidates(candidates) {
  return candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function zhFinding(finding) {
  if (finding === "diagnostics-bundle-incomplete") return "诊断包不完整：缺少 SUMMARY、runtime-artifacts、app.log 或关键日志目录。";
  if (finding === "stale-customer-package") return "测试用的是旧包：这次结果不能作为最新包证据。";
  if (finding === "install-run-snapshot-missing") return "没有安装任务快照：需要先点击一键安装/修复，再收集诊断。";
  if (finding === "command-logs-missing-or-empty") return "命令日志缺失或为空：无法定位真实安装命令失败原因。";
  if (finding === "handler-transactions-missing-or-empty") return "handler 事务日志缺失或为空：无法确认 sidecar 真实执行阶段。";
  if (finding === "sidecar-health-ok") return "sidecar 健康检查通过。";
  if (finding.startsWith("startup-stage-")) return `桌面启动阶段：${finding.replace("startup-stage-", "")}。`;
  return finding;
}

function zhAction(action) {
  if (action.includes("Retest only with")) {
    return "只用 runtime\\customer-real-use-handoff-latest 里的最新包重新测试，不要再用旧包。";
  }
  if (action.includes("Collect diagnostics again")) {
    return "用最新包重新收集诊断，确保包含 SUMMARY.txt、runtime-artifacts.json、install-runs、command-logs、handler-transactions 和 app.log。";
  }
  if (action.includes("Need an install run snapshot")) {
    return "先在软件里点击一键安装/修复，等它成功、失败或卡住后，再运行 COLLECT-DESKTOP-DIAGNOSTICS.cmd 收集诊断。";
  }
  if (action.includes("Inspect latest failed item")) {
    return "查看最新失败项对应的 command-logs 和 handler-transactions，定位具体软件安装失败原因。";
  }
  if (action.includes("Diagnostics bundle is structurally complete")) {
    return "诊断结构完整，可以直接查看最新 install run、command logs 和 handler transactions 定位失败原因。";
  }
  return action;
}

function writeChineseNextAction(summary, selected, latestZh) {
  const lines = [
    "AI Code Hub 返回诊断中文结论",
    "",
    `诊断目录：${selected.dir}`,
    `来源：${selected.reason}`,
    `检测到的包：${summary.detectedPackage || "未知"}`,
    `当前应该测试的最新包：${summary.latestExpectedPackage.file || "未知"}`,
    `诊断是否完整：${summary.completeBundle ? "完整" : "不完整"}`,
    `是否旧包：${summary.stalePackage ? "是" : "否"}`,
    "",
    "主要发现：",
    ...(summary.findings.length ? summary.findings.map((item) => `- ${zhFinding(item)}`) : ["- 暂无结构性发现。"]),
    "",
    "下一步：",
    ...summary.nextActions.map((item) => `- ${zhAction(item)}`),
    "",
    "固定要求：",
    "- 下一次外部/客户机测试只使用 runtime\\customer-real-use-handoff-latest。",
    "- 测试前先双击 VERIFY-THIS-PACKAGE-SHA256.cmd，显示 PASS 后再解压测试。",
    "- 失败或卡住后，必须运行解压目录里的 COLLECT-DESKTOP-DIAGNOSTICS.cmd。",
    "- 拿回 desktop-diagnostics-* 后，拖到 IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd 上分析。",
    "",
  ];
  fs.writeFileSync(latestZh, `\uFEFF${lines.join("\r\n")}`, "utf8");
}

function scanOneLevel(candidates, parent, reason) {
  for (const entry of listDirs(parent)) {
    addCandidate(candidates, entry.file, reason);
    for (const nested of listDirs(entry.file)) {
      addCandidate(candidates, nested.file, `${reason}/nested`);
      for (const deeper of listDirs(nested.file)) {
        addCandidate(candidates, deeper.file, `${reason}/nested/deeper`);
      }
    }
  }
}

function scanDiagnosticsTree(candidates, parent, reason, maxDepth = 3) {
  if (!statDirectory(parent) || maxDepth < 0) return;
  addCandidate(candidates, parent, reason);
  if (maxDepth === 0) return;
  for (const entry of listDirs(parent)) {
    scanDiagnosticsTree(candidates, entry.file, `${reason}/nested`, maxDepth - 1);
  }
}

function discoverDiagnosticsCandidates() {
  const groups = [];
  const explicit = process.argv[2] ? path.resolve(process.argv[2]) : "";
  if (explicit) {
    const explicitCandidates = [];
    scanDiagnosticsTree(explicitCandidates, explicit, "explicit-argument", 3);
    groups.push({ source: "explicit-argument", priority: 0, candidates: normalizeCandidates(explicitCandidates) });
  }
  fs.mkdirSync(inboxDir, { recursive: true });
  for (const group of [
    { source: "latest-diagnostics-inbox", priority: 1, dir: inboxDir },
    { source: "qqqqqqqqqq", priority: 2, dir: path.join(root, "qqqqqqqqqq") },
    { source: "runtime", priority: 3, dir: path.join(root, "runtime") },
  ]) {
    const candidates = [];
    scanOneLevel(candidates, group.dir, group.source);
    groups.push({ ...group, candidates: normalizeCandidates(candidates) });
  }
  const chosenGroup = groups
    .sort((a, b) => a.priority - b.priority)
    .find((group) => group.candidates.length > 0);
  return chosenGroup ? chosenGroup.candidates : [];
}

function copyAnalysisOutputs(summary, outputs, selected) {
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });
  const latestJson = path.join(outputDir, "LATEST-DESKTOP-DIAGNOSTICS-SUMMARY.json");
  const latestMd = path.join(outputDir, "LATEST-DESKTOP-DIAGNOSTICS-SUMMARY.md");
  const latestSource = path.join(outputDir, "LATEST-DESKTOP-DIAGNOSTICS-SOURCE.txt");
  const latestZh = path.join(outputDir, "NEXT-ACTION-ZH-CN.txt");
  fs.copyFileSync(outputs.outJson, latestJson);
  fs.copyFileSync(outputs.outMd, latestMd);
  fs.writeFileSync(latestSource, [
    "AI Code Hub latest desktop diagnostics analysis",
    "",
    `SelectedDiagnostics=${selected.dir}`,
    `SelectedReason=${selected.reason}`,
    `SummaryJson=${latestJson}`,
    `SummaryMarkdown=${latestMd}`,
    `ClassificationFindings=${summary.findings.join(",") || "(none)"}`,
    "",
    "NextActions:",
    ...summary.nextActions.map((item) => `- ${item}`),
    "",
  ].join("\r\n"), "utf8");
  writeChineseNextAction(summary, selected, latestZh);
  return { latestJson, latestMd, latestSource, latestZh };
}

function main() {
  const candidates = discoverDiagnosticsCandidates();
  assert(candidates.length > 0, `No desktop diagnostics folders found. Put desktop-diagnostics-* under ${inboxDir} or qqqqqqqqqq.`);
  const selected = candidates[0];
  const summary = summarizeDiagnostics(selected.dir);
  const outputs = writeSummary(summary);
  const copied = copyAnalysisOutputs(summary, outputs, selected);
  console.log(`PASS latest desktop diagnostics analyzed: ${path.relative(root, selected.dir)}`);
  console.log(`PASS latest summary: ${path.relative(root, copied.latestJson)}`);
  console.log(`PASS Chinese next action: ${path.relative(root, copied.latestZh)}`);
  if (summary.findings.length) console.log(`INFO findings: ${summary.findings.join(", ")}`);
  for (const action of summary.nextActions) console.log(`NEXT ${action}`);
}

if (require.main === module) {
  main();
}

module.exports = {
  discoverDiagnosticsCandidates,
  listDirs,
  looksLikeDiagnosticsDir,
  statDirectory,
};
