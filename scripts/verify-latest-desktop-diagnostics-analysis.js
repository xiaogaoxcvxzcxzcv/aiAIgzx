const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { discoverDiagnosticsCandidates } = require("./analyze-latest-desktop-diagnostics");

const root = path.resolve(__dirname, "..");
const scriptPath = path.join(root, "scripts", "analyze-latest-desktop-diagnostics.js");
const cmdPath = path.join(root, "ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd");
const openInboxCmdPath = path.join(root, "OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd");
const outputDir = path.join(root, "runtime", "latest-desktop-diagnostics-analysis");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function read(file) {
  return fs.readFileSync(file, "utf8");
}

assert(fs.existsSync(scriptPath), "analyze-latest-desktop-diagnostics.js missing");
assert(fs.existsSync(cmdPath), "ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd missing");
assert(fs.existsSync(openInboxCmdPath), "OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd missing");

const script = read(scriptPath);
assert(script.includes("latest-desktop-diagnostics-inbox"), "latest diagnostics analyzer should define a fixed inbox");
assert(script.includes("qqqqqqqqqq"), "latest diagnostics analyzer should scan the user's returned diagnostics folder");
assert(script.includes("summarizeDiagnostics"), "latest diagnostics analyzer should reuse the strict diagnostics summarizer");
assert(script.includes("LATEST-DESKTOP-DIAGNOSTICS-SUMMARY.json"), "latest diagnostics analyzer should write a fixed JSON summary");
assert(script.includes("LATEST-DESKTOP-DIAGNOSTICS-SOURCE.txt"), "latest diagnostics analyzer should write selected source metadata");
assert(script.includes("NEXT-ACTION-ZH-CN.txt"), "latest diagnostics analyzer should write a Chinese next-action file");
assert(script.includes("writeChineseNextAction"), "latest diagnostics analyzer should generate Chinese next-action guidance");
assert(script.includes("VERIFY-THIS-PACKAGE-SHA256.cmd"), "Chinese diagnostics guidance should remind testers to verify package hash");
assert(script.includes("COLLECT-DESKTOP-DIAGNOSTICS.cmd"), "Chinese diagnostics guidance should remind testers to collect diagnostics");
assert(script.includes("desktop-diagnostics-"), "latest diagnostics analyzer should discover desktop-diagnostics folders");
assert(script.includes("return false"), "latest diagnostics analyzer should not treat local smoke runtime roots as diagnostics bundles");
assert(script.includes("priority: 1") && script.includes("priority: 2") && script.includes("priority: 3"), "latest diagnostics analyzer should keep source priority before mtime");
assert(script.includes("scanDiagnosticsTree"), "latest diagnostics analyzer should scan explicit parent folders for diagnostics bundles");

const inboxFixture = path.join(root, "runtime", "latest-desktop-diagnostics-inbox", "desktop-diagnostics-priority-fixture");
const qFixture = path.join(root, "qqqqqqqqqq", "desktop-diagnostics-priority-fixture");
fs.mkdirSync(inboxFixture, { recursive: true });
fs.mkdirSync(qFixture, { recursive: true });
fs.writeFileSync(path.join(inboxFixture, "SUMMARY.txt"), "fixture inbox\n", "utf8");
fs.writeFileSync(path.join(qFixture, "SUMMARY.txt"), "fixture q\n", "utf8");
const oldTime = new Date("2026-06-09T00:00:00Z");
const newTime = new Date("2026-06-09T01:00:00Z");
fs.utimesSync(inboxFixture, oldTime, oldTime);
fs.utimesSync(qFixture, newTime, newTime);
const prioritized = discoverDiagnosticsCandidates();
assert(prioritized[0]?.dir === inboxFixture, "latest diagnostics analyzer should prefer inbox over newer qqqqqqqqq diagnostics");
fs.rmSync(inboxFixture, { recursive: true, force: true });
fs.rmSync(qFixture, { recursive: true, force: true });

const explicitParent = path.join(root, "runtime", "latest-desktop-diagnostics-explicit-parent-fixture");
const explicitNested = path.join(explicitParent, "returned", "desktop-diagnostics-explicit-parent-fixture");
fs.mkdirSync(explicitNested, { recursive: true });
fs.writeFileSync(path.join(explicitNested, "SUMMARY.txt"), "fixture explicit parent\n", "utf8");
const parentResult = spawnSync(process.execPath, [scriptPath, explicitParent], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
});
if (parentResult.stdout) process.stdout.write(parentResult.stdout);
if (parentResult.stderr) process.stderr.write(parentResult.stderr);
assert(parentResult.status === 0, "latest diagnostics analyzer should accept an explicit parent folder");
assert(parentResult.stdout.includes("desktop-diagnostics-explicit-parent-fixture"), "explicit parent analysis should select nested diagnostics folder");
fs.rmSync(explicitParent, { recursive: true, force: true });

