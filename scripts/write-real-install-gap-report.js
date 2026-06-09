const fs = require("node:fs");
const path = require("node:path");
const { validateManifestForRealInstall } = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");
const reportDir = path.join(root, "runtime", "real-install-gap");
const jsonReportPath = path.join(reportDir, "real-install-gap.json");
const markdownReportPath = path.join(reportDir, "real-install-gap.md");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function formatMissingChecks(row) {
  if (!row.missingChecks?.length) return "none";
  return row.missingChecks
    .map((check) => check.manifestPath || `${check.source ? `${check.source}:` : ""}${check.key}`)
    .join(", ");
}

function markdownTable(rows) {
  const lines = [
    "| Item | Status | Missing |",
    "| --- | --- | --- |",
  ];
  for (const row of rows) {
    lines.push(`| ${row.id} | ${row.readyForRealInstall ? "ready" : "missing"} | ${formatMissingChecks(row)} |`);
  }
  return lines.join("\n");
}

function manifestPathForCheck(row, check) {
  const itemPath = `items[${row.id}]`;
  const sourcePrefix = check.source ? `${itemPath}.install.${check.source}` : itemPath;
  switch (check.key) {
    case "targetVersion":
      return `${itemPath}.targetVersion`;
    case "directUrl":
      return `${sourcePrefix}.directUrl`;
    case "fileName":
      return `${sourcePrefix}.fileName`;
    case "checksum":
      return `${sourcePrefix}.checksum.value`;
    case "silentInstallerArgs":
      return `${sourcePrefix}.installer.args`;
    case "packageVersion":
      return `${sourcePrefix}.packageVersion`;
    case "packageIntegrity":
      return `${sourcePrefix}.integrity`;
    case "provenance.referenceUrl":
      return `${sourcePrefix}.provenance.referenceUrl`;
    case "provenance.verifiedAt":
      return `${sourcePrefix}.provenance.verifiedAt`;
    case "provenance.verificationMethod":
      return `${sourcePrefix}.provenance.verificationMethod`;
    case "postInstallVerify":
      return `${itemPath}.verify`;
    default:
      return check.source ? `${sourcePrefix}.${check.key}` : `${itemPath}.${check.key}`;
  }
}

function expectedValueForCheck(check) {
  switch (check.key) {
    case "targetVersion":
      return "Pinned version string, for example 20.19.0 or 2.49.0.";
    case "directUrl":
      return "Direct http(s) download URL, not a landing page.";
    case "fileName":
      return "Pinned installer file name only, with no path separators.";
    case "checksum":
      return "64-character lowercase sha256 hex checksum for the exact installer file.";
    case "silentInstallerArgs":
      return "Installer-specific silent arguments verified for unattended install.";
    case "packageVersion":
      return "Pinned npm package version.";
    case "packageIntegrity":
      return "npm integrity string starting with sha256-, sha384-, or sha512-.";
    case "provenance.referenceUrl":
      return "http(s) URL showing where the version, URL, checksum, or command was verified.";
    case "provenance.verifiedAt":
      return "Verification date in YYYY-MM-DD format.";
    case "provenance.verificationMethod":
      return "Short method note, for example official-release-page + checksum-file.";
    case "postInstallVerify":
      return "Post-install verify command, registry check, or file check.";
    default:
      return "Fill according to the readiness check detail.";
  }
}

function categoryForCheck(check) {
  if (check.key === "targetVersion") return "version-pinning";
  if (check.key.startsWith("provenance.")) return "source-provenance";
  if (["directUrl", "fileName", "checksum", "silentInstallerArgs"].includes(check.key)) return "download-installer";
  if (["packageVersion", "packageIntegrity"].includes(check.key)) return "npm-package";
  if (check.key === "postInstallVerify") return "post-install-verify";
  return "other";
}

function workstreamForCategory(category) {
  switch (category) {
    case "version-pinning":
      return {
        id: category,
        ownerHint: "manifest/version researcher",
        nextStep: "Choose pinned target versions before collecting URLs or checksums.",
      };
    case "source-provenance":
      return {
        id: category,
        ownerHint: "source/provenance researcher",
        nextStep: "Record trusted reference URL, verification date, and verification method for every source.",
      };
    case "download-installer":
      return {
        id: category,
        ownerHint: "installer/download researcher",
        nextStep: "Fill direct URLs, safe file names, sha256 checksums, and silent installer args for download installers.",
      };
    case "npm-package":
      return {
        id: category,
        ownerHint: "npm/package researcher",
        nextStep: "Fill pinned npm package versions and npm integrity strings for Claude Code and Codex.",
      };
    case "post-install-verify":
      return {
        id: category,
        ownerHint: "verification engineer",
        nextStep: "Fill post-install verification commands or checks.",
      };
    default:
      return {
        id: category,
        ownerHint: "real-install owner",
        nextStep: "Review readiness detail and fill the required manifest data.",
      };
  }
}

function enrichMissingCheck(row, check) {
  const category = categoryForCheck(check);
  return {
    key: check.key,
    source: check.source || "",
    category,
    manifestPath: manifestPathForCheck(row, check),
    expected: expectedValueForCheck(check),
    detail: check.detail || "",
  };
}

function actionItemsForRows(rows) {
  return rows.flatMap((row) => (row.missingChecks || []).map((check) => ({
    itemId: row.id,
    itemName: row.name,
    source: check.source || "",
    key: check.key,
    category: check.category,
    manifestPath: check.manifestPath,
    expected: check.expected,
    detail: check.detail,
  })));
}

