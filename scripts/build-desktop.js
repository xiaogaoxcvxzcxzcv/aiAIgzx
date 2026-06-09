const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const runtimeModulePath = path.join(runtimeDir, "go.mod");
const goCache = path.join(root, ".gocache");
const existingRuntimeGoModCache = path.join(runtimeDir, "go-mod-cache");
const goModCache = fs.existsSync(existingRuntimeGoModCache)
  ? existingRuntimeGoModCache
  : path.join(root, ".gomodcache");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function ensureRuntimeModuleBoundary() {
  if (!fs.existsSync(runtimeDir)) return;
  if (!fs.existsSync(runtimeModulePath)) {
    fs.writeFileSync(runtimeModulePath, "module aiAIgzx-runtime\n\ngo 1.22\n", "utf8");
  }
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    env: {
      ...process.env,
      GOCACHE: goCache,
      GOMODCACHE: goModCache,
      GOPROXY: process.env.GOPROXY || "https://goproxy.cn,direct",
      GOSUMDB: process.env.GOSUMDB || "sum.golang.google.cn",
      GOTELEMETRY: "off",
    },
  });
  const output = `${result.stdout || ""}${result.stderr || ""}`.trim();
  if (output) process.stdout.write(`${output}\n`);
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with exit ${result.status}`);
  }
}

function copyFile(relativeSource, relativeTarget) {
  const source = path.join(root, relativeSource);
  const target = path.join(root, relativeTarget);
  assert(fs.existsSync(source), `${relativeSource} is missing`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

function syncReleaseRuntimeFiles() {
  copyFile("env/manifest.json", "build/bin/env/manifest.json");
  copyFile("sidecars/env-sidecar.exe", "build/bin/sidecars/env-sidecar.exe");
}

ensureRuntimeModuleBoundary();
fs.mkdirSync(goCache, { recursive: true });
fs.mkdirSync(goModCache, { recursive: true });

run("wails", ["build"]);
syncReleaseRuntimeFiles();

const buildExe = path.join(root, "build", "bin", "AI-Toolbox.exe");
assert(fs.existsSync(buildExe), "build/bin/AI-Toolbox.exe was not generated");
assert(fs.existsSync(path.join(root, "build", "bin", "env", "manifest.json")), "build/bin/env/manifest.json was not copied");
assert(fs.existsSync(path.join(root, "build", "bin", "sidecars", "env-sidecar.exe")), "build/bin/sidecars/env-sidecar.exe was not copied");
console.log(`PASS desktop app generated: ${path.relative(root, buildExe)}`);
console.log("PASS desktop release runtime files copied: build/bin/env/manifest.json, build/bin/sidecars/env-sidecar.exe");

