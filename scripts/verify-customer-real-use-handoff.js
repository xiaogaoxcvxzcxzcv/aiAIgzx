const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime");
const handoffDir = path.join(runtimeDir, "customer-real-use-handoff-latest");
const packagePattern = /^AI-Code-Hub-customer-real-use-job-retry-fix-(\d{8}-\d{6})\.zip$/i;
const staleHandoffEntryPattern = /^(desktop-diagnostics-|latest-desktop-diagnostics-analysis|vm-smoke-|p0-vm-smoke-|returned-diagnostics|diagnostics-inbox)/i;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex").toUpperCase();
}

function readText(file) {
  return fs.readFileSync(file, "utf8");
}

function readJson(file) {
  return JSON.parse(readText(file));
}

function latestCustomerPackage() {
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

function shaFromSidecar(file) {
  assert(fs.existsSync(file), `sha256 sidecar missing: ${file}`);
  const sha = readText(file).trim().split(/\s+/)[0]?.toUpperCase();
  assert(/^[A-F0-9]{64}$/.test(sha || ""), `invalid sha256 sidecar: ${file}`);
  return sha;
}

assert(fs.existsSync(handoffDir), "latest customer handoff folder missing; run scripts/prepare-customer-real-use-handoff.js");

const handoffEntries = fs.readdirSync(handoffDir, { withFileTypes: true });
const staleEntries = handoffEntries
  .filter((entry) => staleHandoffEntryPattern.test(entry.name))
  .map((entry) => entry.name);
assert(staleEntries.length === 0, `handoff folder contains stale diagnostics/test artifacts: ${staleEntries.join(", ")}; run scripts/prepare-customer-real-use-handoff.js`);

const latest = latestCustomerPackage();
const zipFiles = fs.readdirSync(handoffDir).filter((name) => packagePattern.test(name));
assert(zipFiles.length === 1, `handoff should contain exactly one customer zip, found ${zipFiles.length}`);
assert(zipFiles[0] === latest.name, `handoff zip is not the latest package: expected ${latest.name}, got ${zipFiles[0]}`);
const extractedPackageDir = path.join(handoffDir, latest.name.replace(/\.zip$/i, ""));
assert(!fs.existsSync(extractedPackageDir), "handoff folder should not contain an extracted package directory; testers must extract the zip on the test machine");

const handoffZip = path.join(handoffDir, latest.name);
const handoffShaFile = `${handoffZip}.sha256`;
const hashVerifierPath = path.join(handoffDir, "VERIFY-THIS-PACKAGE-SHA256.cmd");
const expectedSha = shaFromSidecar(latest.shaFile);
const handoffSha = shaFromSidecar(handoffShaFile);
const actualSha = sha256File(handoffZip);

assert(handoffSha === expectedSha, "handoff sha256 sidecar should match latest runtime package sidecar");
assert(actualSha === expectedSha, "handoff zip bytes should match sha256 sidecar");
assert(Buffer.compare(fs.readFileSync(handoffZip), fs.readFileSync(latest.file)) === 0, "handoff zip should be byte-for-byte copied from the latest runtime package");

const info = readJson(path.join(handoffDir, "CURRENT-PACKAGE.json"));
assert(info.mode === "ai-code-hub-customer-real-use-handoff", "CURRENT-PACKAGE.json mode mismatch");
assert(info.packageFile === latest.name, "CURRENT-PACKAGE.json should name the latest package");
assert(info.packageSha256 === expectedSha, "CURRENT-PACKAGE.json should record the latest sha256");
assert(info.rule?.includes("Use only the package copied into this handoff folder"), "CURRENT-PACKAGE.json should forbid stale-package ambiguity");

assert(fs.existsSync(hashVerifierPath), "handoff should include a double-click package hash verifier");
const hashVerifier = readText(hashVerifierPath);
assert(hashVerifier.includes(latest.name), "package hash verifier should bind to the current package");
assert(hashVerifier.includes(expectedSha), "package hash verifier should bind to the current sha256");
assert(hashVerifier.includes("Get-FileHash -Algorithm SHA256"), "package hash verifier should use Windows SHA256 hashing");
assert(hashVerifier.includes("PASS package hash matches"), "package hash verifier should print PASS on a match");
assert(hashVerifier.includes("FAIL package hash mismatch"), "package hash verifier should stop stale/corrupt packages");
assert(!hashVerifier.includes("AI-Toolbox.exe"), "package hash verifier must not launch the app");
assert(!hashVerifier.includes("--execute"), "package hash verifier must not run real install");
assert(!hashVerifier.includes("npm install"), "package hash verifier must not run npm install");

const nextAction = readText(path.join(handoffDir, "NEXT-ACTION.txt"));
const readme = readText(path.join(handoffDir, "README-CUSTOMER-TEST.md"));
const chineseNextActionPath = path.join(handoffDir, "下一步-只测这个包.txt");
assert(fs.existsSync(chineseNextActionPath), "handoff should include a Chinese one-package test checklist");
assert(fs.readFileSync(chineseNextActionPath).subarray(0, 3).equals(Buffer.from([0xEF, 0xBB, 0xBF])), "Chinese checklist should be UTF-8 BOM so Windows Notepad/PowerShell displays it correctly");
const chineseNextAction = readText(chineseNextActionPath);
const asciiChineseChecklistPath = path.join(handoffDir, "READ-ME-FIRST-ZH-CN.txt");
assert(fs.existsSync(asciiChineseChecklistPath), "handoff should include an ASCII-named Chinese checklist alias");
assert(fs.readFileSync(asciiChineseChecklistPath).subarray(0, 3).equals(Buffer.from([0xEF, 0xBB, 0xBF])), "ASCII-named Chinese checklist should be UTF-8 BOM");
const asciiChineseChecklist = readText(asciiChineseChecklistPath);
assert(asciiChineseChecklist === chineseNextAction, "ASCII-named Chinese checklist should match the Chinese-named checklist exactly");
for (const [label, text] of [["NEXT-ACTION", nextAction], ["README", readme], ["CHINESE-NEXT-ACTION", chineseNextAction], ["ASCII-CHINESE-CHECKLIST", asciiChineseChecklist]]) {
  assert(text.includes(latest.name), `${label} should name the current package`);
  assert(text.includes(expectedSha), `${label} should include the current sha256`);
  assert(text.includes("AI-Toolbox.exe"), `${label} should tell the tester how to launch the app`);
  assert(text.includes("VERIFY-THIS-PACKAGE-SHA256.cmd"), `${label} should tell the tester to verify the package hash first`);
  assert(text.includes("COLLECT-DESKTOP-DIAGNOSTICS.cmd"), `${label} should tell the tester how to return diagnostics`);
  assert(text.includes("desktop-diagnostics-*"), `${label} should name the returned diagnostics folder`);
  assert(text.includes("IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd"), `${label} should tell the project-side operator how to import and analyze returned diagnostics`);
}
for (const [label, text] of [["NEXT-ACTION", nextAction], ["README", readme]]) {
  assert(text.includes("environment detection"), `${label} should preserve the environment-first expectation`);
  assert(text.includes("one-click install/repair"), `${label} should preserve the real install test action`);
  assert(text.includes("OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd"), `${label} should tell the project-side operator how to open the diagnostics inbox`);
  assert(text.includes("ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd"), `${label} should tell the project-side operator how to analyze returned diagnostics`);
}
assert(chineseNextAction.includes("第一屏应该是环境检测"), "Chinese checklist should preserve the environment-first expectation");
assert(chineseNextAction.includes("一键安装/修复"), "Chinese checklist should preserve the real install test action");
assert(chineseNextAction.includes("不要从 runtime、桌面、聊天记录或旧文件夹里找其他包"), "Chinese checklist should prevent stale package selection");
assert(asciiChineseChecklist.includes("第一屏应该是环境检测"), "ASCII-named Chinese checklist should preserve the environment-first expectation");
assert(asciiChineseChecklist.includes("一键安装/修复"), "ASCII-named Chinese checklist should preserve the real install test action");
assert(asciiChineseChecklist.includes("不要从 runtime、桌面、聊天记录或旧文件夹里找其他包"), "ASCII-named Chinese checklist should prevent stale package selection");
assert(nextAction.includes("Do not use any package outside this handoff folder"), "NEXT-ACTION should forbid stale packages");
assert(readme.includes("Do not use older runtime packages"), "README should forbid stale runtime packages");

const olderNames = fs.readdirSync(runtimeDir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && packagePattern.test(entry.name) && entry.name !== latest.name)
  .map((entry) => entry.name);
for (const olderName of olderNames) {
  assert(!nextAction.includes(olderName), `NEXT-ACTION should not point at old package ${olderName}`);
  assert(!readme.includes(olderName), `README should not point at old package ${olderName}`);
  assert(!chineseNextAction.includes(olderName), `Chinese checklist should not point at old package ${olderName}`);
  assert(!asciiChineseChecklist.includes(olderName), `ASCII-named Chinese checklist should not point at old package ${olderName}`);
}

console.log(`PASS latest customer real-use handoff verified: ${path.relative(root, handoffDir)}`);
console.log(`PASS package: ${latest.name}`);
console.log(`PASS sha256: ${expectedSha}`);
