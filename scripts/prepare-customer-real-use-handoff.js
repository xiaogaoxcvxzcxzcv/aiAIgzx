const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const handoffDir = path.join(runtimeDir, "customer-real-use-handoff-latest");
const staleHandoffDir = path.join(runtimeDir, "customer-real-use-handoff-stale");
const packagePattern = /^AI-Code-Hub-customer-real-use-job-retry-fix-(\d{8}-\d{6})\.zip$/i;
const staleHandoffEntryPattern = /^(desktop-diagnostics-|latest-desktop-diagnostics-analysis|vm-smoke-|p0-vm-smoke-|returned-diagnostics|diagnostics-inbox)/i;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex").toUpperCase();
}

function latestCustomerPackage() {
  assert(fs.existsSync(runtimeDir), "runtime directory is missing");
  const packages = fs.readdirSync(runtimeDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && packagePattern.test(entry.name))
    .map((entry) => {
      const match = entry.name.match(packagePattern);
      const file = path.join(runtimeDir, entry.name);
      return {
        stamp: match[1],
        name: entry.name,
        file,
        shaFile: `${file}.sha256`,
        mtimeMs: fs.statSync(file).mtimeMs,
      };
    })
    .sort((a, b) => b.stamp.localeCompare(a.stamp) || b.mtimeMs - a.mtimeMs);
  assert(packages.length > 0, "no customer real-use job-retry package found under runtime/");
  return packages[0];
}

function readShaSidecar(file) {
  assert(fs.existsSync(file), `sha256 sidecar missing: ${file}`);
  const sha = fs.readFileSync(file, "utf8").trim().split(/\s+/)[0]?.toUpperCase();
  assert(/^[A-F0-9]{64}$/.test(sha || ""), `sha256 sidecar is invalid: ${file}`);
  return sha;
}

function writeText(file, lines) {
  fs.writeFileSync(file, `${lines.join("\r\n")}\r\n`, "utf8");
}

function writeUtf8BomText(file, lines) {
  fs.writeFileSync(file, `\uFEFF${lines.join("\r\n")}\r\n`, "utf8");
}

function removeIfExists(file) {
  try {
    fs.rmSync(file, { force: true });
  } catch (error) {
    throw new Error(`cannot replace handoff file; close any open window using it and retry: ${file}; ${error.message}`);
  }
}

function removeDirectoryIfExists(dir) {
  if (!fs.existsSync(dir)) return;
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (error) {
    throw new Error(`cannot remove stale extracted handoff directory; close any open window using it and retry: ${dir}; ${error.message}`);
  }
}