function workstreamsForActionItems(actionItems) {
  const byCategory = new Map();
  for (const item of actionItems) {
    const category = item.category || "other";
    if (!byCategory.has(category)) {
      byCategory.set(category, {
        ...workstreamForCategory(category),
        count: 0,
        itemIds: new Set(),
        sources: new Set(),
        manifestPaths: [],
      });
    }
    const stream = byCategory.get(category);
    stream.count += 1;
    stream.itemIds.add(item.itemId);
    if (item.source) stream.sources.add(item.source);
    stream.manifestPaths.push(item.manifestPath);
  }
  return [...byCategory.values()].map((stream) => ({
    ...stream,
    itemIds: [...stream.itemIds],
    sources: [...stream.sources],
  }));
}

function workstreamsTable(workstreams) {
  const lines = [
    "| Workstream | Count | Items | Sources | Next step |",
    "| --- | ---: | --- | --- | --- |",
  ];
  for (const stream of workstreams) {
    lines.push(`| ${stream.id} | ${stream.count} | ${stream.itemIds.join(", ")} | ${stream.sources.join(", ") || "-"} | ${stream.nextStep} |`);
  }
  return lines.join("\n");
}

function actionItemsTable(items) {
  const lines = [
    "| Item | Source | Category | Manifest path | Expected |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const item of items) {
    lines.push(`| ${item.itemId} | ${item.source || "-"} | ${item.category || "other"} | ${item.manifestPath} | ${item.expected} |`);
  }
  return lines.join("\n");
}

function buildReport(manifest) {
  const validation = validateManifestForRealInstall(manifest);
  const matrix = validation.readinessMatrix || {};
  const rows = matrix.rows || [];
  const reportRows = rows.map((row) => ({
    id: row.id,
    name: row.name,
    order: row.order,
    required: row.required,
    readyForRealInstall: row.readyForRealInstall,
    missingCheckCount: row.missingCheckCount,
    missingChecks: (row.missingChecks || []).map((check) => enrichMissingCheck(row, check)),
    sourceAttempts: row.sourceAttempts,
  }));
  const actionItems = actionItemsForRows(reportRows);
  const missingCheckCount = matrix.missingCheckCount || rows.reduce((total, row) => total + (row.missingCheckCount || 0), 0);
  return {
    generatedAt: new Date().toISOString(),
    manifestPath: path.relative(root, manifestPath),
    manifestVersion: manifest.version || "",
    schemaVersion: manifest.schemaVersion || "",
    realInstallEnabled: manifest.realInstallEnabled === true,
    readyForRealInstall: validation.readyForRealInstall === true,
    defaultSource: manifest.defaultSource || "domestic",
    fallbackSource: manifest.fallbackSource || "global",
    summary: {
      itemCount: matrix.itemCount || rows.length,
      blockingCount: matrix.blockingCount || rows.filter((row) => !row.readyForRealInstall).length,
      missingCheckCount,
      dependencyOk: validation.dependencyValidation?.ok === true,
    },
    nextRequiredWork: missingCheckCount > 0
      ? [
          "Keep the desktop one-click authorization gate closed until every missing check is resolved and the user explicitly authorizes real installation.",
          "Fill pinned target versions for required tools.",
          "Fill http(s) direct URLs, path-safe file names, 64-character sha256 checksums, and silent installer args for download installers.",
          "Fill npm package versions and sha256/sha384/sha512 integrity values for Claude Code and Codex.",
          "Record provenance.referenceUrl, provenance.verifiedAt, and provenance.verificationMethod for every install source.",
          "Run readiness and desktop smoke verification again before a clean-VM real install smoke.",
        ]
      : [
          "Manifest metadata is complete and realInstallEnabled is true for the guarded desktop one-click path.",
          "Keep ordinary API calls non-executing unless the payload comes from the authorized desktop one-click flow.",
          "Run the first real one-click install smoke only in a clean Windows VM or disposable machine, then record the result.",
        ],
    workstreams: workstreamsForActionItems(actionItems),
    actionItems,
    rows: reportRows,
  };
}

function buildMarkdown(report) {
  return [
    "# Real Install Gap Report",
    "",
    `Generated: ${report.generatedAt}`,
    `Manifest: ${report.manifestPath}`,
    `Manifest version: ${report.manifestVersion}`,
    `Real install enabled: ${report.realInstallEnabled}`,
    `Ready for real install: ${report.readyForRealInstall}`,
    `Source order: ${report.defaultSource} -> ${report.fallbackSource}`,
    "",
    "## Summary",
    "",
    `- Items: ${report.summary.itemCount}`,
    `- Blocking items: ${report.summary.blockingCount}`,
    `- Missing checks: ${report.summary.missingCheckCount}`,
    `- Dependency graph valid: ${report.summary.dependencyOk}`,
    "",
    "## Missing Checks",
    "",
    markdownTable(report.rows),
    "",
    "## Workstreams",
    "",
    workstreamsTable(report.workstreams || []),
    "",
    "## Action Items",
    "",
    actionItemsTable(report.actionItems || []),
    "",
    "## Next Required Work",
    "",
    ...report.nextRequiredWork.map((item) => `- ${item}`),
    "",
  ].join("\n");
}

const manifest = readJson(manifestPath);
const report = buildReport(manifest);
const markdown = buildMarkdown(report);

fs.mkdirSync(reportDir, { recursive: true });
fs.writeFileSync(jsonReportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
fs.writeFileSync(markdownReportPath, markdown, "utf8");

console.log(`PASS real install gap report written: ${path.relative(root, jsonReportPath)}, ${path.relative(root, markdownReportPath)}`);
console.log(`INFO blockingItems: ${report.summary.blockingCount}`);
console.log(`INFO missingChecks: ${report.summary.missingCheckCount}`);
console.log(`INFO realInstallEnabled: ${report.realInstallEnabled}`);
