const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const canonicalRoot = "C:\\Users\\MSI\\Desktop\\aiAIgzx";
const desktopShortcut = "C:\\Users\\MSI\\Desktop\\AI Code Hub 测试端.lnk";
const desktopTestExe = path.join(root, "runtime", "desktop-test-entry", "app", "AI-Toolbox.exe");

const activeExtensions = new Set([
  ".cmd",
  ".css",
  ".go",
  ".html",
  ".js",
  ".json",
  ".md",
  ".ps1",
  ".txt",
]);

const forbiddenActivePatterns = [
  "C:\\Users\\MSI\\Desktop\\AIgjx\\ai-code-hub-clean",
  "AIgjx\\ai-code-hub-clean",
  "AIgjx/ai-code-hub-clean",
  "ai-code-hub-clean",
];

const oldReferencePatterns = [
  "C:\\Users\\MSI\\Desktop\\AIgjx\\ai-workbench",
];

const allowedOldReferenceFiles = new Set([
  "AGENTS.txt",
  "README.txt",
  path.join("docs", "project-boundary.md"),
  path.join("docs", "ai-development-map.txt"),
  path.join("docs", "development-progress.md"),
  path.join("docs", "development-progress.txt"),
  path.join("scripts", "verify-project-boundary.js"),
]);

const allowedForbiddenPatternFiles = new Set([
  path.join("docs", "project-boundary.md"),
  path.join("scripts", "verify-project-boundary.js"),
]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const relative = path.relative(root, fullPath);
    if (entry.isDirectory()) {
      if ([".git", "runtime", "build", "node_modules"].includes(entry.name)) continue;
      walk(fullPath, files);
    } else if (activeExtensions.has(path.extname(entry.name).toLowerCase())) {
      files.push({ fullPath, relative });
    }
  }
  return files;
}

function readText(file) {
  return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
}

const files = walk(root);
const violations = [];

for (const file of files) {
  const text = readText(file.fullPath);
  for (const pattern of forbiddenActivePatterns) {
    if (text.includes(pattern) && !allowedForbiddenPatternFiles.has(file.relative)) {
      violations.push(`${file.relative}: forbidden active path/name pattern: ${pattern}`);
    }
  }
  for (const pattern of oldReferencePatterns) {
    if (text.includes(pattern) && !allowedOldReferenceFiles.has(file.relative)) {
      violations.push(`${file.relative}: old external reference must be generic or moved to historical notes: ${pattern}`);
    }
  }
}

assert(violations.length === 0, `Project boundary violations:\n${violations.join("\n")}`);

const agents = readText(path.join(root, "AGENTS.md"));
const projectControl = readText(path.join(root, "PROJECT_CONTROL.md"));
const activeGoal = readText(path.join(root, "docs", "current-active-goal.md"));
const boundary = readText(path.join(root, "docs", "project-boundary.md"));
const framework = readText(path.join(root, "docs", "project-framework.md"));

for (const [label, text] of [
  ["AGENTS.md", agents],
  ["PROJECT_CONTROL.md", projectControl],
  ["current-active-goal.md", activeGoal],
  ["project-boundary.md", boundary],
  ["project-framework.md", framework],
]) {
  assert(text.includes(canonicalRoot), `${label} should pin the canonical project root`);
  assert(text.includes("projectless") || text.includes("旧项目目录") || text.includes("previous"), `${label} should guard against wrong work roots`);
}

assert(framework.includes("环境优先") && framework.includes("一键安装/修复"), "project framework should preserve the current product direction");
assert(framework.includes("当前下一阶段不是重新讨论方向"), "project framework should prevent direction reset");

if (fs.existsSync(desktopShortcut)) {
  assert(fs.existsSync(desktopTestExe), "desktop shortcut exists but project test exe is missing");
}

console.log("PASS project boundary verified");
