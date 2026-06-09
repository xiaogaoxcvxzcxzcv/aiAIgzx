const http = require("node:http");
const path = require("node:path");
const fs = require("node:fs/promises");
const { spawn } = require("node:child_process");
const { buildDownloadCachePlan, buildHttpDownloadRequestPlan, buildInstallerSpawnExecutionPlan, buildInstallPreflight, buildLaunchableToolTerminalInvocation, buildRealInstallExecutionPlan, buildSpawnInvocation, commandsForItem, compareVersions, createDevSidecar, detectTimeoutForItem, downloadInstallerToCache, expandTargetIdsWithDependencies, installerCommandForOperation, isPathInside, parseVersion, prepareAndVerifyCachedInstaller, resolveWindowsCommand, runFixtureInstallPipeline, runInstallerSpawnFixture, safeFileNameForDownload, startDevSidecarFromCli, summarizeCheckResults, validateManifestDependencies, validateManifestForRealInstall, versionRequirementStatus, webView2RegistryQueries } = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime", "verify-sidecar");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function requiredManifestItems(manifest) {
  return (manifest.items || []).filter((item) => item.required !== false);
}

async function requestJson(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  const payload = await response.json();
  assert(response.ok, `${pathname} returned ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function requestStatus(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  return { status: response.status, payload };
}

function spawnOutput(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, options);
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("error", (error) => {
      resolve({ ok: false, error: error.message, output });
    });
    child.on("close", (code) => {
      resolve({ ok: code === 0, code, output: output.trim() });
    });
  });
}

async function requestCorsPreflight(baseUrl, pathname) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: "OPTIONS",
    headers: {
      origin: "wails://wails.localhost",
      "access-control-request-method": "GET",
      "access-control-request-headers": "x-ai-toolbox-token,content-type",
    },
  });
  return {
    status: response.status,
    allowOrigin: response.headers.get("access-control-allow-origin") || "",
    allowMethods: response.headers.get("access-control-allow-methods") || "",
    allowHeaders: response.headers.get("access-control-allow-headers") || "",
  };
}

async function waitForJob(baseUrl, jobId, token = "") {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const payload = await requestJson(baseUrl, `/api/env/jobs/${jobId}`, {
      headers: token ? { "x-ai-toolbox-token": token } : {},
    });
    if (payload.job.status !== "queued" && payload.job.status !== "running") {
      return payload.job;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`job ${jobId} did not finish in time`);
}

function createLocalFixtureServer(routes = {}) {
  const server = http.createServer((request, response) => {
    const route = routes[request.url] || routes["*"];
    if (!route) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("not found");
      return;
    }
    if (route.redirect) {
      response.writeHead(route.statusCode || 302, { location: route.redirect });
      response.end();
      return;
    }
    response.writeHead(route.statusCode || 200, {
      "content-type": route.contentType || "application/octet-stream",
    });
    response.end(route.body || "");
  });

  return new Promise((resolveServer) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolveServer({
        baseUrl: `http://127.0.0.1:${address.port}`,
        close: () => new Promise((resolveClose) => server.close(resolveClose)),
      });
    });
  });
}

