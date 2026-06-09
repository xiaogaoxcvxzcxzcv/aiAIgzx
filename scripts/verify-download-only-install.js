const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");

const { createDevSidecar } = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const runtimeDir = path.join(root, "runtime", "verify-download-only-install");
const manifestPath = path.join(runtimeDir, "manifest.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

async function fileExists(filePath) {
  return fs.stat(filePath).then((stat) => stat.isFile()).catch(() => false);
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

async function requestJson(baseUrl, pathname, token, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      "x-ai-toolbox-token": token,
      ...(options.headers || {}),
    },
  });
  const payload = await response.json();
  assert(response.ok, `${pathname} returned ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function waitForJob(baseUrl, token, jobId) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const payload = await requestJson(baseUrl, `/api/env/jobs/${jobId}`, token);
    if (payload.job.status !== "queued" && payload.job.status !== "running") {
      return payload.job;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`download-only job ${jobId} did not finish`);
}

function fixtureDownloadItem({ id, name, order, url, fileName, checksum, fallbackUrl, fallbackFileName, fallbackChecksum }) {
  return {
    id,
    name,
    required: true,
    order,
    purpose: "download-only verifier fixture",
    minimumVersion: "1.0.0",
    targetVersion: "1.0.0",
    targetVersionRequiredBeforeRealInstall: true,
    architecture: "x64",
    installScope: "user",
    requiresAdmin: false,
    dependsOn: [],
    detect: {
      command: `${id}-missing-tool --version`,
      versionPattern: "(\\d+\\.\\d+\\.\\d+)",
      timeoutMs: 1000,
    },
    install: {
      domestic: {
        type: "download",
        source: `${id}-domestic-fixture`,
        provenance: {
          referenceUrl: "http://127.0.0.1/provenance",
          verifiedAt: "2026-06-08",
          verificationMethod: "local loopback verifier fixture",
        },
        urlType: "direct",
        url,
        directUrl: url,
        fileName,
        checksum: {
          type: "sha256",
          value: checksum,
          requiredBeforeRealInstall: true,
        },
        installer: {
          type: "exe",
          args: ["/quiet"],
          argsRequiredBeforeRealInstall: true,
        },
        timeoutMs: 12000,
      },
      global: {
        type: "download",
        source: `${id}-global-fixture`,
        provenance: {
          referenceUrl: "http://127.0.0.1/provenance",
          verifiedAt: "2026-06-08",
          verificationMethod: "local loopback verifier fixture",
        },
        urlType: "direct",
        url: fallbackUrl || url,
        directUrl: fallbackUrl || url,
        fileName: fallbackFileName || fileName,
        checksum: {
          type: "sha256",
          value: fallbackChecksum || checksum,
          requiredBeforeRealInstall: true,
        },
        installer: {
          type: "exe",
          args: ["/quiet"],
          argsRequiredBeforeRealInstall: true,
        },
        timeoutMs: 12000,
      },
    },
    verify: {
      commands: [`${id}-missing-tool --version`],
      timeoutMs: 1000,
    },
    recovery: {
      retryable: true,
      resume: true,
      preserveDownloadedFile: true,
      failureMessage: `${name} fixture failed`,
    },
  };
}

function buildFixtureManifest(baseUrl, fixtureHash) {
  return {
    schemaVersion: "2026.06-env-install-plan.v1",
    version: "download-only-fixture",
    description: "Temporary manifest for download-only verifier. It never runs installers.",
    defaultSource: "domestic",
    fallbackSource: "global",
    realInstallEnabled: false,
    installPolicy: {
      userChoiceRequired: false,
      sourceOrder: ["domestic", "global"],
      requireDirectDownloadBeforeRealInstall: true,
      requireChecksumBeforeRealInstall: true,
      maxAttemptsPerSource: 1,
      resumeIncompleteRuns: true,
    },
    defaults: {
      detectTimeoutMs: 1000,
      downloadTimeoutMs: 12000,
      installTimeoutMs: 12000,
      verifyTimeoutMs: 1000,
      cacheDir: path.join(runtimeDir, "cache"),
      logDir: path.join(runtimeDir, "logs"),
    },
    items: [
      fixtureDownloadItem({
        id: "fixture-download",
        name: "Fixture Download",
        order: 10,
        url: `${baseUrl}/installer.txt`,
        fileName: "fixture-download.txt",
        checksum: fixtureHash,
      }),
      fixtureDownloadItem({
        id: "fixture-fallback",
        name: "Fixture Fallback",
        order: 20,
        url: `${baseUrl}/installer.txt`,
        fileName: "fixture-fallback-domestic.txt",
        checksum: "0".repeat(64),
        fallbackUrl: `${baseUrl}/installer.txt`,
        fallbackFileName: "fixture-fallback-global.txt",
        fallbackChecksum: fixtureHash,
      }),
      fixtureDownloadItem({
        id: "fixture-external",
        name: "Fixture External Block",
        order: 30,
        url: "https://example.com/installer.txt",
        fileName: "fixture-external.txt",
        checksum: fixtureHash,
      }),
    ],
  };
}

async function main() {
  await fs.rm(runtimeDir, { recursive: true, force: true });
  await fs.mkdir(runtimeDir, { recursive: true });

  const fixtureContent = "download-only fixture installer bytes\n";
  const fixtureHash = sha256(fixtureContent);
  const localServer = await createLocalFixtureServer({
    "/installer.txt": {
      body: fixtureContent,
      contentType: "text/plain; charset=utf-8",
    },
  });

  const token = "verify-download-only-token";
  const sidecar = createDevSidecar({
    root,
    host: "127.0.0.1",
    port: 0,
    serveStatic: false,
    token,
    runtimeDir,
    manifestPath,
  });

  try {
    await fs.writeFile(
      manifestPath,
      `${JSON.stringify(buildFixtureManifest(localServer.baseUrl, fixtureHash), null, 2)}\n`,
      "utf8",
    );

    await new Promise((resolve) => {
      sidecar.server.listen(0, "127.0.0.1", resolve);
    });
    const address = sidecar.server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const blocked = await requestJson(baseUrl, "/api/env/install", token, {
      method: "POST",
      body: JSON.stringify({ ids: ["fixture-download"], mode: "download-only" }),
    });
    assert(blocked.job?.mode === "download-only", "download-only request should create a download-only job");
    assert(blocked.job?.realInstallEnabled === false, "download-only job should keep real install disabled");
    const blockedCompleted = await waitForJob(baseUrl, token, blocked.job.id);
    assert(blockedCompleted.status === "failed", "download-only job should fail closed when download is not explicitly enabled");
    assert(blockedCompleted.downloadOnly?.enabled === false, "download-only job should record disabled download switch");
    assert(blockedCompleted.downloadOnly?.summary?.willRunInstaller === false, "download-only summary must not run installers");
    assert(blockedCompleted.downloadOnly?.summary?.willMutateSystem === false, "download-only summary must not mutate the system");
    const blockedItem = blockedCompleted.items.find((item) => item.id === "fixture-download");
    assert(blockedItem?.state === "failed", "blocked download-only item should fail");
    assert(blockedItem.sourceAttempts?.[0]?.result?.reason === "disabled", "blocked download-only item should report disabled download");
    assert(blockedItem.sourceAttempts?.[0]?.result?.willDownload === false, "blocked download-only item must not download");

    const external = await requestJson(baseUrl, "/api/env/install", token, {
      method: "POST",
      body: JSON.stringify({ ids: ["fixture-external"], mode: "download-only", downloadEnabled: true }),
    });
    const externalCompleted = await waitForJob(baseUrl, token, external.job.id);
    assert(externalCompleted.status === "failed", "download-only job should block external network by default");
    const externalItem = externalCompleted.items.find((item) => item.id === "fixture-external");
    assert(externalItem?.sourceAttempts?.[0]?.result?.reason === "external network disabled", "external URL should hit external-network gate");
    assert(externalItem?.sourceAttempts?.[0]?.result?.willDownload === false, "external URL must not be downloaded by default");

    const enabled = await requestJson(baseUrl, "/api/env/install", token, {
      method: "POST",
      body: JSON.stringify({
        ids: ["fixture-download", "fixture-fallback"],
        mode: "download-only",
        downloadEnabled: true,
        maxRedirects: 1,
        timeoutMs: 12000,
      }),
    });
    const completed = await waitForJob(baseUrl, token, enabled.job.id);
    assert(completed.status === "completed", `download-only fixture job should complete, got ${completed.status}`);
    assert(completed.mode === "download-only", "completed job should preserve download-only mode");
    assert(completed.realInstallEnabled === false, "completed download-only job should keep real install disabled");
    assert(completed.downloadOnly?.summary?.cachedCount === 2, "download-only job should cache both requested download items");
    assert(completed.downloadOnly?.summary?.failedCount === 0, "download-only success should have no failed items");
    assert(completed.downloadOnly?.summary?.willRunInstaller === false, "download-only success must not run installers");
    assert(completed.downloadOnly?.summary?.willRunNpmInstall === false, "download-only success must not run npm installs");
    assert(completed.downloadOnly?.summary?.willMutateSystem === false, "download-only success must not mutate system");
    assert(completed.completionCheck?.summary?.total === 3, "download-only completion should run final environment recheck");
    assert(completed.events?.some((event) => event.state === "completion-check"), "download-only job should log structured completion check");

    const directItem = completed.items.find((item) => item.id === "fixture-download");
    assert(directItem?.state === "downloaded_verified", "direct fixture should be downloaded and verified");
    assert(directItem.selectedSource === "domestic", "direct fixture should use domestic source first");
    assert(directItem.fallbackUsed === false, "direct fixture should not use fallback");
    assert(directItem.sourceAttempts?.[0]?.result?.ok === true, "direct domestic attempt should succeed");
    assert(directItem.sourceAttempts?.[0]?.result?.checksum?.reason === "checksum-ok", "direct domestic attempt should verify checksum");
    assert(await fileExists(directItem.cache?.filePath), "direct fixture cache file should exist");

    const fallbackItem = completed.items.find((item) => item.id === "fixture-fallback");
    assert(fallbackItem?.state === "downloaded_verified", "fallback fixture should be downloaded and verified");
    assert(fallbackItem.selectedSource === "global", "fallback fixture should select global after domestic failure");
    assert(fallbackItem.fallbackUsed === true, "fallback fixture should report fallback usage");
    assert(fallbackItem.sourceAttempts?.[0]?.source === "domestic", "fallback fixture should try domestic first");
    assert(fallbackItem.sourceAttempts?.[0]?.result?.ok === false, "fallback domestic attempt should fail");
    assert(fallbackItem.sourceAttempts?.[0]?.result?.reason === "checksum-mismatch", "fallback domestic failure should be checksum mismatch");
    assert(fallbackItem.sourceAttempts?.[1]?.source === "global", "fallback fixture should try global second");
    assert(fallbackItem.sourceAttempts?.[1]?.result?.ok === true, "fallback global attempt should succeed");
    assert(fallbackItem.sourceAttempts?.[1]?.result?.checksum?.reason === "checksum-ok", "fallback global attempt should verify checksum");
    assert(await fileExists(fallbackItem.cache?.filePath), "fallback fixture cache file should exist");
    assert(
      completed.events?.some((event) => event.itemId === "fixture-fallback" && event.state === "download_failed" && event.fallbackNext === true),
      "download-only job should log domestic failure before fallback",
    );
    assert(
      completed.events?.some((event) => event.itemId === "fixture-fallback" && event.state === "downloaded_verified" && event.fallbackUsed === true),
      "download-only job should log global fallback success",
    );

    console.log("PASS download-only one-click install cache stage verified");
  } finally {
    await new Promise((resolve) => sidecar.close(resolve));
    await localServer.close();
    await fs.rm(runtimeDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
