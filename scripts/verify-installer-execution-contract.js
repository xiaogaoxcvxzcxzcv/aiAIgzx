const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");

const {
  buildDownloadCachePlan,
  buildInstallerExecutionContract,
  buildInstallerSpawnExecutionPlan,
  runFixtureInstallPipeline,
  runFixtureSourceAttemptSequence,
  runInstallerSpawnFixture,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime", "verify-installer-execution-contract");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function createLocalFixtureServer(routes = {}) {
  const server = http.createServer((request, response) => {
    const route = routes[request.url] || routes["*"];
    if (!route) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("not found");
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

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const contract = buildInstallerExecutionContract();
  assert(contract.mode === "installer-execution-contract", "installer execution contract should expose canonical mode");
  assert(contract.realExecutor.implemented === false, "real installer executor should remain unimplemented");
  assert(contract.realExecutor.canRunInstaller === false, "real installer execution should remain blocked");
  assert(contract.realExecutor.canRunNpmInstall === false, "npm global install execution should remain blocked");
  assert(contract.realExecutor.canRepairPath === false, "PATH repair execution should remain blocked");
  assert(contract.realExecutor.willMutateSystem === false, "real executor contract should not mutate system");
  assert(contract.fixtureExecutor.fixtureOnly === true, "fixture executor should be fixture-only");
  assert(contract.fixtureExecutor.enabledByDefault === false, "fixture executor should be disabled by default");
  assert(contract.fixtureExecutor.requiresExplicitEnablement === true, "fixture executor should require explicit enablement");
  assert(JSON.stringify(contract.fixtureExecutor.allowedStages) === JSON.stringify(["download", "checksum", "fixture-install", "fixture-verify"]), "fixture executor should expose ordered stages");
  assert(contract.invariants.includes("checksum must pass before any install stage"), "contract should require checksum before install");

  const fixtureContent = "installer execution contract fixture\n";
  const fixtureHash = sha256(fixtureContent);
  const localServer = await createLocalFixtureServer({
    "/installer.txt": {
      body: fixtureContent,
      contentType: "text/plain; charset=utf-8",
    },
  });

  try {
    const fixtureRoot = path.join(runtimeDir, "fixture-root");
    const markerPath = path.join(fixtureRoot, "installed.marker");
    const scriptPath = path.join(fixtureRoot, "fake-installer.js");
    await fs.mkdir(fixtureRoot, { recursive: true });
    await fs.writeFile(
      scriptPath,
      [
        "const fs = require('node:fs');",
        "fs.writeFileSync('installed.marker', 'installed\\n', 'utf8');",
        "console.log('fixture installer executed');",
      ].join("\n"),
      "utf8",
    );

    const cachePlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: `${localServer.baseUrl}/installer.txt`,
        fileName: "fixture-installer.txt",
        checksum: { type: "sha256", value: fixtureHash },
      },
    }, path.join(fixtureRoot, "cache"));
    const commandPlan = {
      kind: "node-fixture",
      command: process.execPath,
      args: ["fake-installer.js"],
      timeoutMs: 12000,
    };

    const blockedSpawn = await runInstallerSpawnFixture(commandPlan, {
      fixtureRoot,
      allowFixtureRuntimeHost: true,
    });
    assert(blockedSpawn.ok === false, "fixture installer spawn should be disabled by default");
    assert(blockedSpawn.willExecute === false, "disabled fixture spawn must not execute");
    assert(blockedSpawn.reason === "spawn: fixture execution disabled", "disabled fixture spawn should explain enablement gate");
    assert(await fileExists(markerPath) === false, "disabled fixture spawn must not create marker");

    const outsidePlan = buildInstallerSpawnExecutionPlan({
      kind: "node-fixture",
      command: process.execPath,
      args: [path.join(runtimeDir, "outside-installer.js")],
      timeoutMs: 12000,
    }, {
      fixtureRoot,
      fixtureExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
    });
    assert(outsidePlan.canSpawn === false, "fixture spawn should reject scripts outside fixture root");
    assert(outsidePlan.blockers.includes("spawn: command must be inside fixture root"), "outside fixture script should hit boundary blocker");

    const blockedPipeline = await runFixtureInstallPipeline({
      fixtureRoot,
      cachePlan,
      commandPlan,
      verifyPlan: { markerPath: "installed.marker" },
    }, {
      fixtureRoot,
      fixtureExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
      maxRedirects: 1,
    });
    assert(blockedPipeline.ok === false, "fixture install pipeline should not download by default");
    assert(blockedPipeline.reason === "lock:run-lock: fixture lock disabled", "fixture install pipeline should fail closed before download without run lock");
    assert(blockedPipeline.stages.length === 1 && blockedPipeline.stages[0].name === "lock", "blocked fixture pipeline should stop at run lock gate");
    assert(await fileExists(markerPath) === false, "blocked fixture pipeline must not create marker");

    const pipeline = await runFixtureInstallPipeline({
      fixtureRoot,
      cachePlan,
      commandPlan,
      verifyPlan: { markerPath: "installed.marker" },
    }, {
      fixtureRoot,
      downloadEnabled: true,
      fixtureRunLockEnabled: true,
      fixtureExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
      maxRedirects: 1,
    });
    assert(pipeline.ok === true, "fixture install pipeline should complete when explicitly enabled");
    assert(pipeline.reason === "fixture-install-verified", "fixture install pipeline should verify marker after fixture install");
    assert(JSON.stringify(pipeline.stages.map((stage) => stage.name)) === JSON.stringify(["lock", "download", "checksum", "install", "verify"]), "fixture install pipeline should preserve lock, download, checksum, install, verify order");
    assert(pipeline.stages.find((stage) => stage.name === "lock")?.ok === true, "run lock stage should pass before download");
    assert(pipeline.stages.find((stage) => stage.name === "checksum")?.ok === true, "checksum stage should pass before install");
    assert(pipeline.stages.find((stage) => stage.name === "install")?.willExecute === true, "only fixture install stage should execute a process");
    assert(pipeline.stages.find((stage) => stage.name === "verify")?.ok === true, "verify stage should pass after fixture install");
    assert(await fileExists(markerPath) === true, "enabled fixture pipeline should create marker inside fixture root");

    const fallbackRoot = path.join(runtimeDir, "fallback-root");
    await fs.mkdir(fallbackRoot, { recursive: true });
    await fs.writeFile(
      path.join(fallbackRoot, "fake-installer.js"),
      [
        "const fs = require('node:fs');",
        "fs.writeFileSync('fallback.marker', 'installed\\n', 'utf8');",
        "console.log('fallback fixture installer executed');",
      ].join("\n"),
      "utf8",
    );
    const domesticCachePlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: `${localServer.baseUrl}/installer.txt`,
        fileName: "domestic-installer.txt",
        checksum: { type: "sha256", value: "0".repeat(64) },
      },
    }, path.join(fallbackRoot, "cache"));
    const globalCachePlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: `${localServer.baseUrl}/installer.txt`,
        fileName: "global-installer.txt",
        checksum: { type: "sha256", value: fixtureHash },
      },
    }, path.join(fallbackRoot, "cache"));
    const sequence = await runFixtureSourceAttemptSequence({
      fixtureRoot: fallbackRoot,
      sourceOrder: ["domestic", "global"],
      attempts: [
        {
          source: "domestic",
          sourcePriority: "primary",
          pipelinePlan: {
            cachePlan: domesticCachePlan,
            commandPlan,
            verifyPlan: { markerPath: "fallback.marker" },
          },
        },
        {
          source: "global",
          sourcePriority: "fallback",
          pipelinePlan: {
            cachePlan: globalCachePlan,
            commandPlan,
            verifyPlan: { markerPath: "fallback.marker" },
          },
        },
      ],
    }, {
      fixtureRoot: fallbackRoot,
      downloadEnabled: true,
      fixtureRunLockEnabled: true,
      fixtureExecutionEnabled: true,
      allowFixtureRuntimeHost: true,
      maxRedirects: 1,
    });
    assert(sequence.ok === true, "fixture source sequence should recover through fallback");
    assert(sequence.selectedSource === "global", "fixture source sequence should select global after domestic checksum failure");
    assert(sequence.fallbackUsed === true, "fixture source sequence should report fallback usage");
    assert(sequence.attempts[0].source === "domestic" && sequence.attempts[0].ok === false, "fixture source sequence should fail domestic first");
    assert(sequence.attempts[0].reason.includes("checksum-mismatch"), "domestic failure should be checksum mismatch");
    assert(sequence.attempts[1].source === "global" && sequence.attempts[1].ok === true, "fixture source sequence should verify global fallback");
    assert(await fileExists(path.join(fallbackRoot, "fallback.marker")) === true, "fixture fallback sequence should create marker only after fallback success");

    console.log("PASS installer execution contract fixture verified");
  } finally {
    await localServer.close();
    await fs.rm(runtimeDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
