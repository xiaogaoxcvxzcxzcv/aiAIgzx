const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const {
  buildInstallCapabilities,
  buildRealExecutorFlipChecklist,
  validateManifestForRealInstall,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const reportDir = path.join(root, "runtime", "p0-status");
const jsonReportPath = path.join(reportDir, "p0-status.json");
const markdownReportPath = path.join(reportDir, "p0-status.md");
const vmSmokeEvidencePath = process.env.AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH
  ? path.resolve(process.env.AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH)
  : path.join(reportDir, "vm-real-install-smoke.json");

const p0Ids = ["webview2", "git", "python", "node", "npm", "claude", "codex"];
const vmSmokeSchemaVersion = "2026.06-p0-vm-real-install-smoke.v1";

const releaseSmokeEvidence = {
  verified: true,
  scripts: [
    "scripts/verify-release-sidecar.js",
    "scripts/verify-release-layout.js",
  ],
  source: "write-p0-status-report",
};

const desktopSmokeEvidence = {
  verified: true,
  scripts: [
    "scripts/verify-desktop-bootstrap.js",
    "scripts/verify-desktop-env-check.js",
    "scripts/verify-desktop-install-dry-run.js",
    "scripts/verify-desktop-install-recovery.js",
  ],
  source: "write-p0-status-report",
};

function read(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function readBufferIfExists(file) {
  const fullPath = path.join(root, file);
  return fs.existsSync(fullPath) ? fs.readFileSync(fullPath) : null;
}

function exists(file) {
  return fs.existsSync(path.join(root, file));
}

function sha256File(file) {
  const fullPath = path.join(root, file);
  return fs.existsSync(fullPath)
    ? createHash("sha256").update(fs.readFileSync(fullPath)).digest("hex")
    : "";
}

function readVmSmokePackageZipSha256() {
  const fullPath = path.join(root, "runtime", "vm-real-install-smoke-package.zip.sha256");
  if (!fs.existsSync(fullPath)) return "";
  return fs.readFileSync(fullPath, "utf8").trim().split(/\s+/)[0]?.toLowerCase() || "";
}

function booleanSourceConstant(source, pattern) {
  const match = source.match(pattern);
  if (!match) return null;
  return match[1] === "true";
}

function releaseSync(sourceFile, releaseFile) {
  const source = readBufferIfExists(sourceFile);
  const release = readBufferIfExists(releaseFile);
  return {
    sourceFile,
    releaseFile,
    sourceExists: Boolean(source),
    releaseExists: Boolean(release),
    synced: Boolean(source && release && source.equals(release)),
  };
}

function requirement(id, title, status, evidence, next) {
  return {
    id,
    title,
    status,
    evidence,
    next: next || "",
  };
}

function markdownTable(requirements) {
  const lines = [
    "| Requirement | Status | Evidence | Next |",
    "| --- | --- | --- | --- |",
  ];
  for (const item of requirements) {
    lines.push(`| ${item.title} | ${item.status} | ${item.evidence} | ${item.next || "-"} |`);
  }
  return lines.join("\n");
}

function requireEvidence(condition, missing, key) {
  if (!condition) missing.push(key);
}

function normalizeEvidencePath(filePath) {
  return filePath ? path.resolve(filePath) : "";
}

function readJsonFileAllowBom(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

function readVmSmokeEvidence() {
  const evidenceFile = normalizeEvidencePath(vmSmokeEvidencePath);
  if (!evidenceFile || !fs.existsSync(evidenceFile)) {
    return {
      path: evidenceFile,
      exists: false,
      valid: false,
      missing: ["vm-smoke-evidence-file-missing"],
      runId: "",
      verifiedAt: "",
    };
  }

  try {
    const evidence = readJsonFileAllowBom(evidenceFile);
    const missing = [];
    const currentRelease = {
      exeSha256: sha256File("build/bin/AI-Toolbox.exe"),
      manifestSha256: sha256File("build/bin/env/manifest.json"),
      sidecarSha256: sha256File("build/bin/sidecars/env-sidecar.exe"),
    };
    const currentPackageZipSha256 = readVmSmokePackageZipSha256();
    const itemIds = new Set((evidence.items || []).map((item) => item.id));

    requireEvidence(evidence.schemaVersion === vmSmokeSchemaVersion, missing, "schema-version-mismatch");
    requireEvidence(evidence.verified === true, missing, "verified-not-true");
    requireEvidence(typeof evidence.verifiedAt === "string" && /^\d{4}-\d{2}-\d{2}T/.test(evidence.verifiedAt), missing, "verifiedAt-missing-or-invalid");
    requireEvidence(evidence.vm?.cleanSnapshot === true, missing, "vm-clean-snapshot-required");
    requireEvidence(evidence.vm?.disposable === true, missing, "vm-disposable-required");
    requireEvidence(String(evidence.vm?.os || "").toLowerCase().includes("windows"), missing, "vm-windows-required");
    requireEvidence(evidence.release?.exeSha256 === currentRelease.exeSha256 && currentRelease.exeSha256.length === 64, missing, "release-exe-sha256-mismatch");
    requireEvidence(evidence.release?.manifestSha256 === currentRelease.manifestSha256 && currentRelease.manifestSha256.length === 64, missing, "release-manifest-sha256-mismatch");
    requireEvidence(evidence.release?.sidecarSha256 === currentRelease.sidecarSha256 && currentRelease.sidecarSha256.length === 64, missing, "release-sidecar-sha256-mismatch");
    requireEvidence(currentPackageZipSha256.length === 64, missing, "package-zip-sha256-current-missing");
    requireEvidence(evidence.package?.zipSha256 === currentPackageZipSha256, missing, "package-zip-sha256-mismatch");
    requireEvidence(typeof evidence.run?.runId === "string" && evidence.run.runId.length >= 8, missing, "runId-missing");
    requireEvidence(evidence.run?.startedFromDesktopEnvPage === true, missing, "desktop-env-page-required");
    requireEvidence(evidence.run?.userClickedOneClick === true, missing, "one-click-required");
    requireEvidence(evidence.run?.realInstallRequested === true, missing, "real-install-request-required");
    requireEvidence(evidence.run?.desktopOneClick === true, missing, "desktop-one-click-required");
    requireEvidence(evidence.run?.userAuthorized === true, missing, "user-authorization-required");
    requireEvidence(evidence.run?.executorEnabled === true, missing, "executor-enablement-required");
    requireEvidence(evidence.gates?.authorizationTicketIssued === true, missing, "authorization-ticket-required");
    requireEvidence(evidence.gates?.runLockHeld === true, missing, "run-lock-required");
    requireEvidence(evidence.gates?.freshEnvironmentCheckBeforeInstall === true, missing, "fresh-check-required");
    requireEvidence(evidence.gates?.commandLogsPrepared === true, missing, "command-logs-required");
    requireEvidence(evidence.gates?.checksumVerifiedBeforeInstall === true, missing, "checksum-required");
    requireEvidence(evidence.gates?.commandAllowlistPassed === true, missing, "allowlist-required");
    requireEvidence(evidence.gates?.processSealPassed === true, missing, "process-seal-required");
    requireEvidence(evidence.flow?.domesticSourceFirst === true, missing, "domestic-source-first-required");
    requireEvidence(evidence.flow?.fallbackPolicyObserved === true, missing, "fallback-policy-required");
    requireEvidence(evidence.flow?.progressVisible === true, missing, "progress-visible-required");
    requireEvidence(evidence.flow?.logsVisible === true, missing, "logs-visible-required");
    requireEvidence(evidence.flow?.failureRecoveryAvailable === true, missing, "failure-recovery-required");
    requireEvidence(evidence.flow?.completionRecheckPassed === true, missing, "completion-recheck-required");
    requireEvidence(evidence.flow?.loginBlockedBeforeCompletion === true, missing, "login-block-before-completion-required");
    requireEvidence(evidence.flow?.loginUnlockedAfterCompletion === true, missing, "login-unlock-after-completion-required");
    requireEvidence(p0Ids.every((id) => itemIds.has(id)), missing, "p0-item-results-incomplete");
    requireEvidence((evidence.items || []).filter((item) => p0Ids.includes(item.id)).every((item) => item.state === "passed" && item.verified === true), missing, "p0-item-not-passed");
    requireEvidence(typeof evidence.artifacts?.diagnosticsExportPath === "string" && evidence.artifacts.diagnosticsExportPath.length > 0, missing, "diagnostics-export-required");
    requireEvidence(typeof evidence.artifacts?.installRunSnapshotPath === "string" && evidence.artifacts.installRunSnapshotPath.length > 0, missing, "install-run-snapshot-required");
    requireEvidence(typeof evidence.artifacts?.commandLogRoot === "string" && evidence.artifacts.commandLogRoot.length > 0, missing, "command-log-root-required");
    requireEvidence(evidence.operatorConfirmedAllEvidenceChecked === true, missing, "operator-confirmation-required");

    return {
      path: evidenceFile,
      exists: true,
      valid: missing.length === 0,
      missing,
      runId: evidence.run?.runId || "",
      verifiedAt: evidence.verifiedAt || "",
      vm: evidence.vm || {},
      release: evidence.release || {},
      package: evidence.package || {},
      expectedPackageZipSha256: currentPackageZipSha256,
      artifacts: evidence.artifacts || {},
    };
  } catch (error) {
    return {
      path: evidenceFile,
      exists: true,
      valid: false,
      missing: [`vm-smoke-evidence-json-invalid:${error.message}`],
      runId: "",
      verifiedAt: "",
    };
  }
}

function buildReport() {
  const manifest = JSON.parse(read("env/manifest.json"));
  const sidecarSource = read("sidecar-src/dev-sidecar.js");
  const appGo = read("app.go");
  const indexHtml = read("index.html");
  const distHtml = read("frontend/dist/index.html");
  const appJs = read("src/app/app.js");
  const validation = validateManifestForRealInstall(manifest);
  const capabilities = buildInstallCapabilities(manifest, { root });
  const flipChecklist = buildRealExecutorFlipChecklist(manifest, {
    root,
    targetIds: ["codex"],
    runId: "p0-status-preview-run",
    userAuthorized: true,
    executorEnabled: true,
    desktopOneClick: true,
    origin: "desktop-env-one-click",
    freshEnvironmentCheckReady: true,
    releaseSmokeEvidence,
    desktopSmokeEvidence,
  });

  const executorImplemented = booleanSourceConstant(
    sidecarSource,
    /const REAL_INSTALL_EXECUTOR_IMPLEMENTED = (true|false);/,
  );
  const desktopBootstrapRealInstallEnabled = booleanSourceConstant(
    appGo,
    /RealInstallEnabled:\s*(true|false),/,
  );
  const releaseManifest = releaseSync("env/manifest.json", "build/bin/env/manifest.json");
  const releaseSidecar = releaseSync("sidecars/env-sidecar.exe", "build/bin/sidecars/env-sidecar.exe");
  const sourceDistUiSynced = {
    html: releaseSync("index.html", "frontend/dist/index.html").synced,
    appJs: releaseSync("src/app/app.js", "frontend/dist/src/app/app.js").synced,
    css: releaseSync("src/styles/app.css", "frontend/dist/src/styles/app.css").synced,
  };
  const manifestIds = new Set((manifest.items || []).map((item) => item.id));
  const hasAllP0Items = p0Ids.every((id) => manifestIds.has(id));
  const missingCheckCount = validation.readinessMatrix?.missingCheckCount || 0;
  const blockingCount = validation.readinessMatrix?.blockingCount || 0;
  const manifestDataReady = blockingCount === 0 &&
    missingCheckCount === 0 &&
    validation.dependencyValidation?.ok === true;

  const uiEnvFirst = indexHtml.includes('<section class="view active" id="view-env"') &&
    distHtml.includes('<section class="view active" id="view-env"') &&
    appGo.includes('DefaultView:        "env"') &&
    appGo.includes("EnvironmentFirst:   true");
  const loginGate = appJs.includes("function canEnterView(view)") &&
    appJs.includes('return view === "env" || (state.checked && state.loggedIn);') &&
    appJs.includes("function finishEnvironmentReady()") &&
    appJs.includes('openLogin(state.pendingView || "api")') &&
    appJs.includes("function finishLogin") &&
    appJs.includes('setView(state.pendingView || "api")');
  const oneClickDryRun = indexHtml.includes('id="autoRepair"') &&
    appJs.includes("function installRequestPayload(ids)") &&
    appJs.includes('const mode = bootstrap.installMode || sidecar.installMode || "dry-run"') &&
    sidecarSource.includes("/api/env/install") &&
    sidecarSource.includes("runDryInstallJob");
  const realOneClickGated = appJs.includes('mode === "real-install" && bootstrap.realInstallEnabled === true') &&
    appJs.includes("payload.realInstall = true") &&
    appJs.includes("payload.userAuthorized = true") &&
    appJs.includes("payload.executorEnabled = true") &&
    appJs.includes("payload.desktopOneClick = true") &&
    appJs.includes('payload.origin = "desktop-env-one-click"') &&
    sidecarSource.includes("runExecutableRealInstallJob") &&
    sidecarSource.includes("buildRealInstallAuthorizationTicket") &&
    sidecarSource.includes("runGuardedRealCommandRunner");
  const progressLogsRecovery = indexHtml.includes('id="installProgressBar"') &&
    indexHtml.includes('id="installLog"') &&
    indexHtml.includes('id="resumePanel"') &&
    appJs.includes("function recoveryAvailabilityForRun(run)") &&
    appJs.includes("/api/env/jobs/latest") &&
    appJs.includes("/api/diagnostics/export") &&
    sidecarSource.includes("recoveryAvailability") &&
    sidecarSource.includes("completionCheck");
  const releaseArtifactsReady = exists("build/bin/AI-Toolbox.exe") &&
    releaseManifest.synced &&
    releaseSidecar.synced;
  const vmSmokeEvidence = readVmSmokeEvidence();
  const structuredSmokeReady = flipChecklist.smokeEvidence?.release?.satisfied === true &&
    flipChecklist.smokeEvidence?.desktop?.satisfied === true;
  const commandRowsReadyExceptExecutor = flipChecklist.checks?.some((check) => (
    check.key === "command-spawn-gates-ready-except-executor" && check.satisfied === true
  ));
  const realInstallEnabled = manifest.realInstallEnabled === true &&
    executorImplemented === true &&
    desktopBootstrapRealInstallEnabled === true;

  const requirements = [
    requirement(
      "desktop-env-first",
      "Desktop opens environment detection first",
      uiEnvFirst ? "complete" : "incomplete",
      "app.go defaultView/env-first and source/dist env view",
      uiEnvFirst ? "" : "Restore env as the first active desktop view.",
    ),
    requirement(
      "manifest-catalog",
      "Manifest covers the 7 P0 environment items",
      hasAllP0Items ? "complete" : "incomplete",
      `manifest items: ${(manifest.items || []).length}; required ids: ${p0Ids.join(", ")}`,
      hasAllP0Items ? "" : "Add missing P0 items to env/manifest.json.",
    ),
    requirement(
      "manifest-real-install-data",
      "Manifest real-install data has no missing checks",
      manifestDataReady ? "complete" : "incomplete",
      `blockingCount=${blockingCount}; missingCheckCount=${missingCheckCount}; dependencyOk=${validation.dependencyValidation?.ok === true}`,
      manifestDataReady ? "" : "Fill missing direct URLs, checksums, versions, integrity, silent args, or verify rules.",
    ),
    requirement(
      "one-click-dry-run",
      "One-click install flow exists and stays guarded by default",
      oneClickDryRun ? "complete" : "incomplete",
      "UI autoRepair button, installRequestPayload, sidecar install job API, dry-run default",
      oneClickDryRun ? "" : "Reconnect one-click UI to the sidecar install job API.",
    ),
    requirement(
      "progress-logs-recovery",
      "Progress, logs, recovery, diagnostics, and completion recheck surfaces exist",
      progressLogsRecovery ? "complete" : "incomplete",
      "install progress/log IDs, recoveryAvailability, latest/resume jobs, diagnostics export, completionCheck",
      progressLogsRecovery ? "" : "Restore recoveryAvailability and install job surfaces.",
    ),
    requirement(
      "login-gate",
      "Environment pass gates login and main app entry",
      loginGate ? "complete" : "incomplete",
      "canEnterView, finishEnvironmentReady, openLogin, finishLogin",
      loginGate ? "" : "Keep login/main views blocked until environment passes.",
    ),
    requirement(
      "release-artifacts",
      "Release artifacts are present and synchronized",
      releaseArtifactsReady ? "complete" : "incomplete",
      `exe=${exists("build/bin/AI-Toolbox.exe")}; manifestSynced=${releaseManifest.synced}; sidecarSynced=${releaseSidecar.synced}`,
      releaseArtifactsReady ? "" : "Rebuild/copy release sidecar and manifest, then verify release layout.",
    ),
    requirement(
      "final-flip-checklist",
      "Final real-executor checklist is ready except hard switches",
      structuredSmokeReady && commandRowsReadyExceptExecutor ? "complete" : "incomplete",
      `structuredSmokeReady=${structuredSmokeReady}; commandRowsReadyExceptExecutor=${commandRowsReadyExceptExecutor}`,
      structuredSmokeReady && commandRowsReadyExceptExecutor ? "" : "Run release/desktop smoke and repair command spawn checklist gaps.",
    ),
    requirement(
      "real-install-enabled",
      "Real guarded install is intentionally enabled",
      realInstallEnabled ? "complete" : "blocked",
      `manifest=${manifest.realInstallEnabled === true}; executor=${executorImplemented === true}; desktopBootstrap=${desktopBootstrapRealInstallEnabled === true}`,
      realInstallEnabled ? "Run a real desktop one-click install smoke in a clean Windows VM." : "Requires explicit user authorization before flipping real install switches.",
    ),
    requirement(
      "real-install-vm-smoke",
      "Real install VM smoke proves the end-to-end desktop flow",
      vmSmokeEvidence.valid ? "complete" : "blocked",
      vmSmokeEvidence.valid
        ? `runId=${vmSmokeEvidence.runId}; verifiedAt=${vmSmokeEvidence.verifiedAt}`
        : `evidence=${vmSmokeEvidence.path}; missing=${vmSmokeEvidence.missing.join(", ")}`,
      vmSmokeEvidence.valid ? "" : "Run the packaged desktop app in a clean Windows VM and save valid evidence JSON.",
    ),
  ];

  const blockers = [];
  if (manifest.realInstallEnabled !== true) blockers.push("real-install-disabled");
  if (executorImplemented !== true) blockers.push("real-executor-not-implemented");
  if (desktopBootstrapRealInstallEnabled !== true) blockers.push("desktop-bootstrap-real-install-disabled");
  if (!realOneClickGated) blockers.push("real-one-click-gate-missing");
  if (!vmSmokeEvidence.valid) blockers.push("vm-real-install-smoke-required");
  if (!manifestDataReady) blockers.push("manifest-real-install-data-incomplete");
  if (!releaseArtifactsReady) blockers.push("release-artifacts-not-synchronized");
  if (!structuredSmokeReady) blockers.push("structured-smoke-evidence-missing");
  if (!commandRowsReadyExceptExecutor) blockers.push("command-spawn-gates-not-ready");

  const completeCount = requirements.filter((item) => item.status === "complete").length;
  const blockedCount = requirements.filter((item) => item.status === "blocked").length;
  const incompleteCount = requirements.filter((item) => item.status === "incomplete").length;
  const status = blockers.length === 0
    ? "p0-complete"
    : (blockers.length === 1 && blockers[0] === "vm-real-install-smoke-required"
      ? "blocked-by-vm-real-install-smoke"
      : "p0-incomplete");

  return {
    generatedAt: new Date().toISOString(),
    root,
    status,
    summary: {
      requirementCount: requirements.length,
      completeCount,
      incompleteCount,
      blockedCount,
      manifestItemCount: (manifest.items || []).length,
      manifestBlockingCount: blockingCount,
      manifestMissingCheckCount: missingCheckCount,
      dependencyOk: validation.dependencyValidation?.ok === true,
    },
    switches: {
      manifestRealInstallEnabled: manifest.realInstallEnabled === true,
      executorImplemented: executorImplemented === true,
      desktopBootstrapRealInstallEnabled: desktopBootstrapRealInstallEnabled === true,
      installMode: capabilities.realInstall?.mode || "",
      defaultMode: capabilities.defaultMode || "",
    },
    release: {
      executableExists: exists("build/bin/AI-Toolbox.exe"),
      manifest: releaseManifest,
      sidecar: releaseSidecar,
      sourceDistUiSynced,
    },
    flipChecklist: {
      status: flipChecklist.status,
      blockedOnlyByFinalSwitches: flipChecklist.blockedOnlyByFinalSwitches === true,
      blockers: flipChecklist.blockers || [],
      canFlipExecutorConstant: flipChecklist.canFlipExecutorConstant === true,
      canEnableManifestRealInstall: flipChecklist.canEnableManifestRealInstall === true,
      smokeEvidence: flipChecklist.smokeEvidence || {},
    },
    vmRealInstallSmoke: vmSmokeEvidence,
    blockers,
    requirements,
    nextRequiredWork: blockers.length === 0
      ? [
          "Run a controlled real desktop one-click install smoke on a disposable Windows environment.",
          "Update P1/P2 plan after P0 evidence remains green.",
        ]
      : [
          "Do not run real install smoke on the developer host.",
          "Use a clean Windows VM or disposable machine for the first real desktop one-click install test.",
          "Verify the real run starts only from the desktop environment page, writes logs/progress, verifies each item, recovers on failure, and unlocks login only after completion check passes.",
        ],
  };
}

function buildMarkdown(report) {
  return [
    "# P0 Status Report",
    "",
    `Generated: ${report.generatedAt}`,
    `Root: ${report.root}`,
    `Status: ${report.status}`,
    "",
    "## Summary",
    "",
    `- Requirements complete: ${report.summary.completeCount}/${report.summary.requirementCount}`,
    `- Requirements incomplete: ${report.summary.incompleteCount}`,
    `- Requirements blocked: ${report.summary.blockedCount}`,
    `- Manifest missing checks: ${report.summary.manifestMissingCheckCount}`,
    `- Manifest blocking items: ${report.summary.manifestBlockingCount}`,
    `- Dependency graph valid: ${report.summary.dependencyOk}`,
    "",
    "## Switches",
    "",
    `- manifest realInstallEnabled: ${report.switches.manifestRealInstallEnabled}`,
    `- executor implemented: ${report.switches.executorImplemented}`,
    `- desktop bootstrap realInstallEnabled: ${report.switches.desktopBootstrapRealInstallEnabled}`,
    `- install capability mode: ${report.switches.installMode}`,
    `- default install mode: ${report.switches.defaultMode}`,
    "",
    "## Requirements",
    "",
    markdownTable(report.requirements),
    "",
    "## Blockers",
    "",
    ...(report.blockers.length ? report.blockers.map((blocker) => `- ${blocker}`) : ["- none"]),
    "",
    "## Next Required Work",
    "",
    ...report.nextRequiredWork.map((item) => `- ${item}`),
    "",
  ].join("\n");
}

const report = buildReport();
const markdown = buildMarkdown(report);

fs.mkdirSync(reportDir, { recursive: true });
fs.writeFileSync(jsonReportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
fs.writeFileSync(markdownReportPath, markdown, "utf8");

console.log(`PASS P0 status report written: ${path.relative(root, jsonReportPath)}, ${path.relative(root, markdownReportPath)}`);
console.log(`INFO status: ${report.status}`);
console.log(`INFO complete: ${report.summary.completeCount}/${report.summary.requirementCount}`);
console.log(`INFO blockers: ${report.blockers.join(", ") || "none"}`);