async function verifySidecarCliEntrypoint() {
  assert(typeof startDevSidecarFromCli === "function", "sidecar should export CLI start helper");
  const cliRuntimeDir = path.join(runtimeDir, "cli-entrypoint");
  const cliManifestPath = path.join(root, "env", "manifest.json");
  const token = "verify-cli-token";
  await fs.rm(cliRuntimeDir, { recursive: true, force: true });
  await fs.mkdir(cliRuntimeDir, { recursive: true });

  const child = spawn(process.execPath, [path.join(root, "sidecar-src", "dev-sidecar.js")], {
    cwd: root,
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: "0",
      AI_TOOLBOX_APP_ROOT: root,
      AI_TOOLBOX_MANIFEST_PATH: cliManifestPath,
      AI_TOOLBOX_SIDECAR_TOKEN: token,
      AI_TOOLBOX_RUNTIME_DIR: cliRuntimeDir,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  try {
    const startup = await new Promise((resolveStartup, rejectStartup) => {
      const timeout = setTimeout(() => {
        rejectStartup(new Error(`sidecar CLI did not announce startup. stderr=${stderr}`));
      }, 5000);
      child.once("exit", (code) => {
        clearTimeout(timeout);
        rejectStartup(new Error(`sidecar CLI exited early with code ${code}. stderr=${stderr}`));
      });
      child.stdout.on("data", () => {
        const lines = stdout.split(/\r?\n/).filter(Boolean);
        const lastJsonLine = [...lines].reverse().find((line) => line.trim().startsWith("{"));
        if (!lastJsonLine) return;
        try {
          const payload = JSON.parse(lastJsonLine);
          if (payload?.baseUrl) {
            clearTimeout(timeout);
            resolveStartup(payload);
          }
        } catch {
          // Keep waiting until a full JSON line arrives.
        }
      });
    });

    assert(startup.ok === true, "sidecar CLI should announce ok startup");
    assert(startup.service === "env-sidecar-dev", "sidecar CLI should announce env-sidecar-dev service");
    assert(startup.realInstallEnabled === true, "sidecar CLI startup line should reflect manifest real install enablement");
    assert(startup.tokenRequired === true, "sidecar CLI should require token when token env is provided");
    assert(startup.manifestPath === cliManifestPath, "sidecar CLI should honor manifest path env");
    assert(startup.runtimeDir === cliRuntimeDir, "sidecar CLI should honor runtime dir env");
    const health = await requestJson(startup.baseUrl, "/health");
    assert(health.ok === true, "sidecar CLI health should be ok");
    assert(health.manifestReady === true, "sidecar CLI health should require manifest readiness");
    assert(health.manifestPath === cliManifestPath, "sidecar CLI health should expose manifest path");
    assert(health.manifestItemCount === 9, "sidecar CLI health should expose manifest item count including optional desktop apps");
    assert(health.realInstallEnabled === true, "sidecar CLI health should reflect manifest real install enablement");
    assert(health.installCapabilities?.defaultMode === "dry-run", "sidecar CLI health should expose dry-run as default install mode");
    assert(health.installCapabilities?.downloadOnly?.enabled === false, "sidecar CLI health should keep download-only disabled by default");
    assert(health.installCapabilities?.installerExecution?.realExecutor?.canRunInstaller === false, "sidecar CLI health should block real installer execution");
    assert(health.installCapabilities?.installerExecution?.fixtureExecutor?.fixtureOnly === true, "sidecar CLI health should expose fixture-only installer execution");
    assert(health.installCapabilities?.installerExecution?.stageDecisionPolicy?.examples?.some((example) => example.action === "try-fallback-source"), "sidecar CLI health should expose installer stage decision policy");
    assert(health.installCapabilities?.authorizationTicket?.mode === "real-install-authorization-ticket", "sidecar CLI health should expose real install authorization ticket");
    assert(health.installCapabilities?.authorizationTicket?.issued === false, "sidecar CLI health authorization ticket should not be issued by default");
    assert(health.installCapabilities?.npmExecution?.realNpm?.canRunNpmInstall === false, "sidecar CLI health should block real npm global install execution");
    assert(health.installCapabilities?.npmExecution?.realNpm?.canUseRegistryNetwork === false, "sidecar CLI health should block real npm registry network");
    assert(health.installCapabilities?.npmExecution?.fixtureNpm?.fixtureOnly === true, "sidecar CLI health should expose fixture-only npm execution");
    assert(health.installCapabilities?.pathRepair?.realPathRepair?.canWriteUserPath === false, "sidecar CLI health should block real user PATH writes");
    assert(health.installCapabilities?.pathRepair?.fixturePathRepair?.fixtureOnly === true, "sidecar CLI health should expose fixture-only PATH repair");
    assert(health.installCapabilities?.transactionLogging?.realTransactionLogging?.canWriteInstallLogs === true, "sidecar CLI health should expose guarded real install log writes");
    assert(health.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.fixtureOnly === true, "sidecar CLI health should expose fixture-only transaction logging");
    assert(health.installCapabilities?.executorDispatch?.mode === "real-install-executor-dispatch-plan", "sidecar CLI health should expose executor dispatch planning");
    assert(health.installCapabilities?.executorDispatch?.canDispatch === false, "sidecar CLI health executor dispatch should fail closed");
    assert(health.installCapabilities?.executorDispatch?.requiredHandlers?.includes("runSilentInstallerHandler"), "sidecar CLI health should name future installer handler");
    assert(health.installCapabilities?.executorDispatch?.requiredHandlers?.includes("runNpmGlobalInstallHandler"), "sidecar CLI health should name future npm handler");
    assert(health.installCapabilities?.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "sidecar CLI health should expose executor handler registry");
    assert(health.installCapabilities?.executorHandlerRegistry?.missingRegisteredStages?.length === 0, "sidecar CLI health handler registry should cover every stage");
    assert(health.installCapabilities?.executorRuntime?.mode === "real-install-executor-runtime-plan", "sidecar CLI health should expose executor runtime skeleton");
    assert(health.installCapabilities?.executorRuntime?.willExecute === false, "sidecar CLI health executor runtime should not execute");
    assert(health.installCapabilities?.realInstall?.enabled === false, "sidecar CLI health should keep real install disabled");
    assert(health.installCapabilities && health.installCapabilities.defaultMode === "dry-run", "sidecar CLI health should expose install capabilities");
    const preflight = await requestCorsPreflight(startup.baseUrl, "/api/env/manifest");
    assert(preflight.status === 204, "sidecar CLI should answer CORS preflight with 204");
    assert(preflight.allowOrigin === "*", "sidecar CLI should allow desktop WebView origins");
    assert(preflight.allowMethods.includes("GET") && preflight.allowMethods.includes("POST") && preflight.allowMethods.includes("OPTIONS"), "sidecar CLI CORS should allow GET/POST/OPTIONS");
    assert(preflight.allowHeaders.toLowerCase().includes("x-ai-toolbox-token"), "sidecar CLI CORS should allow x-ai-toolbox-token");
    const manifest = await requestJson(startup.baseUrl, "/api/env/manifest");
    assert(manifest.manifest.items.length === 9, "sidecar CLI should load manifest from explicit env path");
    assert(requiredManifestItems(manifest.manifest).length === 7, "sidecar CLI manifest should keep 7 required P0 items");
    const logs = await requestJson(startup.baseUrl, "/api/logs/latest", {
      headers: { "x-ai-toolbox-token": token },
    });
    assert(logs.logs.some((entry) => entry.message === "env-sidecar-dev 已启动"), "sidecar CLI should record startup log");
    const logStat = await fs.stat(path.join(cliRuntimeDir, "app.log"));
    assert(logStat.isFile(), "sidecar CLI should write app.log in runtime dir");
  } finally {
    if (!child.killed) child.kill();
    await new Promise((resolve) => {
      child.once("exit", resolve);
      setTimeout(resolve, 1000);
    });
    await fs.rm(cliRuntimeDir, { recursive: true, force: true });
  }
}

async function main() {
  const commandShimDir = path.join(runtimeDir, "command shims");
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(commandShimDir, { recursive: true });
  await fs.writeFile(path.join(commandShimDir, "npm.cmd"), "@echo off\r\necho 11.13.0\r\n", "utf8");
  const originalPath = process.env.PATH;
  const originalPathExt = process.env.PATHEXT;
  const originalComSpec = process.env.ComSpec;
  const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform");
  try {
    process.env.PATH = commandShimDir;
    process.env.PATHEXT = ".CMD;.EXE";
    process.env.ComSpec = "C:\\Windows\\System32\\cmd.exe";
    Object.defineProperty(process, "platform", { value: "win32" });
    const resolvedNpm = resolveWindowsCommand("npm");
    assert(resolvedNpm.endsWith("npm.cmd"), "Windows command resolver should prefer npm.cmd shim");
    const invocation = buildSpawnInvocation("npm", ["--version"]);
    assert(invocation.command.endsWith("cmd.exe"), "Windows .cmd shim should be launched through cmd.exe");
    assert(invocation.args.slice(0, 2).join(" ") === "/d /c", "cmd.exe invocation should use non-interactive flags");
    assert(invocation.args[2].includes("call") && invocation.args[2].includes("npm.cmd") && invocation.args[2].includes("--version"), "cmd.exe invocation should call shim path with args");
    assert(invocation.windowsVerbatimArguments === true, "Windows .cmd shim should use verbatim cmd.exe arguments so quoted paths with spaces are not double-escaped");
    const claudeLaunch = buildLaunchableToolTerminalInvocation("claude", {
      platform: "win32",
      comSpec: "C:\\Windows\\System32\\cmd.exe",
      userHome: root,
    });
    assert(claudeLaunch.allowed === true, "Claude should be a guarded launchable tool");
    assert(claudeLaunch.command.endsWith("cmd.exe"), "Claude launch should use a real Windows cmd terminal");
    assert(claudeLaunch.args.includes("start") && claudeLaunch.args.includes("claude"), "Claude launch should open a terminal running claude");
    assert(claudeLaunch.preflight.args.join(" ").includes("claude --version"), "Claude launch should preflight with claude --version");
    const rejectedLaunch = buildLaunchableToolTerminalInvocation("powershell", { platform: "win32" });
    assert(rejectedLaunch.allowed === false && rejectedLaunch.error === "unsupported-tool", "tool launch should reject non-whitelisted commands");
    const shimRun = await spawnOutput(invocation.command, invocation.args, {
      shell: false,
      windowsHide: true,
      windowsVerbatimArguments: invocation.windowsVerbatimArguments === true,
    });
    assert(shimRun.ok === true && shimRun.output.includes("11.13.0"), "Windows .cmd shim with spaces in its path should execute through cmd.exe");
  } finally {
    process.env.PATH = originalPath;
    process.env.PATHEXT = originalPathExt;
    process.env.ComSpec = originalComSpec;
    Object.defineProperty(process, "platform", originalPlatform);
  }

  assert(JSON.stringify(parseVersion("v20.11.1")) === "[20,11,1]", "parseVersion should parse semver numbers");
  assert(compareVersions("20.0.0", "20.0.0") === 0, "same versions should compare equal");
  assert(compareVersions("20.1.0", "20.0.9") === 1, "newer version should compare higher");
  assert(compareVersions("18.19.0", "20.0.0") === -1, "older version should compare lower");
  assert(versionRequirementStatus({ name: "Node.js", minimumVersion: "20.0.0" }, "18.19.0").reason === "version-too-low", "low version should require repair");
  assert(versionRequirementStatus({ name: "Node.js", minimumVersion: "20.0.0" }, "20.0.0").ok === true, "minimum version should pass");
  assert(versionRequirementStatus({ name: "Node.js", minimumVersion: "20.0.0" }, "").reason === "version-not-detected", "missing version should require confirmation");
  assert(summarizeCheckResults([{ id: "node", state: "passed" }]).ready === true, "all passed check summary should be ready");
  assert(summarizeCheckResults([{ id: "node", state: "install" }]).ready === false, "missing item should block check summary");
  assert(summarizeCheckResults([{ id: "node", state: "repair" }]).blockingIds.includes("node"), "repair item should appear in check summary blockers");
  assert(detectTimeoutForItem({ detect: { timeoutMs: 5000 } }, { detectTimeoutMs: 12000 }) === 5000, "item detect timeout should win");
  assert(detectTimeoutForItem({ detect: {} }, { detectTimeoutMs: 9000 }) === 9000, "manifest default detect timeout should be used");
  assert(detectTimeoutForItem({ detect: { timeoutMs: -1 } }, { detectTimeoutMs: 0 }) === 12000, "invalid detect timeout should fall back safely");
  const fallbackCommands = commandsForItem({ detect: { commands: ["python --version", "py -3 --version"] } });
  assert(fallbackCommands.length === 2, "detect.commands should expose multiple command attempts");
  assert(fallbackCommands[1].command === "py" && fallbackCommands[1].args.join(" ") === "-3 --version", "Python launcher fallback should split into command and args");
  const webView2Queries = webView2RegistryQueries().map(([, args]) => args.join(" "));
  assert(webView2Queries.some((query) => query.includes("{F1E7D36B-991A-4358-88B1-5B6EBEC8A3F1}")), "WebView2 detection should check the Runtime GUID");
  assert(webView2Queries.some((query) => query.includes("HKCU\\Software\\Microsoft\\EdgeUpdate")), "WebView2 detection should check HKCU EdgeUpdate");
  assert(webView2Queries.some((query) => query.includes("HKLM\\Software\\Microsoft\\EdgeUpdate")), "WebView2 detection should check HKLM EdgeUpdate");
  assert(webView2Queries.some((query) => query.includes("WOW6432Node")), "WebView2 detection should check 32-bit registry view");
  assert(webView2Queries.some((query) => query.includes("ClientState")), "WebView2 detection should check ClientState");
  assert(webView2Queries.some((query) => query.includes("Clients")), "WebView2 detection should check Clients");

  await verifySidecarCliEntrypoint();

  const token = "verify-sidecar-token";
  await fs.rm(runtimeDir, { recursive: true, force: true });
  const sidecar = createDevSidecar({
    root,
    host: "127.0.0.1",
    port: 0,
    serveStatic: true,
    token,
    runtimeDir,
  });

  await new Promise((resolve) => {
    sidecar.server.listen(0, "127.0.0.1", resolve);
  });

  const address = sidecar.server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const health = await requestJson(baseUrl, "/health");
    assert(health.ok === true, "health should be ok");
    assert(health.manifestReady === true, "health should report manifest readiness");
    assert(health.manifestItemCount === 9, "health should report manifest item count including optional desktop apps");
    assert(health.realInstallEnabled === true, "health should reflect manifest real install enablement");
    assert(health.tokenRequired === true, "token should be required in verification mode");
    assert(health.installCapabilities?.mode === "install-capabilities", "health should expose install capability contract");
    assert(health.installCapabilities?.defaultMode === "dry-run", "health should keep dry-run as the default install mode");
    assert(health.installCapabilities?.downloadOnly?.implemented === true, "health should expose download-only implementation status");
    assert(health.installCapabilities?.downloadOnly?.enabled === false, "health should keep download-only disabled by default");
    assert(health.installCapabilities?.downloadOnly?.requiresExplicitDownloadEnabled === true, "health should require explicit download enablement");
    assert(health.installCapabilities?.downloadOnly?.externalNetworkEnabled === false, "health should keep external network disabled for download-only");
    assert(health.installCapabilities?.installerExecution?.mode === "installer-execution-contract", "health should expose installer execution contract");
    assert(health.installCapabilities?.installerExecution?.realExecutor?.implemented === true, "health should expose implemented real installer executor");
    assert(health.installCapabilities?.installerExecution?.realExecutor?.blocker === "real-executor-requires-desktop-one-click-runner", "health should require desktop one-click runner for real installer execution");
    assert(health.installCapabilities?.installerExecution?.realExecutor?.canRunInstaller === false, "health should block real installers");
    assert(health.installCapabilities?.installerExecution?.fixtureExecutor?.enabledByDefault === false, "health should keep fixture installer execution disabled by default");
    assert(health.installCapabilities?.installerExecution?.fixtureExecutor?.fixtureOnly === true, "health should mark fixture installer execution as fixture-only");
    assert(health.installCapabilities?.installerExecution?.stageDecisionPolicy?.examples?.some((example) => example.exitCode === 1602 && example.action === "stop-user-cancelled"), "health should expose user-cancelled installer stop policy");
    assert(health.installCapabilities?.stageDecisionPolicy?.decisions?.some((decision) => decision.action === "continue-to-verify-and-record-reboot"), "health should expose canonical stage decision plan");
    assert(health.installCapabilities?.authorizationTicket?.mode === "real-install-authorization-ticket", "health should expose real install authorization ticket");
    assert(health.installCapabilities?.authorizationTicket?.issued === false, "health authorization ticket should not be issued by default");
    assert(health.installCapabilities?.authorizationTicket?.willExecute === false, "health authorization ticket must be non-executing");
    assert(health.installCapabilities?.npmExecution?.mode === "npm-execution-contract", "health should expose npm execution contract");
    assert(health.installCapabilities?.npmExecution?.realNpm?.implemented === true, "health should expose implemented real npm executor");
    assert(health.installCapabilities?.npmExecution?.realNpm?.blocker === "real-npm-requires-desktop-one-click-runner", "health should require desktop one-click runner for real npm installs");
    assert(health.installCapabilities?.npmExecution?.realNpm?.canRunNpmInstall === false, "health should block real npm global installs");
    assert(health.installCapabilities?.npmExecution?.realNpm?.canUseRegistryNetwork === false, "health should block real npm registry network");
    assert(health.installCapabilities?.npmExecution?.fixtureNpm?.enabledByDefault === false, "health should keep fixture npm execution disabled by default");
    assert(health.installCapabilities?.npmExecution?.fixtureNpm?.fixtureOnly === true, "health should mark fixture npm execution as fixture-only");
    assert(health.installCapabilities?.pathRepair?.mode === "path-repair-contract", "health should expose PATH repair contract");
    assert(health.installCapabilities?.pathRepair?.realPathRepair?.implemented === true, "health should expose implemented real PATH repair contract");
    assert(health.installCapabilities?.pathRepair?.realPathRepair?.blocker === "real-path-repair-requires-separate-gated-handoff", "health should keep real PATH repair behind its separate gated handoff");
    assert(health.installCapabilities?.pathRepair?.realPathRepair?.canWriteUserPath === false, "health should block real user PATH writes");
    assert(health.installCapabilities?.pathRepair?.realPathRepair?.canWriteMachinePath === false, "health should block real machine PATH writes");
    assert(health.installCapabilities?.pathRepair?.fixturePathRepair?.enabledByDefault === false, "health should keep fixture PATH repair disabled by default");
    assert(health.installCapabilities?.pathRepair?.fixturePathRepair?.fixtureOnly === true, "health should mark fixture PATH repair as fixture-only");
    assert(health.installCapabilities?.transactionLogging?.mode === "transaction-log-contract", "health should expose transaction logging contract");
    assert(health.installCapabilities?.transactionLogging?.realTransactionLogging?.blocker === "", "health should clear the real transaction logging blocker");
    assert(health.installCapabilities?.transactionLogging?.realTransactionLogging?.canWriteInstallLogs === true, "health should allow guarded real install log writes inside runtime roots");
    assert(health.installCapabilities?.transactionLogging?.realTransactionLogging?.canWriteSnapshots === true, "health should allow guarded real install snapshots inside runtime roots");
    assert(health.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.enabledByDefault === false, "health should keep fixture transaction logging disabled by default");
    assert(health.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.fixtureOnly === true, "health should mark fixture transaction logging as fixture-only");
    assert(health.installCapabilities?.realInstall?.implemented === true, "health should expose implemented real install executor");
    assert(health.installCapabilities?.realInstall?.enabled === false, "health should keep real install disabled");
    assert(health.installCapabilities?.realInstall?.realInstallEnabled === true, "health real install capability should mirror enabled manifest switch");
    assert(health.installCapabilities?.realInstall?.blockers?.some((blocker) => blocker.type === "user-authorization-missing"), "health real install capability should require user authorization");
    assert(health.installCapabilities?.realInstall?.blockers?.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "health real install capability should require desktop one-click origin");

    const manifest = await requestJson(baseUrl, "/api/env/manifest");
    assert(manifest.manifest.items.length === 9, "manifest should expose 9 env items");
    assert(requiredManifestItems(manifest.manifest).length === 7, "manifest should keep 7 required P0 env items");
    const claudeDesktopItem = manifest.manifest.items.find((item) => item.id === "claude-desktop");
    const codexDesktopItem = manifest.manifest.items.find((item) => item.id === "codex-desktop");
    assert(claudeDesktopItem?.required === false && claudeDesktopItem.install?.domestic?.type === "manual", "Claude desktop should be an optional manual official install item");
    assert(codexDesktopItem?.required === false && codexDesktopItem.install?.domestic?.type === "manual", "Codex desktop should be an optional manual official install item");
    assert(manifest.manifest.schemaVersion, "manifest should expose a schema version");
    assert(manifest.manifest.realInstallEnabled === true, "manifest should enable gated real install");
    assert(manifest.manifest.installPolicy?.requireChecksumBeforeRealInstall === true, "manifest should require checksums before real install");
    assert(manifest.manifest.installPolicy?.sourceOrder?.[0] === "domestic", "domestic source must remain first");
    const pythonItem = manifest.manifest.items.find((item) => item.id === "python");
    assert(pythonItem.detect.commands.includes("py -3 --version"), "Python detection should include py launcher fallback");
    for (const item of manifest.manifest.items) {
      assert(item.install, `${item.id} should define install metadata`);
      assert(item.recovery, `${item.id} should define recovery metadata`);
      assert(item.verify, `${item.id} should define verification metadata`);
      assert(Object.hasOwn(item, "minimumVersion"), `${item.id} should define minimumVersion`);
    }
    assert(
      JSON.stringify(expandTargetIdsWithDependencies(manifest.manifest, ["codex"])) === JSON.stringify(["node", "npm", "codex"]),
      "codex target should expand to node/npm dependencies in manifest order",
    );
    const dependencyValidation = validateManifestDependencies(manifest.manifest);
    assert(dependencyValidation.ok === true, "manifest dependencies should be valid");
    const brokenDependencyManifest = {
      ...manifest.manifest,
      items: manifest.manifest.items.map((item) => (
        item.id === "codex"
          ? { ...item, dependsOn: ["missing-node"] }
          : item
      )),
    };
    assert(
      validateManifestDependencies(brokenDependencyManifest).issues.some((issue) => issue.type === "missing-dependency"),
      "manifest dependency validation should catch missing dependencies",
    );
    const brokenOrderManifest = {
      ...manifest.manifest,
      items: manifest.manifest.items.map((item) => (
        item.id === "node"
          ? { ...item, dependsOn: ["codex"] }
          : item
      )),
    };
    assert(
      validateManifestDependencies(brokenOrderManifest).issues.some((issue) => issue.type === "dependency-order" || issue.type === "dependency-cycle"),
      "manifest dependency validation should catch dependency order problems",
    );
    const localValidation = validateManifestForRealInstall(manifest.manifest);
    assert(localValidation.readyForRealInstall === true, "local manifest validation should be metadata-ready for gated real install");
    assert(localValidation.blockingCount === 0, "local manifest validation should have no manifest-data blockers after metadata is pinned");
    assert(localValidation.dependencyValidation.ok === true, "local manifest validation should include dependency validation");

    const manifestValidation = await requestJson(baseUrl, "/api/env/manifest/validate");
    assert(manifestValidation.validation.realInstallEnabled === true, "validation should report gated real install enabled");
    assert(manifestValidation.validation.readyForRealInstall === true, "validation should report manifest metadata ready for gated real install");
    assert(manifestValidation.validation.blockingCount === 0, "validation should report no manifest-data blocking items after metadata is pinned");
    assert(manifestValidation.validation.dependencyValidation.ok === true, "validation endpoint should report dependency validation");
    assert(manifestValidation.validation.readinessMatrix?.mode === "real-install-readiness-matrix", "validation endpoint should expose readiness matrix");
    assert(manifestValidation.validation.readinessMatrix?.itemCount === 9, "validation readiness matrix should cover all 9 environment items");
    assert(manifestValidation.validation.readinessMatrix?.blockingCount === 0, "validation readiness matrix should not block on optional desktop apps");
    assert(manifestValidation.validation.readinessMatrix?.missingCheckCount === 0, "validation readiness matrix should have no missing manifest fields");
    assert(manifestValidation.validation.readinessMatrix?.rows?.every((row) => row.readyForRealInstall === true), "validation readiness matrix should mark every item metadata-ready");
    assert(manifestValidation.validation.readinessMatrix?.rows?.every((row) => row.sourceAttempts?.[0]?.source === "domestic"), "validation readiness matrix should keep domestic source first");
    assert(manifestValidation.validation.items.every((item) => item.missingBeforeRealInstall.length === 0), "validation should report no missing real install manifest fields");

    const check = await requestJson(baseUrl, "/api/env/check");
    assert(check.results.length === 9, "check should return 9 env results");
    assert(check.summary.total === 9, "check should return summary total");
    assert(check.summary.requiredTotal === 7, "check summary should keep 7 required P0 items");
    assert(typeof check.summary.ready === "boolean", "check summary should expose ready boolean");
    assert(Array.isArray(check.summary.blockingIds), "check summary should expose blocking ids");
    assert(check.realInstallEnabled === true, "check should mirror enabled manifest real install switch");
    assert(check.summary.passedCount + check.summary.blockingIds.length <= check.summary.total, "check summary counts should fit total");

    const localInstallFixtureResults = (manifest.manifest.items || []).map((item) => ({
      id: item.id,
      name: item.name,
      order: item.order,
      state: ["node", "npm", "codex"].includes(item.id) ? "install" : "passed",
      detail: ["node", "npm", "codex"].includes(item.id) ? "fixture missing" : "fixture passed",
    }));
    const localRealPlan = buildRealInstallExecutionPlan(manifest.manifest, localInstallFixtureResults, ["codex"]);
    assert(localRealPlan.willExecute === false, "local real install execution plan should never execute in verification");
    assert(localRealPlan.allowed === false, "local real install execution plan should be blocked");
    assert(localRealPlan.executor?.implemented === true, "local real install execution plan should expose implemented executor state");
    assert(localRealPlan.gate.blockers.some((blocker) => blocker.type === "user-authorization-missing"), "local real install execution plan should require user authorization");
    assert(localRealPlan.gate.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "local real install execution plan should require desktop one-click origin");
    assert(localRealPlan.authorizationTicket?.issued === false, "local real install plan should include non-issued authorization ticket by default");
    assert(localRealPlan.gate.blockers.some((blocker) => blocker.type === "authorization-ticket-missing"), "local real install plan should block missing authorization ticket");
    assert(localRealPlan.workOrder?.mode === "real-install-work-order", "local real install execution plan should include a flattened work order");
    assert(localRealPlan.workOrder?.willExecute === false, "local real install work order should not execute");
    assert(localRealPlan.workOrder?.items?.every((item) => item.canExecute === false && item.willExecute === false), "local real install work items should remain non-executing before authorization");
    assert(localRealPlan.fallbackPlan?.mode === "real-install-fallback-plan", "local real install execution plan should include a fallback plan");
    assert(localRealPlan.fallbackPlan?.willExecute === false, "local real install fallback plan should not execute");
    assert(localRealPlan.fallbackPlan?.items?.every((item) => item.primarySource === "domestic"), "local fallback plan should keep domestic primary");
    assert(localRealPlan.fallbackPlan?.items?.some((item) => item.fallbackSources.includes("global")), "local fallback plan should include global fallback");
    assert(localRealPlan.runnerPlan?.mode === "real-install-runner-plan", "local real install execution plan should include a runner state machine plan");
    assert(localRealPlan.runnerPlan?.willExecute === false && localRealPlan.runnerPlan?.canExecute === false, "local runner plan should not execute");
    assert(localRealPlan.runnerPlan?.items?.every((item) => item.attempts[0]?.source === "domestic"), "local runner plan should start every item with domestic source");
    assert(localRealPlan.runnerPlan?.items?.some((item) => item.attempts.some((attempt) => attempt.source === "global" && attempt.runAfter === "previous-source-attempt-failed")), "local runner plan should keep global as fallback after primary failure");
    assert(localRealPlan.runnerPlan?.items?.every((item) => item.attempts.every((attempt) => attempt.stages.every((stage) => stage.willExecute === false))), "local runner plan stages should not execute");
    const localDecisionStages = localRealPlan.runnerPlan?.items
      ?.flatMap((item) => item.attempts.flatMap((attempt) => attempt.stages.filter((stage) => ["install", "npm-install"].includes(stage.name)))) || [];
    assert(localDecisionStages.length > 0, "local runner plan should include installer/npm decision stages");
    assert(localDecisionStages.every((stage) => stage.decisionPlan?.mode === "real-install-stage-decision-plan"), "local installer/npm stages should carry decision plans");
    assert(localDecisionStages.some((stage) => stage.decisionPlan.decisions.some((decision) => decision.action === "try-fallback-source")), "local stage decision plans should include fallback actions");
    assert(localRealPlan.transactionPlan?.mode === "real-install-transaction-plan", "local real install execution plan should include a transaction safety plan");
    assert(localRealPlan.transactionPlan?.willExecute === false && localRealPlan.transactionPlan?.canExecute === false, "local transaction plan should not execute");
    assert(localRealPlan.transactionPlan?.items?.every((item) => item.snapshot?.required === true && item.snapshot?.willWrite === false), "local transaction plan should require non-writing snapshots");
    assert(localRealPlan.transactionPlan?.items?.every((item) => item.rollback?.required === true && item.rollback?.willExecute === false), "local transaction plan should require non-executing rollback");
    assert(localRealPlan.runnerAudit?.mode === "real-install-runner-audit", "local real install execution plan should include a runner audit");
    assert(localRealPlan.runnerAudit?.willExecute === false && localRealPlan.runnerAudit?.canExecute === false, "local runner audit should not execute");
    assert(localRealPlan.runnerAudit?.summary?.stageCount === localRealPlan.runnerPlan.stageCount, "local runner audit should summarize every runner stage");
    assert(localRealPlan.runnerAudit?.sourcePolicy?.domesticFirst === true, "local runner audit should preserve domestic-first policy");
    assert(localRealPlan.runnerAudit?.sourcePolicy?.fallbackAfterFailureOnly === true, "local runner audit should preserve fallback-after-failure policy");
    assert(localRealPlan.runnerAudit?.gates?.blockers?.some((blocker) => blocker.type === "user-authorization-missing"), "local runner audit should include user authorization blocker");
    assert(
      JSON.stringify(localRealPlan.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "local real install execution plan should expand codex dependencies",
    );
    assert(localRealPlan.steps.every((step) => step.attempts[0]?.source === "domestic"), "local real install execution plan should keep domestic source first");
    assert(localRealPlan.steps.some((step) => step.attempts.some((attempt) => attempt.commandPlan)), "local real install execution plan should include non-executing command plans");
    assert(localRealPlan.steps.every((step) => step.attempts.every((attempt) => Array.isArray(attempt.stagePlan) && attempt.stagePlan.length >= 1)), "local real install execution plan should include non-executing stage plans");
    assert(localRealPlan.steps.every((step) => step.attempts.every((attempt) => attempt.stagePlan.every((stage) => stage.willExecute === false))), "local real install stage plans should not execute");
    assert(localRealPlan.cacheRoot, "local real install execution plan should include cache root");
    assert(localRealPlan.steps.some((step) => step.attempts.some((attempt) => attempt.operation?.cachePlan)), "local real install execution plan should include cache plans");
    const localGitPlan = buildRealInstallExecutionPlan(manifest.manifest, [], ["git"], {
      root,
      runId: "sidecar-cli-git-cache-plan",
      skipFlipChecklist: true,
    });
    const gitDownloadStage = localGitPlan.executorDispatchPlan?.dispatchRows?.find((row) => row.itemId === "git" && row.stage === "download");
    assert(gitDownloadStage?.cache?.safePath === true, "Git download dispatch stage should preserve the executable safe cache path flag");
    assert(gitDownloadStage?.cache?.fileName === "Git-2.54.0-64-bit.exe", "Git download dispatch stage should preserve the pinned cache filename");
    assert(gitDownloadStage?.cache?.downloadRequest?.blockers?.includes("download: disabled"), "Git download dispatch cache should still stay disabled outside the real runner");
    assert(localRealPlan.workOrder.items.some((item) => item.sourcePriority === "primary" && item.source === "domestic"), "local work order should keep domestic source primary");
    assert(localRealPlan.workOrder.items.some((item) => item.sourcePriority === "fallback" && item.source === "global"), "local work order should include global fallback");
    assert(localRealPlan.workOrder.items.every((item) => item.command && item.verify && Array.isArray(item.stages)), "local work order items should include command, verify, and stage details");
    assert(localRealPlan.workOrder.items.every((item) => item.cache?.downloadRequest?.willDownload === false), "local work order download requests should not download");
    assert(localRealPlan.workOrder.items.every((item) => item.cache?.downloadRequest?.implemented === true), "local work order download requests should expose the implemented download primitive");
    assert(localRealPlan.workOrder.items.every((item) => item.cache?.downloadRequest?.blockers?.includes("download: disabled")), "local work order download requests should stay disabled by default");
    const cacheFixtureDir = path.join(runtimeDir, "offline-cache-fixture");
    const cacheFixturePath = path.join(cacheFixtureDir, "installer-fixture.txt");
    const cacheFixtureHash = "3240e3f586cea25ca3c59a72edfa01f25c5b588f36fc927e424e47cdd9cce95a";
    await fs.mkdir(cacheFixtureDir, { recursive: true });
    await fs.writeFile(cacheFixturePath, "sidecar offline cache fixture\n", "utf8");
    const offlineCachePlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: "https://example.com/installer-fixture.txt",
        checksum: { type: "sha256", value: cacheFixtureHash },
      },
    }, cacheFixtureDir);
    const offlineHttpPlan = buildHttpDownloadRequestPlan(offlineCachePlan, { timeoutMs: 120000, maxRedirects: 1 });
    assert(offlineHttpPlan.willDownload === false, "HTTP download request plan should not download");
    assert(offlineHttpPlan.implemented === true, "HTTP download request plan should expose implemented primitive");
    assert(offlineHttpPlan.blockers.includes("download: disabled"), "HTTP download request plan should stay disabled by default");
    assert(offlineHttpPlan.blockers.includes("download: external network disabled"), "HTTP download request plan should block external URLs by default");
    const blockedHttpDownload = await downloadInstallerToCache(offlineCachePlan, { downloadEnabled: true });
    assert(blockedHttpDownload.ok === false, "HTTP downloader should fail closed for external URLs by default");
    assert(blockedHttpDownload.willDownload === false, "HTTP downloader must not make external network requests by default");
    assert(blockedHttpDownload.reason === "external network disabled", "HTTP downloader should report external network gate");
    const localFixtureServer = await createLocalFixtureServer({
      "/installer-fixture.txt": {
        body: "sidecar offline cache fixture\n",
        contentType: "text/plain; charset=utf-8",
      },
    });
    try {
      const localHttpCachePlan = buildDownloadCachePlan({
        type: "download",
        download: {
          url: `${localFixtureServer.baseUrl}/installer-fixture.txt`,
          fileName: "http-installer-fixture.txt",
          checksum: { type: "sha256", value: cacheFixtureHash },
        },
      }, cacheFixtureDir);
      const localHttpPlan = buildHttpDownloadRequestPlan(localHttpCachePlan, {
        downloadEnabled: true,
        timeoutMs: 12000,
        maxRedirects: 1,
      });
      assert(localHttpPlan.canDownload === true && localHttpPlan.willDownload === true, "loopback HTTP download should be allowed only with explicit enablement");
      const localHttpDownload = await downloadInstallerToCache(localHttpCachePlan, {
        downloadEnabled: true,
        timeoutMs: 12000,
        maxRedirects: 1,
      });
      assert(localHttpDownload.ok === true, "loopback HTTP download should cache and verify fixture");
      assert(localHttpDownload.reason === "downloaded-and-verified", "loopback HTTP download should report verified result");
      assert(localHttpDownload.willExecute === false, "loopback HTTP download should not execute installers");

      const pipelineFixtureDir = path.join(cacheFixtureDir, "pipeline-fixture");
      const pipelineMarkerPath = path.join(pipelineFixtureDir, "pipeline-installed.txt");
      const pipelineScriptPath = path.join(pipelineFixtureDir, "fake-installer.js");
      await fs.mkdir(pipelineFixtureDir, { recursive: true });
      await fs.writeFile(
        pipelineScriptPath,
        [
          "const fs = require('node:fs');",
          "fs.writeFileSync('pipeline-installed.txt', 'installed\\n', 'utf8');",
          "console.log('sidecar pipeline fixture installer');",
        ].join("\n"),
        "utf8",
      );
      const pipelineCachePlan = buildDownloadCachePlan({
        type: "download",
        download: {
          url: `${localFixtureServer.baseUrl}/installer-fixture.txt`,
          fileName: "pipeline-installer-fixture.txt",
          checksum: { type: "sha256", value: cacheFixtureHash },
        },
      }, path.join(pipelineFixtureDir, "cache"));
      const pipelinePlan = {
        fixtureRoot: pipelineFixtureDir,
        cachePlan: pipelineCachePlan,
        commandPlan: {
          kind: "node-fixture",
          command: process.execPath,
          args: ["fake-installer.js"],
          timeoutMs: 12000,
        },
        verifyPlan: { markerPath: "pipeline-installed.txt" },
      };
      const blockedPipeline = await runFixtureInstallPipeline(pipelinePlan, {
        fixtureRoot: pipelineFixtureDir,
        fixtureExecutionEnabled: true,
        allowFixtureRuntimeHost: true,
      });
      assert(blockedPipeline.ok === false, "fixture install pipeline should not download by default");
      assert(blockedPipeline.reason === "lock:run-lock: fixture lock disabled", "fixture install pipeline should stop at the run lock before download by default");
      const fixturePipeline = await runFixtureInstallPipeline(pipelinePlan, {
        fixtureRoot: pipelineFixtureDir,
        downloadEnabled: true,
        fixtureRunLockEnabled: true,
        fixtureExecutionEnabled: true,
        allowFixtureRuntimeHost: true,
        maxRedirects: 1,
      });
      assert(fixturePipeline.ok === true, "fixture install pipeline should complete with local download, checksum, fixture spawn, and marker verify");
      assert(fixturePipeline.reason === "fixture-install-verified", "fixture install pipeline should report verified result");
      assert(JSON.stringify(fixturePipeline.stages.map((stage) => stage.name)) === JSON.stringify(["lock", "download", "checksum", "install", "verify"]), "fixture install pipeline should run lock, download, checksum, install, verify in order");
      assert(fixturePipeline.stages.find((stage) => stage.name === "lock")?.ok === true, "fixture install pipeline should acquire run lock before download");
      assert(fixturePipeline.stages.find((stage) => stage.name === "install")?.willExecute === true, "fixture install pipeline should execute only the fixture install stage");
      const pipelineMarkerExists = await fs.stat(pipelineMarkerPath).then((stat) => stat.isFile()).catch(() => false);
      assert(pipelineMarkerExists === true, "fixture install pipeline should create marker inside fixture root");
    } finally {
      await localFixtureServer.close();
    }
    const offlinePrepared = await prepareAndVerifyCachedInstaller(offlineCachePlan, { fixturePath: cacheFixturePath });
    assert(offlinePrepared.ok === true, "offline cache fixture should prepare and verify without network");
    assert(offlinePrepared.willExecute === false, "offline cache fixture must not execute installers");
    const fixtureMsiCommand = installerCommandForOperation({
      type: "download",
      timeoutMs: 900000,
      installer: { type: "msi", args: ["/qn"] },
    }, "fixture.msi");
    assert(fixtureMsiCommand.command === "msiexec.exe" && fixtureMsiCommand.args.includes("/qn"), "MSI command plan should be constructed without executing");
    const spawnFixtureDir = path.join(cacheFixtureDir, "spawn-fixture");
    const spawnMarkerPath = path.join(spawnFixtureDir, "fixture-installed.txt");
    const spawnScriptPath = path.join(spawnFixtureDir, "fake-installer.js");
    await fs.mkdir(spawnFixtureDir, { recursive: true });
    await fs.writeFile(
      spawnScriptPath,
      ["const fs = require('node:fs');", "fs.writeFileSync('fixture-installed.txt', 'installed\\n', 'utf8');", "console.log('sidecar fixture installer');"].join("\n"),
      "utf8",
    );
    const spawnCommandPlan = {
      kind: "node-fixture",
      command: process.execPath,
      args: ["fake-installer.js"],
      timeoutMs: 12000,
    };
    const blockedSpawnPlan = buildInstallerSpawnExecutionPlan(spawnCommandPlan, { fixtureRoot: spawnFixtureDir });
    assert(blockedSpawnPlan.willExecute === false, "fixture spawn should be disabled by default");
    const enabledSpawn = await runInstallerSpawnFixture(spawnCommandPlan, {
      fixtureRoot: spawnFixtureDir,
      fixtureExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
    });
    assert(enabledSpawn.ok === true && enabledSpawn.reason === "spawn-ok", "enabled fixture spawn should complete");
    const markerExists = await fs.stat(spawnMarkerPath).then((stat) => stat.isFile()).catch(() => false);
    assert(markerExists === true, "enabled fixture spawn should create only the fixture marker");
    const outsideSpawnPlan = buildInstallerSpawnExecutionPlan({
      ...spawnCommandPlan,
      command: process.execPath,
    }, {
      fixtureRoot: spawnFixtureDir,
      fixtureExecutionEnabled: true,
    });
    assert(outsideSpawnPlan.willExecute === false && outsideSpawnPlan.blockers.includes("spawn: command must be inside fixture root"), "fixture spawn should reject commands outside fixture root");
    assert(safeFileNameForDownload("bad:name?.exe") === "bad-name-.exe", "sidecar should sanitize download file names");
    assert(isPathInside(runtimeDir, path.join(runtimeDir, "cache", "installer.exe")) === true, "sidecar should accept paths inside runtime cache");
    assert(isPathInside(runtimeDir, path.join(runtimeDir, "..", "installer.exe")) === false, "sidecar should reject paths outside runtime cache");

    const localPreflight = buildInstallPreflight(manifest.manifest, localInstallFixtureResults, ["codex"]);
    assert(
      JSON.stringify(localPreflight.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "local install preflight should expand codex to node/npm dependencies",
    );
    assert(localPreflight.summary.installCount >= 1, "local install preflight should include install candidates");
    assert(localPreflight.items.every((item) => item.sourceAttempts[0]?.source === "domestic"), "local install preflight should keep domestic source first");

    const preflight = await requestJson(baseUrl, "/api/env/install/preflight", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ ids: ["codex"] }),
    });
    assert(preflight.installCapabilities?.defaultMode === "dry-run", "preflight should expose dry-run as default install mode");
    assert(preflight.installCapabilities?.downloadOnly?.enabled === false, "preflight should keep download-only disabled by default");
    assert(preflight.installCapabilities?.installerExecution?.realExecutor?.canRunInstaller === false, "preflight should block real installer execution");
    assert(preflight.installCapabilities?.stageDecisionPolicy?.decisions?.some((decision) => decision.action === "try-fallback-source"), "preflight should expose stage decision policy");
    assert(preflight.installCapabilities?.authorizationTicket?.issued === false, "preflight should expose non-issued real install authorization ticket");
    assert(preflight.installCapabilities?.npmExecution?.realNpm?.canRunNpmInstall === false, "preflight should block real npm global install execution");
    assert(preflight.installCapabilities?.npmExecution?.fixtureNpm?.enabledByDefault === false, "preflight should keep fixture npm execution disabled by default");
    assert(preflight.installCapabilities?.pathRepair?.realPathRepair?.canWriteUserPath === false, "preflight should block real user PATH writes");
    assert(preflight.installCapabilities?.pathRepair?.fixturePathRepair?.enabledByDefault === false, "preflight should keep fixture PATH repair disabled by default");
    assert(preflight.installCapabilities?.transactionLogging?.realTransactionLogging?.canWriteInstallLogs === true, "preflight should expose guarded real install log writes");
    assert(preflight.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.enabledByDefault === false, "preflight should keep fixture transaction logging disabled by default");
    assert(preflight.installCapabilities?.realInstall?.enabled === false, "preflight should keep real install disabled until desktop one-click authorization");
    assert(preflight.installCapabilities?.realInstall?.implemented === true, "preflight should expose implemented gated real install");
    assert(preflight.preflight.realInstallEnabled === true, "preflight should mirror enabled manifest real install switch");
    assert(preflight.preflight.readyForRealInstall === true, "preflight should report manifest metadata ready for gated real install");
    assert(
      JSON.stringify(preflight.preflight.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "preflight should expand codex to node/npm dependencies",
    );
    assert(
      JSON.stringify(preflight.preflight.dependencyTargetIds) === JSON.stringify(["node", "npm"]),
      "preflight should identify dependency targets",
    );
    const preflightNode = preflight.preflight.items.find((item) => item.id === "node");
    const preflightNpm = preflight.preflight.items.find((item) => item.id === "npm");
    const preflightCodex = preflight.preflight.items.find((item) => item.id === "codex");
    assert(preflightNode && preflightNode.missingBeforeRealInstall.length === 0, "preflight should treat pinned Node MSI metadata as ready");
    assert(preflightNpm && preflightNpm.missingBeforeRealInstall.length === 0, "preflight should treat bundled npm metadata as ready after inheriting Node source evidence");
    assert(preflightCodex && preflightCodex.missingBeforeRealInstall.length === 0, "preflight should treat pinned Codex npm metadata as ready");
    assert(preflight.preflight.items.every((item) => Array.isArray(item.sourceAttempts)), "preflight items should expose source attempts");
    assert(preflight.preflight.items.every((item) => item.sourceAttempts[0]?.source === "domestic"), "preflight should keep domestic source first");
    const fullPreflight = await requestJson(baseUrl, "/api/env/install/preflight");
    assert(fullPreflight.preflight.expandedTargetIds.length === 9, "GET preflight should cover all manifest items by default");
    const capabilities = await requestJson(baseUrl, "/api/env/install/capabilities", {
      headers: { "x-ai-toolbox-token": token },
    });
    assert(capabilities.installCapabilities?.mode === "install-capabilities", "install capabilities endpoint should expose a canonical contract");
    assert(capabilities.installCapabilities?.defaultMode === "dry-run", "install capabilities endpoint should keep dry-run as default");
    assert(capabilities.installCapabilities?.downloadOnly?.implemented === true, "install capabilities endpoint should expose download-only implementation");
    assert(capabilities.installCapabilities?.downloadOnly?.enabled === false, "install capabilities endpoint should keep download-only disabled by default");
    assert(capabilities.installCapabilities?.downloadOnly?.willRunInstaller === false, "install capabilities endpoint should keep download-only non-installing");
    assert(capabilities.installCapabilities?.downloadOnly?.willMutateSystem === false, "install capabilities endpoint should keep download-only non-mutating");
    assert(capabilities.installCapabilities?.installerExecution?.realExecutor?.canRunInstaller === false, "install capabilities endpoint should block real installer execution");
    assert(capabilities.installCapabilities?.installerExecution?.realExecutor?.canRunNpmInstall === false, "install capabilities endpoint should block npm global install execution");
    assert(capabilities.installCapabilities?.installerExecution?.realExecutor?.canRepairPath === false, "install capabilities endpoint should block PATH repair execution");
    assert(capabilities.installCapabilities?.installerExecution?.fixtureExecutor?.fixtureOnly === true, "install capabilities endpoint should expose fixture-only installer execution");
    assert(capabilities.installCapabilities?.installerExecution?.invariants?.includes("checksum must pass before any install stage"), "install capabilities endpoint should expose checksum-before-install invariant");
    assert(capabilities.installCapabilities?.installerExecution?.stageDecisionPolicy?.examples?.some((example) => example.exitCode === 1602 && example.action === "stop-user-cancelled"), "install capabilities endpoint should expose user-cancelled stop policy");
    assert(capabilities.installCapabilities?.stageDecisionPolicy?.decisions?.some((decision) => decision.action === "try-fallback-source"), "install capabilities endpoint should expose fallback decision plan");
    assert(capabilities.installCapabilities?.authorizationTicket?.mode === "real-install-authorization-ticket", "install capabilities endpoint should expose authorization ticket contract");
    assert(capabilities.installCapabilities?.authorizationTicket?.issued === false, "install capabilities endpoint should keep authorization ticket unissued by default");
    assert(capabilities.installCapabilities?.npmExecution?.mode === "npm-execution-contract", "install capabilities endpoint should expose npm execution contract");
    assert(capabilities.installCapabilities?.npmExecution?.realNpm?.canRunNpmInstall === false, "install capabilities endpoint should block real npm global install execution");
    assert(capabilities.installCapabilities?.npmExecution?.realNpm?.canUseRegistryNetwork === false, "install capabilities endpoint should block real npm registry network access");
    assert(capabilities.installCapabilities?.npmExecution?.realNpm?.willMutateSystem === false, "install capabilities endpoint should keep real npm non-mutating");
    assert(capabilities.installCapabilities?.npmExecution?.realNpm?.blocker === "real-npm-requires-desktop-one-click-runner", "install capabilities endpoint should require desktop one-click runner for real npm");
    assert(capabilities.installCapabilities?.npmExecution?.fixtureNpm?.enabledByDefault === false, "install capabilities endpoint should keep fixture npm execution disabled by default");
    assert(capabilities.installCapabilities?.npmExecution?.fixtureNpm?.fixtureOnly === true, "install capabilities endpoint should expose fixture-only npm execution");
    assert(capabilities.installCapabilities?.npmExecution?.fixtureNpm?.requiresExplicitEnablement === true, "install capabilities endpoint should require explicit fixture npm enablement");
    assert(capabilities.installCapabilities?.npmExecution?.invariants?.includes("package integrity must be pinned before npm install"), "install capabilities endpoint should expose npm integrity invariant");
    assert(capabilities.installCapabilities?.pathRepair?.mode === "path-repair-contract", "install capabilities endpoint should expose PATH repair contract");
    assert(capabilities.installCapabilities?.pathRepair?.realPathRepair?.canWriteUserPath === false, "install capabilities endpoint should block real user PATH writes");
    assert(capabilities.installCapabilities?.pathRepair?.realPathRepair?.canWriteMachinePath === false, "install capabilities endpoint should block real machine PATH writes");
    assert(capabilities.installCapabilities?.pathRepair?.realPathRepair?.willMutateSystem === false, "install capabilities endpoint should keep real PATH repair non-mutating");
    assert(capabilities.installCapabilities?.pathRepair?.realPathRepair?.blocker === "real-path-repair-requires-separate-gated-handoff", "install capabilities endpoint should keep real PATH repair behind separate gated handoff");
    assert(capabilities.installCapabilities?.pathRepair?.fixturePathRepair?.enabledByDefault === false, "install capabilities endpoint should keep fixture PATH repair disabled by default");
    assert(capabilities.installCapabilities?.pathRepair?.fixturePathRepair?.fixtureOnly === true, "install capabilities endpoint should expose fixture-only PATH repair");
    assert(capabilities.installCapabilities?.pathRepair?.fixturePathRepair?.requiresExplicitEnablement === true, "install capabilities endpoint should require explicit fixture PATH repair enablement");
    assert(capabilities.installCapabilities?.pathRepair?.invariants?.includes("PATH snapshot must be captured before repair"), "install capabilities endpoint should expose PATH snapshot invariant");
    assert(capabilities.installCapabilities?.transactionLogging?.mode === "transaction-log-contract", "install capabilities endpoint should expose transaction logging contract");
    assert(capabilities.installCapabilities?.transactionLogging?.realTransactionLogging?.canWriteInstallLogs === true, "install capabilities endpoint should expose guarded real install log writes");
    assert(capabilities.installCapabilities?.transactionLogging?.realTransactionLogging?.canWriteSnapshots === true, "install capabilities endpoint should expose guarded real install snapshots");
    assert(capabilities.installCapabilities?.transactionLogging?.realTransactionLogging?.canWriteRollbackPlan === false, "install capabilities endpoint should block real rollback plan writes");
    assert(capabilities.installCapabilities?.transactionLogging?.realTransactionLogging?.willMutateSystem === false, "install capabilities endpoint should keep real transaction logging non-mutating");
    assert(capabilities.installCapabilities?.transactionLogging?.realTransactionLogging?.blocker === "", "install capabilities endpoint should clear real transaction logging blocker");
    assert(capabilities.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.enabledByDefault === false, "install capabilities endpoint should keep fixture transaction logging disabled by default");
    assert(capabilities.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.fixtureOnly === true, "install capabilities endpoint should expose fixture-only transaction logging");
    assert(capabilities.installCapabilities?.transactionLogging?.fixtureTransactionLogging?.requiresExplicitEnablement === true, "install capabilities endpoint should require explicit fixture transaction logging enablement");
    assert(capabilities.installCapabilities?.transactionLogging?.invariants?.includes("resume hint must be written when a retryable stage fails"), "install capabilities endpoint should expose resume hint invariant");
    assert(capabilities.installCapabilities?.commandExecutionBoundary?.mode === "real-command-execution-boundary-contract", "install capabilities endpoint should expose command execution boundary");
    assert(capabilities.installCapabilities?.commandExecutionBoundary?.canRunRealCommands === false, "install capabilities endpoint should keep real commands blocked");
    assert(capabilities.installCapabilities?.commandExecutionBoundary?.requiredGates?.includes("admin-uac-policy-known"), "install capabilities endpoint should require admin/UAC policy");
    assert(capabilities.installCapabilities?.commandExecutionBoundary?.requiredGates?.includes("completion-check-login-gate"), "install capabilities endpoint should keep completion check as login gate");
    assert(capabilities.installCapabilities?.commandLogPreparation?.mode === "guarded-real-command-log-preparation-plan", "install capabilities endpoint should expose command log preparation planning");
    assert(capabilities.installCapabilities?.commandLogPreparation?.canPrepare === false, "install capabilities endpoint should keep command log preparation disabled by default");
    assert(capabilities.installCapabilities?.commandLogPreparation?.runtimeGuarantees?.willMutateSystem === false, "install capabilities endpoint command log preparation should guarantee no mutation");
    assert(capabilities.installCapabilities?.commandSpawnGate?.mode === "guarded-real-command-spawn-gate-plan", "install capabilities endpoint should expose command spawn gate planning");
    assert(capabilities.installCapabilities?.commandSpawnGate?.willSpawn === false, "install capabilities endpoint should keep command spawn disabled");
    assert(capabilities.installCapabilities?.commandSpawnGate?.runtimeGuarantees?.willMutateSystem === false, "install capabilities endpoint command spawn gate should guarantee no mutation");
    assert(capabilities.installCapabilities?.realInstall?.implemented === true, "install capabilities endpoint should expose implemented gated real install executor");
    assert(capabilities.installCapabilities?.realInstall?.realInstallEnabled === true, "install capabilities endpoint should mirror enabled manifest switch");
    assert(capabilities.installCapabilities?.realInstall?.blockers?.some((blocker) => blocker.type === "user-authorization-missing"), "install capabilities endpoint should include user authorization blocker");
    assert(capabilities.installCapabilities?.realInstall?.blockers?.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "install capabilities endpoint should include desktop one-click blocker");

    const realPlan = await requestJson(baseUrl, "/api/env/install/plan", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ ids: ["codex"], results: localInstallFixtureResults }),
    });
    const authorizedPreviewPlan = await requestJson(baseUrl, "/api/env/install/plan", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({
        ids: ["codex"],
        results: localInstallFixtureResults,
        authorizationPreview: true,
        userAuthorized: true,
        executorEnabled: true,
      }),
    });
    assert(realPlan.plan.mode === "real-install-plan", "real install plan endpoint should return a real-install-plan mode");
    assert(realPlan.plan.willExecute === false, "real install plan endpoint must not execute");
    assert(realPlan.plan.allowed === false, "real install plan endpoint should be blocked before authorization and safety fields");
    assert(realPlan.plan.executor?.implemented === true, "real install plan endpoint should expose implemented gated executor state");
    assert(realPlan.plan.authorizationTicket?.issued === false, "real install plan endpoint should include non-issued authorization ticket by default");
    assert(realPlan.plan.gate?.authorizationTicket?.issued === false, "real install gate should expose non-issued authorization ticket");
    assert(realPlan.plan.gate.blockers.some((blocker) => blocker.type === "authorization-ticket-missing"), "real install plan should be blocked by missing authorization ticket");
    assert(realPlan.plan.workOrder?.mode === "real-install-work-order", "real install plan endpoint should expose a flattened work order");
    assert(realPlan.plan.workOrder?.willExecute === false, "real install plan work order must not execute");
    assert(realPlan.plan.workOrder?.items?.every((item) => item.canExecute === false && item.willExecute === false), "real install plan work order should keep all items non-executing before authorization");
    assert(realPlan.plan.fallbackPlan?.mode === "real-install-fallback-plan", "real install plan endpoint should expose a fallback plan");
    assert(realPlan.plan.fallbackPlan?.willExecute === false, "real install plan fallback plan must not execute");
    assert(realPlan.plan.fallbackPlan?.items?.every((item) => item.attempts[0]?.source === "domestic"), "real install plan fallback attempts should start with domestic");
    assert(realPlan.plan.fallbackPlan?.items?.some((item) => item.attempts.some((attempt) => attempt.source === "global" && attempt.runAfter === "previous-attempt-failed")), "real install plan fallback attempts should include global after primary failure");
    assert(realPlan.plan.runnerPlan?.mode === "real-install-runner-plan", "real install plan endpoint should expose a runner state machine plan");
    assert(realPlan.plan.runnerPlan?.willExecute === false, "real install plan runner plan must not execute");
    assert(realPlan.plan.runnerPlan?.items?.every((item) => item.attempts[0]?.source === "domestic"), "real install runner attempts should start with domestic");
    assert(realPlan.plan.runnerPlan?.items?.some((item) => item.attempts.some((attempt) => attempt.source === "global" && attempt.runAfter === "previous-source-attempt-failed")), "real install runner should include global after primary failure");
    assert(realPlan.plan.runnerPlan?.items?.every((item) => item.attempts.every((attempt) => attempt.stages.every((stage) => stage.willExecute === false))), "real install runner stages must stay non-executing");
    const decisionStages = realPlan.plan.runnerPlan?.items
      ?.flatMap((item) => item.attempts.flatMap((attempt) => attempt.stages.filter((stage) => ["install", "npm-install"].includes(stage.name)))) || [];
    assert(decisionStages.length > 0, "real install runner should include install/npm decision stages");
    assert(decisionStages.every((stage) => stage.decisionPlan?.mode === "real-install-stage-decision-plan"), "install/npm runner stages should carry decision plans");
    assert(decisionStages.some((stage) => stage.decisionPlan.decisions.some((decision) => decision.action === "continue-to-verify")), "runner decision plans should include success verify action");
    assert(decisionStages.some((stage) => stage.decisionPlan.decisions.some((decision) => decision.action === "try-fallback-source")), "runner decision plans should include fallback action when fallback exists");
    assert(realPlan.plan.transactionPlan?.mode === "real-install-transaction-plan", "real install plan endpoint should expose a transaction safety plan");
    assert(realPlan.plan.transactionPlan?.willExecute === false, "real install transaction plan must not execute");
    assert(realPlan.plan.transactionPlan?.items?.every((item) => item.logs?.required === true && item.logs?.willWrite === false), "real install transaction plan should require non-writing logs");
    assert(realPlan.plan.transactionPlan?.items?.every((item) => item.verify?.mustPassBeforeNextItem === true), "real install transaction plan should gate next item on verify");
    assert(realPlan.plan.runnerAudit?.mode === "real-install-runner-audit", "real install plan endpoint should expose a runner audit");
    assert(realPlan.plan.runnerAudit?.willExecute === false, "real install runner audit must stay non-executing");
    assert(realPlan.plan.runnerAudit?.summary?.blockedStageCount === realPlan.plan.runnerPlan.stageCount, "real install runner audit should report blocked stages");
    assert(realPlan.plan.runnerAudit?.sourcePolicy?.domesticFirst === true, "real install runner audit should keep domestic first");
    assert(realPlan.plan.runnerAudit?.sourcePolicy?.fallbackAfterFailureOnly === true, "real install runner audit should keep fallback after failure only");
    assert(realPlan.plan.executorStageAudit?.mode === "real-install-executor-stage-audit", "real install plan endpoint should expose executor stage audit");
    assert(realPlan.plan.executorStageAudit?.willExecute === false, "real install executor stage audit must stay non-executing");
    assert(realPlan.plan.executorStageAudit?.summary?.stageCount === realPlan.plan.runnerPlan.stageCount, "real install executor stage audit should cover every runner stage");
    assert(realPlan.plan.executorStageAudit?.summary?.failedCheckCount > 0, "real install executor stage audit should report failed pre-execution checks");
    assert(realPlan.plan.executorStageAudit?.runtimeGuarantees?.willMutateSystem === false, "real install executor stage audit should guarantee no mutation");
    const executorAuditInstallRows = realPlan.plan.executorStageAudit?.stageRows?.filter((row) => row.stage === "install") || [];
    assert(
      executorAuditInstallRows.every((row) => row.preExecutionChecks.some((check) => check.key === "checksum-passed-before-install")),
      "real install executor stage audit should require checksum before installer stages when installer stages are planned",
    );
    assert(realPlan.plan.executorStageAudit?.stageRows?.some((row) => row.stage === "npm-install" && row.preExecutionChecks.some((check) => check.key === "package-integrity-pinned")), "real install executor stage audit should require npm integrity before npm stages");
    assert(realPlan.plan.gate.blockers.some((blocker) => blocker.type === "user-authorization-missing"), "real install plan should require user authorization");
    assert(realPlan.plan.gate.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "real install plan should require desktop one-click origin");
    assert(authorizedPreviewPlan.plan.executor?.authorizationMode === "preview-only", "authorized preview real plan should expose preview-only authorization mode");
    assert(authorizedPreviewPlan.plan.executor?.userAuthorized === true, "authorized preview real plan should reflect user authorization");
    assert(authorizedPreviewPlan.plan.executor?.enabled === true, "authorized preview real plan should reflect executor enablement");
    assert(authorizedPreviewPlan.plan.authorizationTicket?.issued === true, "authorized preview real plan should issue preview authorization ticket");
    assert(authorizedPreviewPlan.plan.authorizationTicket?.previewOnly === true, "authorized preview real plan ticket should be preview-only");
    assert(authorizedPreviewPlan.plan.authorizationTicket?.ticketId?.startsWith("preview-"), "authorized preview real plan ticket should expose preview id");
    assert(authorizedPreviewPlan.plan.authorizationTicket?.willExecute === false, "authorized preview real plan ticket must remain non-executing");
    assert(authorizedPreviewPlan.plan.allowed === false, "authorized preview real plan must still be blocked");
    assert(authorizedPreviewPlan.plan.willExecute === false, "authorized preview real plan must remain non-executing");
    assert(authorizedPreviewPlan.plan.gate.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "authorized preview real plan should still require desktop one-click origin");
    assert(
      JSON.stringify(realPlan.plan.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "real install plan should expand codex to node/npm dependencies",
    );
    assert(realPlan.plan.steps.every((step) => step.attempts[0]?.source === "domestic"), "real install plan should keep domestic source first");
    assert(realPlan.plan.steps.some((step) => step.attempts.some((attempt) => attempt.source === "global")), "real install plan should include global fallback attempts");
    assert(realPlan.plan.steps.some((step) => step.attempts.some((attempt) => attempt.commandPlan)), "real install plan should include command plans without executing them");
    const realPlanCodexStep = realPlan.plan.steps.find((step) => step.id === "codex");
    const realPlanCodexDomestic = realPlanCodexStep?.attempts.find((attempt) => attempt.source === "domestic");
    const realPlanCodexGlobal = realPlanCodexStep?.attempts.find((attempt) => attempt.source === "global");
    assert(realPlanCodexDomestic?.commandPlan?.kind === "npm", "real install API should include codex domestic npm command plan");
    assert(realPlanCodexDomestic.commandPlan.args.includes("install") && realPlanCodexDomestic.commandPlan.args.includes("-g"), "codex domestic API command should use npm global install args");
    assert(realPlanCodexDomestic.commandPlan.args.includes("@openai/codex@0.137.0"), "codex domestic API command should pin package version");
    assert(realPlanCodexDomestic.commandPlan.args.includes("--registry=https://registry.npmmirror.com"), "codex domestic API command should pin domestic registry");
    assert(realPlanCodexDomestic.commandPlan.integrity === "sha512-1jUsCnzDBwv7Z4VFZajIlsz41fC18qg6d5qK4PEZhiUk0zJHS90/uGBA70aQPUJLTUZShvyKVAANjw6J/D9eYQ==", "codex domestic API command should carry integrity metadata");
    assert(realPlanCodexDomestic.commandPlan.exitCodePolicy?.kind === "npm", "codex domestic API command should carry npm exit code policy");
    assert(realPlanCodexDomestic.stagePlan.find((stage) => stage.name === "npm-install")?.exitCodePolicy?.kind === "npm", "codex domestic API stage should carry npm exit code policy");
    assert(realPlanCodexGlobal?.commandPlan?.kind === "npm", "real install API should include codex global npm command plan");
    assert(realPlanCodexGlobal.commandPlan.args.includes("--registry=https://registry.npmjs.org"), "codex global API command should pin global registry");
    assert(realPlanCodexGlobal.commandPlan.args.includes("@openai/codex@0.137.0"), "codex global API command should pin package version");
    const realPlanInstallStages = realPlan.plan.steps.flatMap((step) => step.attempts.flatMap((attempt) => attempt.stagePlan.filter((stage) => stage.name === "install")));
    assert(realPlanInstallStages.every((stage) => ["msi", "exe"].includes(stage.exitCodePolicy?.kind)), "real install API install stages should carry MSI/EXE exit code policy");
    assert(realPlanInstallStages.filter((stage) => stage.exitCodePolicy?.kind === "msi").every((stage) => stage.exitCodePolicy.rebootSuccessCodes.includes(3010)), "real install API MSI policies should include reboot success code when MSI stages are present");
    assert(realPlan.plan.steps.every((step) => step.attempts.every((attempt) => attempt.stagePlan.every((stage) => stage.willExecute === false))), "real install plan stage plans must stay non-executing");
    assert(realPlan.plan.cacheRoot, "real install plan should expose cache root");
    assert(realPlan.plan.steps.some((step) => step.attempts.some((attempt) => attempt.operation?.cachePlan)), "real install plan should expose cache plans");
    assert(realPlan.plan.workOrder.items.every((item) => item.canExecute === false && item.willExecute === false), "real install plan work items should be non-executing");
    assert(realPlan.plan.lockPlan?.mode === "real-install-run-lock-plan", "real install plan should expose a non-executing run lock plan");
    assert(realPlan.plan.lockPlan?.canAcquire === false && realPlan.plan.lockPlan?.willAcquire === false, "real install run lock plan must not acquire a lock while blocked");
    assert(realPlan.plan.lockPlan?.runtimeGuarantees?.willMutateSystem === false, "real install run lock plan should guarantee no mutation");
    assert(realPlan.plan.executorTranscript?.mode === "real-install-executor-transcript", "real install plan should expose executor transcript");
    assert(realPlan.plan.executorTranscript?.willExecute === true, "real install executor transcript should describe the gated execution path");
    assert(realPlan.plan.executorTranscript?.transcript?.[0]?.stage === "lock", "real install executor transcript should start with lock");
    assert(realPlan.plan.executorTranscript?.transcript?.[1]?.stage === "fresh-check", "real install executor transcript should run fresh check before stages");
    assert(realPlan.plan.executorTranscript?.transcript?.at(-1)?.stage === "release-lock", "real install executor transcript should release lock last");
    assert(realPlan.plan.executorTranscript?.transcript?.some((stage) => stage.stage === "completion-check"), "real install executor transcript should include completion check");
    assert(realPlan.plan.executorHandlerMap?.mode === "real-install-executor-handler-map", "real install plan should expose executor handler map");
    assert(realPlan.plan.executorHandlerMap?.missingHandlerStages?.length === 0, "real install handler map should cover every transcript stage");
    assert(realPlan.plan.executorHandlerMap?.handlers?.install?.handlerName === "runSilentInstallerHandler", "install stages should map to silent installer handler");
    assert(realPlan.plan.executorHandlerMap?.handlers?.["npm-install"]?.handlerName === "runNpmGlobalInstallHandler", "npm stages should map to npm global install handler");
    assert(realPlan.plan.executorDispatchPlan?.mode === "real-install-executor-dispatch-plan", "real install plan should expose executor dispatch plan");
    assert(realPlan.plan.executorDispatchPlan?.canDispatch === true && realPlan.plan.executorDispatchPlan?.willExecute === true, "real install executor dispatch should describe the gated execution path");
    assert(realPlan.plan.executorDispatchPlan?.summary?.dispatchStageCount === realPlan.plan.executorTranscript.stageCount, "real install executor dispatch should cover every transcript stage");
    const realPlanDispatchRows = realPlan.plan.executorDispatchPlan?.dispatchRows || [];
    assert(
      !realPlanDispatchRows.some((row) => row.stage === "install") ||
        realPlanDispatchRows.some((row) => row.stage === "install" && row.handlerName === "runSilentInstallerHandler"),
      "real install dispatch should bind planned install stages to installer handler",
    );
    assert(realPlan.plan.executorDispatchPlan?.dispatchRows?.some((row) => row.stage === "npm-install" && row.handlerName === "runNpmGlobalInstallHandler"), "real install dispatch should bind npm stages to npm handler");
    assert(realPlan.plan.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "real install plan should expose executor handler registry");
    assert(realPlan.plan.executorHandlerRegistry?.missingRegisteredStages?.length === 0, "real install plan handler registry should cover every stage");
    assert(realPlan.plan.executorRuntimePlan?.mode === "real-install-executor-runtime-plan", "real install plan should expose executor runtime skeleton");
    assert(realPlan.plan.executorRuntimePlan?.canDispatch === false && realPlan.plan.executorRuntimePlan?.willExecute === false, "real install executor runtime must stay non-dispatching");
    assert(realPlan.plan.executorRuntimePlan?.summary?.dispatchStageCount === realPlan.plan.executorDispatchPlan.summary.dispatchStageCount, "real install executor runtime should cover every dispatch stage");
    assert(realPlan.plan.commandExecutionBoundaryPlan?.mode === "real-command-execution-boundary-plan", "real install plan should expose command execution boundary plan");
    assert(realPlan.plan.commandExecutionBoundaryPlan?.summary?.rowCount >= 1, "real install command boundary should include command handoff rows");
    assert(realPlan.plan.commandExecutionBoundaryPlan?.summary?.installerRowCount >= 1 || realPlan.plan.commandExecutionBoundaryPlan?.summary?.npmRowCount >= 1, "real install command boundary should include installer or npm rows for current missing items");
    assert(realPlan.plan.commandExecutionBoundaryPlan?.rows?.some((row) => row.stage === "verify" && row.allowlist?.policy === "post-install-verify-read-only"), "real install command boundary should keep verify rows read-only");
    assert(realPlan.plan.commandRunnerPreflightPlan?.mode === "guarded-real-command-runner-preflight-plan", "real install plan should expose guarded command runner preflight plan");
    assert(realPlan.plan.commandRunnerPreflightPlan?.summary?.rowCount === realPlan.plan.commandExecutionBoundaryPlan?.summary?.rowCount, "real install runner preflight should cover command boundary rows");
    assert(realPlan.plan.commandRunnerPreflightPlan?.rows?.every((row) => row.willSpawn === false), "real install runner preflight must not spawn commands");
    assert(realPlan.plan.commandLogPreparationPlan?.mode === "guarded-real-command-log-preparation-plan", "real install plan should expose command log preparation plan");
    assert(realPlan.plan.commandLogPreparationPlan?.summary?.rowCount === realPlan.plan.commandRunnerPreflightPlan?.summary?.rowCount, "real install command log preparation should cover runner preflight rows");
    assert(realPlan.plan.commandLogPreparationPlan?.runtimeGuarantees?.willMutateSystem === false, "real install command log preparation must not mutate system");
    assert(realPlan.plan.commandSpawnGatePlan?.mode === "guarded-real-command-spawn-gate-plan", "real install plan should expose command spawn gate plan");
    assert(realPlan.plan.commandSpawnGatePlan?.summary?.rowCount === realPlan.plan.commandLogPreparationPlan?.summary?.rowCount, "real install command spawn gate should cover command log preparation rows");
    assert(realPlan.plan.commandSpawnGatePlan?.willSpawn === false, "real install command spawn gate must not spawn commands");
    assert(realPlan.plan.commandSpawnGatePlan?.runtimeGuarantees?.willMutateSystem === false, "real install command spawn gate must not mutate system");

    const forbiddenRealInstall = await requestStatus(baseUrl, "/api/env/install", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ ids: ["codex"], realInstall: true }),
    });
    assert(forbiddenRealInstall.status === 403, "explicit real install request should be rejected while safety gate is closed");
    assert(forbiddenRealInstall.payload.plan?.executor?.implemented === true, "rejected real install request should expose implemented gated executor state");
    assert(forbiddenRealInstall.payload.plan?.willExecute === false, "rejected real install request should include non-executing plan");
    assert(forbiddenRealInstall.payload.plan?.workOrder?.willExecute === false, "rejected real install request should include a non-executing work order");
    assert(forbiddenRealInstall.payload.plan?.fallbackPlan?.willExecute === false, "rejected real install request should include a non-executing fallback plan");
    assert(forbiddenRealInstall.payload.plan?.runnerPlan?.willExecute === false, "rejected real install request should include a non-executing runner plan");
    assert(forbiddenRealInstall.payload.plan?.transactionPlan?.willExecute === false, "rejected real install request should include a non-executing transaction plan");
    assert(forbiddenRealInstall.payload.plan?.runnerAudit?.willExecute === false, "rejected real install request should include a non-executing runner audit");
    assert(forbiddenRealInstall.payload.plan?.executorStageAudit?.willExecute === false, "rejected real install request should include a non-executing executor stage audit");
    assert(forbiddenRealInstall.payload.plan?.lockPlan?.willAcquire === false, "rejected real install request should include a non-acquiring run lock plan");
    assert(forbiddenRealInstall.payload.plan?.executorTranscript?.willExecute === true, "rejected real install request should preserve gated executor transcript planning");
    assert(forbiddenRealInstall.payload.plan?.executorDispatchPlan?.willExecute === true, "rejected real install request should preserve gated executor dispatch planning");
    assert(forbiddenRealInstall.payload.plan?.executorRuntimePlan?.willExecute === false, "rejected real install request should include a non-executing executor runtime skeleton");
    assert(forbiddenRealInstall.payload.lockPlan?.mode === "real-install-run-lock-plan", "rejected real install request should expose the blocked run lock plan");
    assert(forbiddenRealInstall.payload.job?.mode === "real-install-blocked", "rejected real install request should create a blocked real-install job snapshot");
    assert(forbiddenRealInstall.payload.job?.status === "failed", "blocked real-install job should fail closed");
    assert(forbiddenRealInstall.payload.job?.resumeState === "not-started", "blocked real-install job should remain not-started");
    assert(forbiddenRealInstall.payload.job?.realInstallBlocked === true, "blocked real-install job should mark realInstallBlocked");
    assert(forbiddenRealInstall.payload.job?.runId, "blocked real-install job should expose a run id");
    assert(forbiddenRealInstall.payload.job?.snapshotPath, "blocked real-install job should expose a snapshot path");
    assert(forbiddenRealInstall.payload.job?.realInstallLockPlan?.willAcquire === false, "blocked real-install job should preserve non-acquiring lock plan");
    assert(forbiddenRealInstall.payload.job?.realInstallPlan?.runId === forbiddenRealInstall.payload.job?.runId, "blocked real-install plan should be bound to the job run id");
    const forbiddenSnapshotStat = await fs.stat(forbiddenRealInstall.payload.job.snapshotPath);
    assert(forbiddenSnapshotStat.isFile(), "blocked real-install job snapshot should exist on disk");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.mode === "real-install-blocked-snapshot", "rejected real install request should include a blocked snapshot");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.realInstallBlocked === true, "blocked snapshot should mark real install as blocked");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.reason === "user-authorization-missing", "blocked snapshot should expose authorization blocker");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.willExecute === false, "blocked snapshot must remain non-executing");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.blockedStageCount === forbiddenRealInstall.payload.plan?.runnerPlan?.stageCount, "blocked snapshot should report every runner stage blocked");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorStageAudit?.mode === "real-install-executor-stage-audit", "blocked snapshot should preserve executor stage audit");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorAuditFailedCheckCount === forbiddenRealInstall.payload.plan?.executorStageAudit?.summary?.failedCheckCount, "blocked snapshot should summarize executor audit failures");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorTranscript?.mode === "real-install-executor-transcript", "blocked snapshot should preserve executor transcript");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorTranscriptStageCount === forbiddenRealInstall.payload.plan?.executorTranscript?.stageCount, "blocked snapshot should summarize executor transcript stages");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorHandlerMap?.mode === "real-install-executor-handler-map", "blocked snapshot should preserve executor handler map");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorDispatchPlan?.mode === "real-install-executor-dispatch-plan", "blocked snapshot should preserve executor dispatch plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorDispatchStageCount === forbiddenRealInstall.payload.plan?.executorDispatchPlan?.summary?.dispatchStageCount, "blocked snapshot should summarize executor dispatch stages");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorDispatchMissingHandlerStageCount === 0, "blocked snapshot should report no missing executor dispatch handlers");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorHandlerRegistry?.mode === "real-install-executor-handler-registry", "blocked snapshot should preserve executor handler registry");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorHandlerRegistryMissingStageCount === 0, "blocked snapshot should report no missing registered handler stages");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.executorRuntimePlan?.mode === "real-install-executor-runtime-plan", "blocked snapshot should preserve executor runtime skeleton");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.executorRuntimeStageCount === forbiddenRealInstall.payload.plan?.executorRuntimePlan?.summary?.dispatchStageCount, "blocked snapshot should summarize executor runtime stages");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.commandExecutionBoundaryPlan?.mode === "real-command-execution-boundary-plan", "blocked snapshot should preserve command execution boundary plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandBoundaryRowCount === forbiddenRealInstall.payload.plan?.commandExecutionBoundaryPlan?.summary?.rowCount, "blocked snapshot should summarize command boundary rows");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandBoundaryFailedGateCount === forbiddenRealInstall.payload.plan?.commandExecutionBoundaryPlan?.summary?.failedGateCount, "blocked snapshot should summarize command boundary failed gates");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.commandRunnerPreflightPlan?.mode === "guarded-real-command-runner-preflight-plan", "blocked snapshot should preserve guarded command runner preflight plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandRunnerPreflightRowCount === forbiddenRealInstall.payload.plan?.commandRunnerPreflightPlan?.summary?.rowCount, "blocked snapshot should summarize guarded command runner preflight rows");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandRunnerPreflightBlockerCount === forbiddenRealInstall.payload.plan?.commandRunnerPreflightPlan?.summary?.blockerCount, "blocked snapshot should summarize guarded command runner preflight blockers");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.commandLogPreparationPlan?.mode === "guarded-real-command-log-preparation-plan", "blocked snapshot should preserve command log preparation plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandLogPreparationRowCount === forbiddenRealInstall.payload.plan?.commandLogPreparationPlan?.summary?.rowCount, "blocked snapshot should summarize command log preparation rows");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandLogPreparationBlockerCount === forbiddenRealInstall.payload.plan?.commandLogPreparationPlan?.summary?.blockerCount, "blocked snapshot should summarize command log preparation blockers");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.commandSpawnGatePlan?.mode === "guarded-real-command-spawn-gate-plan", "blocked snapshot should preserve command spawn gate plan");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandSpawnGateRowCount === forbiddenRealInstall.payload.plan?.commandSpawnGatePlan?.summary?.rowCount, "blocked snapshot should summarize command spawn gate rows");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.summary?.commandSpawnGateBlockerCount === forbiddenRealInstall.payload.plan?.commandSpawnGatePlan?.summary?.blockerCount, "blocked snapshot should summarize command spawn gate blockers");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willDownload === false, "blocked snapshot should guarantee no download");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willRunInstaller === false, "blocked snapshot should guarantee no installer execution");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willRunNpmInstall === false, "blocked snapshot should guarantee no npm install");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willRepairPath === false, "blocked snapshot should guarantee no PATH repair");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.guarantees?.willMutateSystem === false, "blocked snapshot should guarantee no system mutation");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.resume?.state === "blocked-before-start", "blocked snapshot should not be resumable before real install starts");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.transaction?.planned === true, "blocked snapshot should expose transaction planning");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.transaction?.willWrite === false, "blocked snapshot transaction plan must not write");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.sourcePolicy?.domesticFirst === true, "blocked snapshot should preserve domestic-first source policy");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.sourcePolicy?.fallbackAfterFailureOnly === true, "blocked snapshot should preserve fallback-after-failure policy");
    assert(forbiddenRealInstall.payload.blockedSnapshot?.authorizationTicket?.issued === false, "blocked snapshot should preserve non-issued authorization ticket for unauthorized real install");
    const blockedInstallStages = forbiddenRealInstall.payload.blockedSnapshot?.items
      ?.flatMap((item) => item.attempts?.flatMap((attempt) => attempt.stages?.filter((stage) => stage.name === "install") || []) || []) || [];
    assert(blockedInstallStages.every((stage) => ["msi", "exe"].includes(stage.exitCodePolicy?.kind)), "blocked snapshot API should preserve installer exit code policies when install stages are present");
    const blockedNpmStages = forbiddenRealInstall.payload.blockedSnapshot?.items
      ?.flatMap((item) => item.attempts?.flatMap((attempt) => attempt.stages?.filter((stage) => stage.name === "npm-install") || []) || []) || [];
    assert(blockedNpmStages.every((stage) => stage.exitCodePolicy?.kind === "npm"), "blocked snapshot API should preserve npm exit code policies when npm stages are present");
    assert(blockedNpmStages.every((stage) => stage.decisionPlan?.mode === "real-install-stage-decision-plan"), "blocked snapshot API should preserve npm stage decision plans when npm stages are present");
    const blockedCodexStage = forbiddenRealInstall.payload.blockedSnapshot?.items
      ?.find((item) => item.itemId === "codex")
      ?.attempts?.[0]
      ?.stages?.find((stage) => stage.name === "npm-install");
    if (blockedCodexStage) {
      assert(blockedCodexStage.exitCodePolicy?.kind === "npm", "blocked snapshot API should preserve codex npm exit code policy");
      assert(blockedCodexStage.decisionPlan?.mode === "real-install-stage-decision-plan", "blocked snapshot API should preserve codex stage decision plan");
    } else {
      assert(forbiddenRealInstall.payload.plan?.summary?.installCount === 0, "blocked snapshot may omit codex npm stage only when the current environment has no install candidates");
    }

    const forbiddenAuthorizedRealInstall = await requestStatus(baseUrl, "/api/env/install", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({
        ids: ["codex"],
        realInstall: true,
        authorizationPreview: true,
        userAuthorized: true,
        executorEnabled: true,
      }),
    });
    assert(forbiddenAuthorizedRealInstall.status === 403, "authorized preview real install request should still be rejected");
    assert(forbiddenAuthorizedRealInstall.payload.plan?.executor?.authorizationMode === "preview-only", "rejected authorized real install should expose preview-only authorization mode");
    assert(forbiddenAuthorizedRealInstall.payload.plan?.executor?.userAuthorized === true, "rejected authorized real install should reflect authorization preview state");
    assert(forbiddenAuthorizedRealInstall.payload.plan?.authorizationTicket?.issued === true, "rejected authorized real install should include preview authorization ticket");
    assert(forbiddenAuthorizedRealInstall.payload.blockedSnapshot?.authorizationTicket?.issued === true, "rejected authorized real install blocked snapshot should preserve preview authorization ticket");
    assert(forbiddenAuthorizedRealInstall.payload.job?.mode === "real-install-blocked", "rejected authorized real install should also create a blocked job snapshot");
    assert(forbiddenAuthorizedRealInstall.payload.job?.realInstallLockPlan?.willAcquire === false, "rejected authorized real install job should keep lock non-acquiring");
    assert(forbiddenAuthorizedRealInstall.payload.plan?.willExecute === false, "rejected authorized real install must remain non-executing");

    const ids = manifest.manifest.items.map((item) => item.id);
    const blocked = await requestStatus(baseUrl, "/api/env/install", {
      method: "POST",
      body: JSON.stringify({ ids }),
    });
    assert(blocked.status === 401, "install without token should be rejected");

    const install = await requestJson(baseUrl, "/api/env/install", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ ids }),
    });
    assert(install.job.id, "install should return a job id");
    assert(install.job.runId, "install should return a run id");
    assert(Object.hasOwn(install.job, "currentItemName"), "install job should expose current item display name");

    const duplicateInstall = await requestStatus(baseUrl, "/api/env/install", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ ids }),
    });
    assert(duplicateInstall.status === 409, "parallel install should be rejected");
    assert(duplicateInstall.payload.activeJob?.id === install.job.id, "parallel install rejection should expose active job");

    const completed = await waitForJob(baseUrl, install.job.id, token);
    assert(completed.status === "completed", "job should complete");
    assert(completed.runId === install.job.runId, "completed job should preserve run id");
    assert(completed.resumeState === "completed", "completed job should expose resume state");
    assert(completed.progress === 100, "job should reach 100%");
    assert(Object.hasOwn(completed, "currentItemName"), "completed job should preserve current item display name field");
    assert(completed.expandedTargetIds.length === 9, "full install should expand to all manifest items");
    assert(completed.items.length === 9, "job should return all requested item states");
    assert(completed.realInstallEnabled === false, "job must remain dry-run");
    assert(completed.items.every((item) => item.recovery), "job items should expose recovery metadata");
    assert(completed.completionCheck, "completed job should expose completion check snapshot");
    assert(completed.completionCheck.manifestVersion === manifest.manifest.version, "completion check should preserve manifest version");
    assert(completed.completionCheck.summary.total === 9, "completion check should expose summary total");
    assert(completed.completionCheck.summary.requiredTotal === 7, "completion check should keep 7 required P0 items");
    assert(Array.isArray(completed.completionCheck.results) && completed.completionCheck.results.length === 9, "completion check should expose recheck results");
    assert(
      completed.events.some((event) => event.state === "completion-check"),
      "job events should record completion recheck",
    );
    const installItems = completed.items.filter((item) => item.state !== "skipped");
    assert(completed.items.every((item) => Array.isArray(item.sourceAttempts)), "job items should expose source attempt arrays");
    if (installItems.length > 0) {
      assert(installItems.every((item) => item.sourceAttempts.length >= 1), "install queue items should expose source attempts");
      assert(installItems.every((item) => item.sourceAttempts[0].source === "domestic"), "domestic source should be attempted first for install queue items");
      assert(installItems.some((item) => item.sourceAttempts.some((attempt) => attempt.source === "global")), "fallback/global source attempts should be planned");
      assert(
        installItems.some((item) => item.sourceAttempts.some((attempt) => (
          attempt.source === "global" &&
          ["standby-fallback", "fallback-after-primary-unready"].includes(attempt.result)
        ))),
        "fallback/global source attempts should preserve fallback status",
      );
    } else {
      assert(completed.completionCheck.summary.ready === true, "dry-run may skip the install queue only when the completion recheck is ready");
      assert(completed.items.every((item) => item.state === "skipped"), "ready environments should mark every dry-run item skipped");
    }
    assert(
      completed.items.every((item) => item.verifyResult && typeof item.verifyResult.checkedAt === "string"),
      "completed job items should expose structured verify results",
    );
    assert(
      completed.items
        .filter((item) => item.state === "installed_verified")
        .every((item) => item.verifyResult.ok === true && item.verifyResult.mode === "dry-run" && item.verifyResult.verify),
      "installed items should record successful dry-run verify results",
    );
    assert(
      completed.items
        .filter((item) => item.state === "skipped")
        .every((item) => item.verifyResult.ok === true && item.verifyResult.mode === "precheck-skip"),
      "skipped items should record successful precheck verify results",
    );
    const primaryUnreadyInstallItems = installItems.filter((item) => (
      item.sourceAttempts[0]?.result !== "ready" &&
      item.sourceAttempts.some((attempt) => attempt.source === "global")
    ));
    if (primaryUnreadyInstallItems.length > 0) {
      assert(
        completed.events.some((event) => event.source === "global"),
        "job events should record automatic fallback to global source when a selected domestic source is not ready",
      );
    }
    if (installItems.length > 0) {
      assert(completed.events.some((event) => Array.isArray(event.missingBeforeRealInstall)), "job should expose missing real-install safety fields");
    } else {
      assert(completed.events.some((event) => event.state === "completion-check" && event.ready === true), "ready dry-run jobs should expose a successful completion recheck event");
    }
    assert(completed.snapshotPath, "job should expose a snapshot path");
    const snapshotStat = await fs.stat(completed.snapshotPath);
    assert(snapshotStat.isFile(), "job snapshot should exist on disk");

    const latestJobs = await requestJson(baseUrl, "/api/env/jobs/latest", {
      headers: { "x-ai-toolbox-token": token },
    });
    assert(Array.isArray(latestJobs.runs), "latest jobs should return runs");
    assert(latestJobs.runs.some((run) => run.runId === completed.runId), "latest jobs should include completed run");
    assert(latestJobs.runs.some((run) => run.runId === forbiddenRealInstall.payload.job.runId && run.mode === "real-install-blocked"), "latest jobs should include blocked real-install run snapshots");

    const failedInstall = await requestJson(baseUrl, "/api/env/install", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
      body: JSON.stringify({ ids: ["codex"], simulateFailureIds: ["codex"] }),
    });
    assert(failedInstall.job.simulateFailureIds.includes("codex"), "install job should expose requested dry-run failure simulation");
    const blockedResumeDuringInstall = await requestStatus(baseUrl, `/api/env/jobs/${failedInstall.job.runId}/resume`, {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
    });
    assert(blockedResumeDuringInstall.status === 409, "resume should be rejected while another install job is active");
    assert(blockedResumeDuringInstall.payload.activeJob?.id === failedInstall.job.id, "resume rejection should expose active job");
    const failed = await waitForJob(baseUrl, failedInstall.job.id, token);
    assert(failed.status === "failed", "simulated install should fail");
    assert(failed.resumeState === "retryable", "simulated failure should be retryable");
    assert(failed.runId === failedInstall.job.runId, "failed job should preserve run id");
    assert(
      JSON.stringify(failed.requestedTargetIds) === JSON.stringify(["codex"]),
      "failed codex job should preserve the originally requested target",
    );
    assert(
      JSON.stringify(failed.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "failed codex job should include node/npm dependencies",
    );
    assert(
      JSON.stringify(failed.dependencyTargetIds) === JSON.stringify(["node", "npm"]),
      "failed codex job should mark node/npm as dependency targets",
    );
    assert(failed.items.some((item) => item.id === "codex" && item.state === "failed" && item.simulated === true), "failed job should persist the simulated codex failure item");
    const failedCodex = failed.items.find((item) => item.id === "codex" && item.state === "failed");
    assert(
      failedCodex.verifyResult?.ok === false && failedCodex.verifyResult.mode === "dry-run",
      "failed codex item should record failed dry-run verify result",
    );
    assert(failed.events.some((event) => event.itemId === "codex" && event.state === "failed" && event.simulated === true), "failed job should record simulated failure event");
    const failedSnapshotStat = await fs.stat(failed.snapshotPath);
    assert(failedSnapshotStat.isFile(), "failed job snapshot should exist on disk");

    const resumed = await requestJson(baseUrl, `/api/env/jobs/${failed.runId}/resume`, {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
    });
    assert(resumed.resumed === true, "resume should start a repair run");
    assert(resumed.targetIds.length === 1 && resumed.targetIds[0] === "codex", "resume should target failed items only");
    assert(resumed.job.resumeFromRunId === failed.runId, "resume job should point to previous run");
    const resumedCompleted = await waitForJob(baseUrl, resumed.job.id, token);
    assert(resumedCompleted.status === "completed", "resumed job should complete");
    assert(
      JSON.stringify(resumedCompleted.requestedTargetIds) === JSON.stringify(["codex"]),
      "resumed job should preserve the originally failed target",
    );
    assert(
      JSON.stringify(resumedCompleted.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]),
      "resumed codex repair should include node/npm dependencies",
    );
    assert(
      JSON.stringify(resumedCompleted.dependencyTargetIds) === JSON.stringify(["node", "npm"]),
      "resumed codex repair should mark node/npm as dependency targets",
    );

    const logs = await requestJson(baseUrl, "/api/logs/latest", {
      headers: { "x-ai-toolbox-token": token },
    });
    assert(Array.isArray(logs.logs), "logs should be an array");
    assert(logs.logs.length > 0, "logs should include sidecar activity");

    const diagnostics = await requestJson(baseUrl, "/api/diagnostics/export", {
      method: "POST",
      headers: { "x-ai-toolbox-token": token },
    });
    assert(diagnostics.filePath, "diagnostics should return a file path");
    assert(diagnostics.installRunsDir, "diagnostics should expose install runs dir");
    assert(Array.isArray(diagnostics.installRuns), "diagnostics should include install runs");
    assert(diagnostics.installRuns.some((run) => run.runId === completed.runId), "diagnostics should include completed run snapshot");
    assert(diagnostics.installRuns.some((run) => run.runId === forbiddenRealInstall.payload.job.runId && run.realInstallBlocked === true), "diagnostics should include blocked real-install run snapshot");
    assert(diagnostics.diagnosticsBundleDir, "diagnostics should expose a complete diagnostics bundle directory");
    assert(diagnostics.summaryPath, "diagnostics should expose SUMMARY.txt path");
    assert(diagnostics.runtimeArtifactsPath, "diagnostics should expose runtime-artifacts.json path");
    assert(diagnostics.runtimeArtifacts?.mode === "sidecar-diagnostics-runtime-artifacts", "diagnostics should include runtime artifact summary");
    const reportStat = await fs.stat(diagnostics.filePath);
    assert(reportStat.isFile(), "diagnostics report should exist on disk");
    const summaryStat = await fs.stat(diagnostics.summaryPath);
    assert(summaryStat.isFile(), "diagnostics SUMMARY.txt should exist on disk");
    const runtimeArtifactsStat = await fs.stat(diagnostics.runtimeArtifactsPath);
    assert(runtimeArtifactsStat.isFile(), "diagnostics runtime-artifacts.json should exist on disk");
    const copiedAppLogStat = await fs.stat(path.join(diagnostics.diagnosticsBundleDir, "app.log"));
    assert(copiedAppLogStat.isFile(), "diagnostics bundle should copy app.log");
    for (const artifactDir of ["install-runs", "real-run-locks", "command-logs", "handler-transactions"]) {
      const stat = await fs.stat(path.join(diagnostics.diagnosticsBundleDir, artifactDir));
      assert(stat.isDirectory(), `diagnostics bundle should include ${artifactDir} directory even when it is empty`);
    }
    const summaryText = await fs.readFile(diagnostics.summaryPath, "utf8");
    assert(summaryText.includes("InstallRunsCopied=true"), "diagnostics summary should record copied install runs");
    assert(summaryText.includes("AppLogCopied=true"), "diagnostics summary should record copied app log");
    const logStat = await fs.stat(path.join(runtimeDir, "app.log"));
    assert(logStat.isFile(), "app.log should exist on disk");

    console.log("PASS sidecar dev API dry-run verified");
  } finally {
    await new Promise((resolve) => sidecar.server.close(resolve));
    await fs.rm(runtimeDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`FAIL ${error.message}`);
  process.exitCode = 1;
});