function archiveStaleHandoffEntry(entryName) {
  const source = path.join(handoffDir, entryName);
  if (!fs.existsSync(source)) return;
  fs.mkdirSync(staleHandoffDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  let target = path.join(staleHandoffDir, `${stamp}-${entryName}`);
  let suffix = 2;
  while (fs.existsSync(target)) {
    target = path.join(staleHandoffDir, `${stamp}-${suffix}-${entryName}`);
    suffix += 1;
  }
  try {
    fs.renameSync(source, target);
  } catch (error) {
    throw new Error(`cannot archive stale handoff entry; close any open window using it and retry: ${source}; ${error.message}`);
  }
}

function prepareHandoffDir() {
  fs.mkdirSync(handoffDir, { recursive: true });
  for (const entry of fs.readdirSync(handoffDir, { withFileTypes: true })) {
    if (staleHandoffEntryPattern.test(entry.name)) {
      archiveStaleHandoffEntry(entry.name);
      continue;
    }
    if (entry.isDirectory() && packagePattern.test(`${entry.name}.zip`)) {
      removeDirectoryIfExists(path.join(handoffDir, entry.name));
      continue;
    }
    if (!entry.isFile()) continue;
    if (
      packagePattern.test(entry.name) ||
      packagePattern.test(entry.name.replace(/\.sha256$/i, "")) ||
      [
        "CURRENT-PACKAGE.json",
        "NEXT-ACTION.txt",
        "README-CUSTOMER-TEST.md",
        "VERIFY-THIS-PACKAGE-SHA256.cmd",
        "下一步-只测这个包.txt",
        "READ-ME-FIRST-ZH-CN.txt",
      ].includes(entry.name)
    ) {
      removeIfExists(path.join(handoffDir, entry.name));
    }
  }
}

const latest = latestCustomerPackage();
const expectedSha = readShaSidecar(latest.shaFile);
const actualSha = sha256File(latest.file);
assert(actualSha === expectedSha, `latest package sha256 mismatch: expected ${expectedSha}, got ${actualSha}`);

prepareHandoffDir();

const targetZip = path.join(handoffDir, latest.name);
const targetSha = `${targetZip}.sha256`;
fs.copyFileSync(latest.file, targetZip);
fs.copyFileSync(latest.shaFile, targetSha);

const packageInfo = {
  mode: "ai-code-hub-customer-real-use-handoff",
  generatedAt: new Date().toISOString(),
  packageFile: latest.name,
  packageSha256: actualSha,
  sourceZip: path.relative(root, latest.file).replace(/\\/g, "/"),
  handoffDir: path.relative(root, handoffDir).replace(/\\/g, "/"),
  rule: "Use only the package copied into this handoff folder for the next real-machine test.",
};
fs.writeFileSync(path.join(handoffDir, "CURRENT-PACKAGE.json"), `${JSON.stringify(packageInfo, null, 2)}\n`, "utf8");

writeText(path.join(handoffDir, "NEXT-ACTION.txt"), [
  "AI Code Hub latest customer real-use handoff",
  "",
  "Use only this package for the next real-machine/customer-machine test:",
  latest.name,
  "",
  `SHA256: ${actualSha}`,
  "",
  "Steps:",
  "1. Copy this whole handoff folder to the test computer, or copy the zip and its .sha256 file.",
  "2. On the test computer, double-click VERIFY-THIS-PACKAGE-SHA256.cmd and continue only if it prints PASS.",
  "3. Extract the zip to a normal writable folder on the test computer.",
  "4. Double-click AI-Toolbox.exe from the extracted folder.",
  "5. The first screen must be environment detection, not login.",
  "6. Click one-click install/repair and let the real customer flow finish or fail.",
  "7. If anything fails or gets stuck, run COLLECT-DESKTOP-DIAGNOSTICS.cmd from the extracted folder.",
  "8. Send back the generated desktop-diagnostics-* folder.",
  "9. On the project computer, drag the returned folder onto IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd. You can also use OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd, then ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd.",
  "",
  "Do not use any package outside this handoff folder for the next test.",
]);

writeText(path.join(handoffDir, "VERIFY-THIS-PACKAGE-SHA256.cmd"), [
  "@echo off",
  "setlocal",
  "chcp 65001 >nul",
  "cd /d \"%~dp0\"",
  "echo AI Code Hub package SHA256 check",
  "echo.",
  `set "PACKAGE=${latest.name}"`,
  `set "EXPECTED=${actualSha}"`,
  "if not exist \"%PACKAGE%\" (",
  "  echo FAIL package missing: %PACKAGE%",
  "  pause",
  "  exit /b 1",
  ")",
  "for /f \"usebackq tokens=1\" %%H in (`powershell -NoProfile -ExecutionPolicy Bypass -Command \"(Get-FileHash -Algorithm SHA256 -LiteralPath $env:PACKAGE).Hash\"`) do set \"ACTUAL=%%H\"",
  "echo Expected: %EXPECTED%",
  "echo Actual:   %ACTUAL%",
  "if /i \"%ACTUAL%\"==\"%EXPECTED%\" (",
  "  echo.",
  "  echo PASS package hash matches. Continue to extract and test this package.",
  "  pause",
  "  exit /b 0",
  ")",
  "echo.",
  "echo FAIL package hash mismatch. Do not test this package.",
  "pause",
  "exit /b 1",
]);

const chineseChecklistLines = [
  "AI Code Hub 客户机真实测试 - 只测这个包",
  "",
  "这次只测本文件夹里的这个 zip，不要从 runtime、桌面、聊天记录或旧文件夹里找其他包。",
  "",
  `包名：${latest.name}`,
  `SHA256：${actualSha}`,
  "",
  "在另一台测试电脑上这样做：",
  "1. 复制整个 customer-real-use-handoff-latest 文件夹到测试电脑。",
  "2. 在测试电脑上先双击 VERIFY-THIS-PACKAGE-SHA256.cmd，显示 PASS 再继续。",
  "3. 解压上面这个 zip 到一个普通可写目录。",
  "4. 双击解压目录里的 AI-Toolbox.exe。",
  "5. 第一屏应该是环境检测，不应该直接进入登录。",
  "6. 点击一键安装/修复，让它自己安装、失败或卡住。",
  "7. 如果失败、卡住、没安装成功，双击解压目录里的 COLLECT-DESKTOP-DIAGNOSTICS.cmd。",
  "8. 把生成的 desktop-diagnostics-* 文件夹拿回项目电脑。",
  "9. 在项目电脑上，把返回的 desktop-diagnostics-* 文件夹拖到 IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd 上。",
  "",
  "如果你不确定包对不对，只看 SHA256 是否和上面完全一致。",
];
writeUtf8BomText(path.join(handoffDir, "下一步-只测这个包.txt"), chineseChecklistLines);
writeUtf8BomText(path.join(handoffDir, "READ-ME-FIRST-ZH-CN.txt"), chineseChecklistLines);

writeText(path.join(handoffDir, "README-CUSTOMER-TEST.md"), [
  "# AI Code Hub Customer Real-Use Test",
  "",
  "This folder is the fixed latest handoff for the next real-machine test.",
  "",
  "## Current Package",
  "",
  `- Zip: \`${latest.name}\``,
  `- SHA256: \`${actualSha}\``,
  "",
  "Only this package is valid for the next test. Do not use older runtime packages.",
  "",
  "## Test Flow",
  "",
  "1. Copy this folder, or the zip plus its `.sha256` file, to the test computer.",
  "2. On the test computer, double-click `VERIFY-THIS-PACKAGE-SHA256.cmd` and continue only if it prints PASS.",
  "3. Extract the zip.",
  "4. Double-click `AI-Toolbox.exe`.",
  "5. Confirm the first screen is environment detection.",
  "6. Click one-click install/repair.",
  "7. Wait for success, failure, or a stuck state.",
  "8. If it fails or gets stuck, double-click `COLLECT-DESKTOP-DIAGNOSTICS.cmd` in the extracted package.",
  "9. Return the generated `desktop-diagnostics-*` folder.",
  "10. On the project computer, drag the returned folder onto `IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd`. You can also use `OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd`, then `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd`.",
  "",
  "## Expected Evidence",
  "",
  "- Environment detection appears before login.",
  "- Real install/repair progress is visible.",
  "- Failed runs can be retried or diagnosed.",
  "- Diagnostics include `SUMMARY.txt`, `runtime-artifacts.json`, `app.log`, `install-runs`, `command-logs`, and `handler-transactions`.",
  "- Project-side analysis writes `runtime\\latest-desktop-diagnostics-analysis\\LATEST-DESKTOP-DIAGNOSTICS-SUMMARY.json`.",
]);

console.log(`PASS latest customer handoff prepared: ${path.relative(root, handoffDir)}`);
console.log(`PASS package: ${latest.name}`);
console.log(`PASS sha256: ${actualSha}`);
