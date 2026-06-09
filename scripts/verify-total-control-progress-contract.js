const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const totalControlPath = path.join(root, "docs", "total-control-goal-prompt-v4.md");
const activeGoalPath = path.join(root, "docs", "current-active-goal.md");
const manifestPath = path.join(root, "env", "manifest.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function read(file) {
  return fs.readFileSync(file, "utf8");
}

const totalControl = read(totalControlPath);
const activeGoal = read(activeGoalPath);
const manifest = JSON.parse(read(manifestPath));

for (const [label, text] of [
  ["total-control prompt", totalControl],
  ["current active goal", activeGoal],
]) {
  assert(text.includes("你的第一目标是用你的所有资源推进任务，管理任务方向，并且尽快按要求完成任务"), `${label} should keep the user's first objective wording`);
  assert(text.includes("真正目标") || text.includes("真正任务"), `${label} should define the real goal beyond a single package or VM test`);
  assert(text.includes("AI Code Hub 桌面端 P0"), `${label} should bind the goal to AI Code Hub desktop P0`);
  assert(text.includes("环境检测"), `${label} should preserve environment-first product direction`);
  assert(text.includes("一键安装/修复"), `${label} should preserve one-click install/repair`);
  assert(text.includes("国内源优先"), `${label} should preserve domestic source priority`);
  assert(text.includes("环境未通过前不能进入登录"), `${label} should preserve the login gate`);
  assert(text.includes("干净 VM / 另一台真实客户机"), `${label} should require final clean-machine evidence`);
  assert(text.includes("当前最新客户包 `20260609-201137`") || text.includes("当前客户包 `20260609-201137`"), `${label} should treat 201137 as the current handoff, not the whole goal`);
  assert(text.includes("不是最终目标本身") || text.includes("不是目标本身"), `${label} should not reduce the goal to the package number`);
  assert(text.includes("AI Code Hub 测试端"), `${label} should require the desktop test entry`);
  assert(text.includes("INSTALL-DESKTOP-TEST-ENTRY.cmd"), `${label} should name the desktop test entry updater`);
  assert(text.includes("自定义图标"), `${label} should require a non-default shortcut icon`);
  assert(text.includes("Claude Desktop / Claude Code Desktop"), `${label} should include the requested Claude GUI desktop app`);
  assert(text.includes("Codex Desktop App"), `${label} should include the requested Codex GUI desktop app`);
  assert(text.includes("近期 GUI 桌面端 APP 纳入目标"), `${label} should make the GUI apps part of the pursuit goal`);
  assert(text.includes("不阻塞 P0 登录门禁"), `${label} should keep GUI apps out of the P0 required gate for now`);
  assert(text.includes("没有稳定 Windows 安装器 URL、checksum、静默安装参数前，不做自动安装"), `${label} should require official install contracts before automation`);
  assert(text.includes("code.claude.com/docs/en/desktop"), `${label} should record the official Claude Code Desktop tracking URL`);
  assert(text.includes("claude.ai/download"), `${label} should record the official Claude Desktop download URL`);
  assert(text.includes("openai.com/codex"), `${label} should record the official Codex app URL`);
  assert(text.includes("developers.openai.com/codex"), `${label} should record the official Codex docs URL`);
  assert(text.includes("不能只看代码") || text.includes("如果本轮只产生状态文字"), `${label} should forbid status-only work`);
  assert(text.includes("禁止把“只看代码、写状态、原地等用户、原地等 Git、原地等 VM”当作默认工作方式"), `${label} should reject status-loop work`);
  assert(text.includes("用户临时要求“只看代码”“不要改某个参考目录”时，只在该次临时任务内生效"), `${label} should reject persistent look-only work`);
  assert(text.includes("明确本轮对话派发数量：0 个、1 个、2 到 4 个") || text.includes("本轮派发 0 个对话"), `${label} should require explicit helper conversation count`);
  assert(text.includes("不能只说“需要 VM”"), `${label} should enforce VM handoff progress`);
  assert(text.includes("Do not create parent-directory helper conversations") || text.includes("不要创建到 projectless、桌面父目录或任何旧项目目录"), `${label} should enforce saved-project scoping`);
  assert(text.includes("C:\\Users\\MSI\\Desktop\\aiAIgzx"), `${label} should pin the canonical project directory`);
}

const claudeDesktop = manifest.items.find((item) => item.id === "claude-desktop");
const codexDesktop = manifest.items.find((item) => item.id === "codex-desktop");

assert(claudeDesktop, "manifest should include claude-desktop");
assert(codexDesktop, "manifest should include codex-desktop");
assert(claudeDesktop.required === false, "claude-desktop should be recommended, not P0 required");
assert(codexDesktop.required === false, "codex-desktop should be recommended, not P0 required");
assert(claudeDesktop.importance === "recommended", "claude-desktop importance should be recommended");
assert(codexDesktop.importance === "recommended", "codex-desktop importance should be recommended");

const requiredIds = manifest.items
  .filter((item) => item.required !== false)
  .map((item) => item.id);
for (const id of ["webview2", "git", "python", "node", "npm", "claude", "codex"]) {
  assert(requiredIds.includes(id), `manifest P0 required ids should include ${id}`);
}
assert(!requiredIds.includes("claude-desktop"), "claude-desktop must not block P0 yet");
assert(!requiredIds.includes("codex-desktop"), "codex-desktop must not block P0 yet");

console.log("PASS total-control progress contract verified");


