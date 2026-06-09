const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const {
  buildDownloadCachePlan,
  isPathInside,
  runRealInstallExecutorHandler,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const fixtureRoot = path.join(root, "runtime", "verify-real-executor-download-checksum-handler");
const cacheRoot = path.join(fixtureRoot, "cache");
const transactionRoot = path.join(fixtureRoot, "transactions");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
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

function downloadStage(cachePlan, patch = {}) {
  return {
    stage: "download",
    transcriptStageId: "fixture:download",
    itemId: "fixture-node",
    name: "Fixture Node",
    source: "domestic",
    sourcePriority: "primary",
    handlerName: "downloadInstallerToCacheHandler",
    handlerContract: "download-cache-write",
    cache: cachePlan,
    ...patch,
  };
}

function checksumStage(cachePlan) {
  return {
    stage: "checksum",
    transcriptStageId: "fixture:checksum",
    itemId: "fixture-node",
    name: "Fixture Node",
    source: "domestic",
    sourcePriority: "primary",
    handlerName: "verifyCachedInstallerChecksumHandler",
    handlerContract: "sha256-before-install",
    cache: cachePlan,
  };
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readJsonLines(filePath) {
  return fs.readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function assertTransactionLogged(handlerResult, expected = {}) {
  const transactionLog = handlerResult.transactionLog || {};
  assert(transactionLog.written === true, `${expected.label || "handler"} should write controlled transaction files`);
  assert(transactionLog.plan?.mode === "real-executor-handler-transaction-log-plan", `${expected.label || "handler"} should expose transaction log plan`);
  assert(transactionLog.plan?.willMutateSystem === false, `${expected.label || "handler"} transaction plan must not mutate system`);
  assert(transactionLog.files?.beforeSnapshot && fs.existsSync(transactionLog.files.beforeSnapshot), `${expected.label || "handler"} should write before snapshot`);
  assert(transactionLog.files?.afterSnapshot && fs.existsSync(transactionLog.files.afterSnapshot), `${expected.label || "handler"} should write after snapshot`);
  assert(transactionLog.files?.events && fs.existsSync(transactionLog.files.events), `${expected.label || "handler"} should write events jsonl`);
  const before = readJson(transactionLog.files.beforeSnapshot);
  const after = readJson(transactionLog.files.afterSnapshot);
  const events = readJsonLines(transactionLog.files.events);
  assert(before.state === "before", `${expected.label || "handler"} before snapshot should be marked before`);
  assert(after.state === "after", `${expected.label || "handler"} after snapshot should be marked after`);
  assert(events[0]?.state === "started", `${expected.label || "handler"} events should start with started`);
  assert(events.at(-1)?.state === (handlerResult.ok ? "completed" : "failed"), `${expected.label || "handler"} events should record final state`);
  if (expected.resumeHint === true) {
    assert(transactionLog.resumeHintWritten === true, `${expected.label || "handler"} should write resume hint`);
    assert(transactionLog.files?.resumeHint && fs.existsSync(transactionLog.files.resumeHint), `${expected.label || "handler"} resume hint file should exist`);
    const resumeHint = readJson(transactionLog.files.resumeHint);
    assert(resumeHint.mode === "real-executor-handler-resume-hint", `${expected.label || "handler"} resume hint should expose canonical mode`);
    assert(resumeHint.retryable === true, `${expected.label || "handler"} resume hint should be retryable`);
    assert(resumeHint.failedStage === expected.stage, `${expected.label || "handler"} resume hint should identify failed stage`);
    assert(resumeHint.reason === handlerResult.reason, `${expected.label || "handler"} resume hint should preserve reason`);
  } else {
    assert(transactionLog.resumeHintWritten === false, `${expected.label || "handler"} should not write resume hint`);
  }
}

async function main() {
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
  fs.mkdirSync(cacheRoot, { recursive: true });

  const body = Buffer.from("AI toolbox controlled handler fixture\n", "utf8");
  const expectedHash = sha256(body);
  const server = await createLocalFixtureServer({
    "/fixture-installer.exe": { body },
  });

  try {
    const operation = {
      type: "download",
      download: {
        url: `${server.baseUrl}/fixture-installer.exe`,
        fileName: "fixture-installer.exe",
        checksum: { type: "sha256", value: expectedHash },
      },
    };
    const cachePlan = buildDownloadCachePlan(operation, cacheRoot);
    assert(cachePlan.ready === true, "controlled cache plan should be ready");
    assert(isPathInside(cacheRoot, cachePlan.filePath), "controlled cache path should stay inside fixture cache");

    const download = await runRealInstallExecutorHandler(downloadStage(cachePlan), {
      options: {
        allowHandlerCacheWrite: true,
        downloadEnabled: true,
        allowExternalNetwork: false,
        handlerTransactionLoggingEnabled: true,
        handlerTransactionRoot: transactionRoot,
        maxRedirects: 1,
      },
    });
    assert(download.mode === "real-install-executor-handler-result", "download handler should return canonical handler result");
    assert(download.ok === true, "download handler should cache the loopback fixture");
    assert(download.reason === "downloaded-and-verified", "download handler should verify sha256 after caching");
    assert(download.willExecute === false, "download handler must not execute installers");
    assert(download.runtimeGuarantees.willDownload === true, "download handler should report the controlled loopback download");
    assert(download.runtimeGuarantees.willRunInstaller === false, "download handler must not run installers");
    assert(download.runtimeGuarantees.willRunNpmInstall === false, "download handler must not run npm");
    assert(download.runtimeGuarantees.willRepairPath === false, "download handler must not repair PATH");
    assert(download.runtimeGuarantees.willMutateSystem === false, "download handler must not mutate the system");
    assert(download.runtimeGuarantees.willWriteInstallLogs === true, "download handler should report controlled transaction logging when enabled");
    assert(fs.existsSync(cachePlan.filePath), "download handler should create the cached fixture file");
    assertTransactionLogged(download, { label: "download handler", stage: "download", resumeHint: false });

    const checksum = await runRealInstallExecutorHandler(checksumStage(cachePlan), {
      options: {
        checksumVerificationEnabled: true,
        handlerTransactionLoggingEnabled: true,
        handlerTransactionRoot: transactionRoot,
      },
    });
    assert(checksum.ok === true, "checksum handler should verify cached fixture");
    assert(checksum.reason === "checksum-ok", "checksum handler should report checksum-ok");
    assert(checksum.willExecute === false, "checksum handler must remain non-executing");
    assert(checksum.runtimeGuarantees.willMutateSystem === false, "checksum handler must not mutate the system");
    assert(checksum.runtimeGuarantees.willWriteInstallLogs === true, "checksum handler should report controlled transaction logging when enabled");
    assertTransactionLogged(checksum, { label: "checksum handler", stage: "checksum", resumeHint: false });

    const mismatchPlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: `${server.baseUrl}/fixture-installer.exe`,
        fileName: "fixture-mismatch.exe",
        checksum: { type: "sha256", value: "0".repeat(64) },
      },
    }, cacheRoot);
    const mismatch = await runRealInstallExecutorHandler(downloadStage(mismatchPlan, { transcriptStageId: "fixture:download-mismatch" }), {
      options: {
        allowHandlerCacheWrite: true,
        downloadEnabled: true,
        allowExternalNetwork: false,
        handlerTransactionLoggingEnabled: true,
        handlerTransactionRoot: transactionRoot,
        maxRedirects: 1,
      },
    });
    assert(mismatch.ok === false, "download handler should fail closed on checksum mismatch");
    assert(mismatch.reason === "checksum-mismatch", "download handler should report checksum mismatch");
    assert(mismatch.willExecute === false, "checksum mismatch must not execute installers");
    assert(mismatch.runtimeGuarantees.willRunInstaller === false, "checksum mismatch must not run installers");
    assert(mismatch.runtimeGuarantees.willMutateSystem === false, "checksum mismatch must not mutate the system");
    assert(mismatch.runtimeGuarantees.willWriteInstallLogs === true, "checksum mismatch should still write controlled transaction logs");
    assertTransactionLogged(mismatch, { label: "download mismatch handler", stage: "download", resumeHint: true });

    const externalPlan = buildDownloadCachePlan({
      type: "download",
      download: {
        url: "https://example.com/fixture-installer.exe",
        fileName: "external-installer.exe",
        checksum: { type: "sha256", value: expectedHash },
      },
    }, cacheRoot);
    const external = await runRealInstallExecutorHandler(downloadStage(externalPlan, { transcriptStageId: "fixture:download-external" }), {
      options: {
        allowHandlerCacheWrite: true,
        downloadEnabled: true,
        allowExternalNetwork: false,
        handlerTransactionLoggingEnabled: true,
        handlerTransactionRoot: transactionRoot,
      },
    });
    assert(external.ok === false, "download handler should block external network by default");
    assert(external.reason === "external network disabled", "download handler should report external network blocker");
    assert(external.result?.willDownload === false, "external network blocker must prevent the network request");
    assert(external.runtimeGuarantees.willMutateSystem === false, "external network blocker must not mutate the system");
    assertTransactionLogged(external, { label: "external download handler", stage: "download", resumeHint: true });

    console.log("PASS real executor download/checksum handler verified");
  } finally {
    await server.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
