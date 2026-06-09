const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const sourcePath = path.join(root, "sidecar-src", "dev-sidecar.js");
const sidecarsDir = path.join(root, "sidecars");
const outputPath = path.join(sidecarsDir, "env-sidecar.exe");
const buildDir = path.join(root, "runtime", "sidecar-sea-build");
const configPath = path.join(buildDir, "sea-config.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  const output = `${result.stdout || ""}${result.stderr || ""}`.trim();
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed:\n${output}`);
  }
  return output;
}

assert(fs.existsSync(sourcePath), "sidecar-src/dev-sidecar.js is missing");
fs.mkdirSync(sidecarsDir, { recursive: true });
fs.mkdirSync(buildDir, { recursive: true });

const help = run(process.execPath, ["--help"]);
assert(help.includes("--build-sea"), "current Node.js does not support --build-sea");

fs.writeFileSync(configPath, `${JSON.stringify({
  main: "sidecar-src/dev-sidecar.js",
  output: "sidecars/env-sidecar.exe",
}, null, 2)}\n`, "utf8");

run(process.execPath, [`--build-sea=${path.relative(root, configPath)}`]);

const stat = fs.statSync(outputPath);
assert(stat.isFile() && stat.size > 0, "sidecars/env-sidecar.exe was not generated");

console.log(`PASS release sidecar generated: ${path.relative(root, outputPath)} (${stat.size} bytes)`);
