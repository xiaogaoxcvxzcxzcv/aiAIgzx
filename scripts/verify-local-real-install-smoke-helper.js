const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const helperPath = path.join(root, "RUN-LOCAL-REAL-INSTALL-SMOKE.cmd");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(fs.existsSync(helperPath), "local real install smoke helper is missing");

const helper = fs.readFileSync(helperPath, "utf8");

assert(helper.includes("run-local-real-install-smoke.js --execute"), "helper should call the controlled local smoke script with --execute");
assert(helper.includes("runtime\\local-real-install-smoke-*"), "helper should tell operators where diagnostics are written");
assert(helper.includes("Press Ctrl+C to cancel"), "helper should provide a cancellation point before mutation");
assert(helper.includes("Possible mutations include"), "helper should warn about real system mutation scope");
assert(helper.includes("Git, Node.js, npm, Claude Code, Codex, PATH"), "helper should name key mutation risks");
assert(!helper.includes("npm install -g"), "helper must not run manual npm install commands");
assert(!helper.includes("setx"), "helper must not modify PATH directly");
assert(!helper.includes("reg add"), "helper must not modify registry directly");
assert(!helper.includes("powershell -Command"), "helper must not hide side effects behind inline PowerShell");
assert(!helper.includes("AI-Toolbox.exe"), "helper should not launch the desktop app directly");

console.log("PASS local real install smoke helper verified");
