const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { discoverDiagnosticsCandidates } = require("./analyze-latest-desktop-diagnostics");

const root = path.resolve(__dirname, "..");
const inboxDir = path.join(root, "runtime", "latest-desktop-diagnostics-inbox");
const analyzerPath = path.join(root, "scripts", "analyze-latest-desktop-diagnostics.js");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function safeStamp() {
  const now = new Date();
  const pad = (value, size = 2) => String(value).padStart(size, "0");
  return [
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${pad(now.getMilliseconds(), 3)}`,
  ].join("-");
}

function copyDirectory(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(from, to);
    } else if (entry.isFile()) {
      fs.copyFileSync(from, to);
    }
  }
}

function uniqueDestination(baseName) {
  let candidate = path.join(inboxDir, baseName);
  if (!fs.existsSync(candidate)) return candidate;
  candidate = path.join(inboxDir, `${baseName}-imported-${safeStamp()}`);
  let suffix = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(inboxDir, `${baseName}-imported-${safeStamp()}-${suffix}`);
    suffix += 1;
  }
  return candidate;
}

function importDiagnostics(sourceArg) {
  const sourceRoot = path.resolve(sourceArg);
  assert(fs.existsSync(sourceRoot), `source path does not exist: ${sourceRoot}`);
  assert(fs.statSync(sourceRoot).isDirectory(), `source path is not a directory: ${sourceRoot}`);
  const beforeArgv = process.argv;
  try {
    process.argv = [process.argv[0], process.argv[1], sourceRoot];
    const candidates = discoverDiagnosticsCandidates();
    assert(candidates.length > 0, `no desktop-diagnostics-* folder found under: ${sourceRoot}`);
    const selected = candidates[0].dir;
    fs.mkdirSync(inboxDir, { recursive: true });
    const dest = uniqueDestination(path.basename(selected));
    assert(path.resolve(dest).startsWith(path.resolve(inboxDir) + path.sep), "destination escaped diagnostics inbox");
    copyDirectory(selected, dest);
    return { sourceRoot, selected, dest };
  } finally {
    process.argv = beforeArgv;
  }
}

function runAnalyzer(dest) {
  const result = spawnSync(process.execPath, [analyzerPath, dest], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert(result.status === 0, "analyze-latest-desktop-diagnostics.js failed after import");
}

function main() {
  const sourceArg = process.argv[2];
  assert(sourceArg, "usage: node scripts/import-and-analyze-desktop-diagnostics.js <returned-diagnostics-or-parent-folder>");
  const imported = importDiagnostics(sourceArg);
  console.log(`PASS imported diagnostics: ${path.relative(root, imported.dest)}`);
  console.log(`INFO source: ${imported.selected}`);
  runAnalyzer(imported.dest);
}

if (require.main === module) {
  main();
}

module.exports = {
  importDiagnostics,
  uniqueDestination,
};