const cmd = read(cmdPath);
assert(cmd.includes("analyze-latest-desktop-diagnostics.js"), "latest diagnostics cmd should call the Node analyzer");
assert(cmd.includes("%*"), "latest diagnostics cmd should forward explicit path arguments");
assert(cmd.includes("latest-desktop-diagnostics-analysis"), "latest diagnostics cmd should point to the fixed output folder");
assert(cmd.includes("OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd"), "latest diagnostics cmd should point operators to the inbox opener");
assert(cmd.includes("parent folder path"), "latest diagnostics cmd should document explicit parent folder support");
assert(cmd.includes("pause"), "latest diagnostics cmd should keep the console open");
assert(!cmd.includes("AI-Toolbox.exe"), "latest diagnostics cmd must not launch the desktop app");
assert(!cmd.includes("--execute"), "latest diagnostics cmd must not execute real install");

const openInboxCmd = read(openInboxCmdPath);
assert(openInboxCmd.includes("latest-desktop-diagnostics-inbox"), "inbox opener should use the fixed diagnostics inbox");
assert(openInboxCmd.includes("ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd"), "inbox opener should point to the analysis next step");
assert(openInboxCmd.includes("start"), "inbox opener should open Explorer");
assert(openInboxCmd.includes("pause"), "inbox opener should keep the console open");
assert(!openInboxCmd.includes("AI-Toolbox.exe"), "inbox opener must not launch the desktop app");
assert(!openInboxCmd.includes("--execute"), "inbox opener must not execute real install");

const result = spawnSync(process.execPath, [scriptPath], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
assert(result.status === 0, "latest diagnostics analyzer should run successfully with existing fixtures");

const summaryPath = path.join(outputDir, "LATEST-DESKTOP-DIAGNOSTICS-SUMMARY.json");
const mdPath = path.join(outputDir, "LATEST-DESKTOP-DIAGNOSTICS-SUMMARY.md");
const sourcePath = path.join(outputDir, "LATEST-DESKTOP-DIAGNOSTICS-SOURCE.txt");
const zhPath = path.join(outputDir, "NEXT-ACTION-ZH-CN.txt");
assert(fs.existsSync(summaryPath), "latest diagnostics analyzer should write fixed JSON summary");
assert(fs.existsSync(mdPath), "latest diagnostics analyzer should write fixed Markdown summary");
assert(fs.existsSync(sourcePath), "latest diagnostics analyzer should write selected source file");
assert(fs.existsSync(zhPath), "latest diagnostics analyzer should write Chinese next-action file");
assert(fs.readFileSync(zhPath).subarray(0, 3).equals(Buffer.from([0xEF, 0xBB, 0xBF])), "Chinese diagnostics next-action file should be UTF-8 BOM");

const summary = JSON.parse(read(summaryPath));
const source = read(sourcePath);
const zh = read(zhPath);
assert(summary.mode === "ai-code-hub-desktop-diagnostics-summary", "latest diagnostics summary mode mismatch");
assert(path.basename(summary.diagnosticsDir).toLowerCase().startsWith("desktop-diagnostics-") || path.basename(summary.diagnosticsDir).toLowerCase().startsWith("ai-code-hub-desktop-diagnostics-"), "latest diagnostics analyzer should select a desktop-diagnostics bundle, not a smoke runtime root");
assert(Array.isArray(summary.findings), "latest diagnostics summary should include findings");
assert(Array.isArray(summary.nextActions) && summary.nextActions.length > 0, "latest diagnostics summary should include next actions");
assert(source.includes("SelectedDiagnostics="), "source metadata should record selected diagnostics");
assert(source.includes("NextActions:"), "source metadata should record next actions");
assert(zh.includes("AI Code Hub 返回诊断中文结论"), "Chinese next-action file should have a readable title");
assert(zh.includes("下一步："), "Chinese next-action file should include next steps");
assert(zh.includes("runtime\\customer-real-use-handoff-latest"), "Chinese next-action file should point to the latest handoff folder");
assert(zh.includes("VERIFY-THIS-PACKAGE-SHA256.cmd"), "Chinese next-action file should tell testers to verify package hash");
assert(zh.includes("COLLECT-DESKTOP-DIAGNOSTICS.cmd"), "Chinese next-action file should tell testers to collect diagnostics");

console.log("PASS latest desktop diagnostics analysis verified");
