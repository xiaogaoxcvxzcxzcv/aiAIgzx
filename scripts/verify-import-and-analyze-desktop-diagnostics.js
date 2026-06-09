const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const scriptPath = path.join(root, "scripts", "import-and-analyze-desktop-diagnostics.js");
const cmdPath = path.join(root, "IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd");
const fixtureRoot = path.join(root, "runtime", "import-desktop-diagnostics-fixture");
const inboxDir = path.join(root, "runtime", "latest-desktop-diagnostics-inbox");
const summaryPath = path.join(root, "runtime", "latest-desktop-diagnostics-analysis", "LATEST-DESKTOP-DIAGNOSTICS-SUMMARY.json");
const zhPath = path.join(root, "runtime", "latest-desktop-diagnostics-analysis", "NEXT-ACTION-ZH-CN.txt");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function read(file) {
  return fs.readFileSync(file, "utf8");
}

function writeFixture() {
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
  const diagDir = path.join(fixtureRoot, "returned-parent", "desktop-diagnostics-import-fixture");
  fs.mkdirSync(diagDir, { recursive: true });
  fs.writeFileSync(path.join(diagDir, "SUMMARY.txt"), "fixture import\n", "utf8");
  fs.writeFileSync(path.join(diagDir, "runtime-artifacts.json"), JSON.stringify({
    mode: "sidecar-diagnostics-runtime-artifacts",
    artifacts: [],
  }, null, 2), "utf8");
  fs.writeFileSync(path.join(diagDir, "app.log"), "fixture app log\n", "utf8");
  for (const dirName of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
    fs.mkdirSync(path.join(diagDir, dirName), { recursive: true });
  }
  return { parent: fixtureRoot, diagDir };
}

assert(fs.existsSync(scriptPath), "import-and-analyze-desktop-diagnostics.js missing");
assert(fs.existsSync(cmdPath), "IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd missing");
const script = read(scriptPath);
assert(script.includes("latest-desktop-diagnostics-inbox"), "import script should copy into the fixed diagnostics inbox");
assert(script.includes("discoverDiagnosticsCandidates"), "import script should reuse diagnostics candidate discovery");
assert(script.includes("analyze-latest-desktop-diagnostics.js"), "import script should run the analyzer after import");
assert(script.includes("destination escaped diagnostics inbox"), "import script should guard destination boundaries");
const cmd = read(cmdPath);
assert(cmd.includes("import-and-analyze-desktop-diagnostics.js"), "import cmd should call the Node import script");
assert(cmd.includes("Drag a desktop-diagnostics-* folder"), "import cmd should support drag-and-drop instructions");
assert(cmd.includes("does not launch AI Code Hub"), "import cmd should preserve non-launch safety");
assert(!cmd.includes("AI-Toolbox.exe"), "import cmd must not launch the desktop app");
assert(!cmd.includes("--execute"), "import cmd must not execute real install");

const fixture = writeFixture();
const result = spawnSync(process.execPath, [scriptPath, fixture.parent], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
assert(result.status === 0, "import and analyze should succeed for an explicit parent folder");
assert(result.stdout.includes("PASS imported diagnostics"), "import script should report imported diagnostics");
assert(result.stdout.includes("desktop-diagnostics-import-fixture"), "import script should select the fixture diagnostics");
const importedDirs = fs.readdirSync(inboxDir).filter((name) => name.startsWith("desktop-diagnostics-import-fixture"));
assert(importedDirs.length > 0, "import script should copy the diagnostics bundle into the inbox");
assert(fs.existsSync(summaryPath), "import script should run analyzer and write latest summary");
assert(fs.existsSync(zhPath), "import script should run analyzer and write Chinese next-action file");
const summary = JSON.parse(read(summaryPath));
assert(summary.diagnosticsDir.includes("desktop-diagnostics-import-fixture"), "latest summary should point at imported diagnostics");
const zh = read(zhPath);
assert(zh.includes("AI Code Hub 返回诊断中文结论"), "Chinese next-action file should be readable after import");
assert(zh.includes("下一步："), "Chinese next-action file should include next steps after import");

fs.rmSync(fixtureRoot, { recursive: true, force: true });
for (const dirName of importedDirs) {
  fs.rmSync(path.join(inboxDir, dirName), { recursive: true, force: true });
}

console.log("PASS import and analyze desktop diagnostics verified");
