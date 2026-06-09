const fs = require("node:fs");
const path = require("node:path");

const {
  buildRealInstallAuthorizationTicket,
  buildRealInstallExecutionGate,
  buildRealInstallExecutionPlan,
  realInstallExecutionOptionsFromPayload,
} = require("../sidecar-src/dev-sidecar");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "env", "manifest.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function blockerTypes(blockers = []) {
  return blockers.map((blocker) => blocker.type || "");
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const nowMs = Date.UTC(2026, 5, 8, 10, 0, 0);
const baseOptions = {
  authorizationPreview: true,
  userAuthorized: true,
  executorEnabled: true,
  desktopOneClick: true,
  origin: "desktop-env-one-click",
  runId: "run-ticket-001",
  issuedAtMs: nowMs,
  expiresAtMs: nowMs + 15 * 60 * 1000,
  nowMs,
  freshEnvironmentCheckReady: true,
};

const defaultTicket = buildRealInstallAuthorizationTicket(manifest, ["codex"]);
assert(defaultTicket.mode === "real-install-authorization-ticket", "default ticket should expose canonical mode");
assert(defaultTicket.issued === false, "default ticket should not be issued");
assert(defaultTicket.previewOnly === true, "default ticket should remain preview-only");
assert(defaultTicket.willExecute === false, "default ticket must not execute");
assert(defaultTicket.blockers.some((blocker) => blocker.type === "authorization-ticket-preview-missing"), "default ticket should require preview");
assert(defaultTicket.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "default ticket should require desktop one-click origin");
assert(defaultTicket.blockers.some((blocker) => blocker.type === "authorization-run-id-missing"), "default ticket should require runId binding");
assert(defaultTicket.blockers.some((blocker) => blocker.type === "fresh-environment-check-missing"), "default ticket should require fresh env check binding");

const parsedWithoutPreview = realInstallExecutionOptionsFromPayload({
  userAuthorized: true,
  executorEnabled: true,
  desktopOneClick: true,
  runId: "ignored-run",
});
assert(parsedWithoutPreview.authorizationPreview === false, "payload without preview should not authorize");
assert(parsedWithoutPreview.userAuthorized === false, "user authorization should be ignored without preview");
assert(parsedWithoutPreview.executorEnabled === false, "executor enablement should be ignored without preview");
assert(parsedWithoutPreview.desktopOneClick === true, "desktop origin marker may be parsed without authorizing");

const parsedDesktopPayload = realInstallExecutionOptionsFromPayload({
  authorizationPreview: true,
  userAuthorized: true,
  executorEnabled: true,
  desktopOneClick: true,
  runId: "parsed-run",
  nowMs,
});
assert(parsedDesktopPayload.authorizationOrigin === "desktop-env-one-click", "desktop payload should normalize origin");
assert(parsedDesktopPayload.runId === "parsed-run", "desktop payload should preserve runId binding");
assert(parsedDesktopPayload.expiresAtMs - parsedDesktopPayload.issuedAtMs === 15 * 60 * 1000, "desktop payload should get default ticket TTL");

const ticket = buildRealInstallAuthorizationTicket(manifest, ["codex"], baseOptions);
assert(ticket.issued === true, "authorized desktop preview should issue a ticket");
assert(ticket.previewOnly === false, "issued desktop ticket should be executable after final switches are enabled");
assert(ticket.ticketId.startsWith("preview-"), "issued ticket should expose stable id");
assert(ticket.runId === "run-ticket-001", "ticket should bind runId");
assert(ticket.authorizationOrigin === "desktop-env-one-click", "ticket should bind desktop origin");
assert(ticket.desktopOneClick === true, "ticket should record desktop one-click marker");
assert(ticket.freshEnvironmentCheckReady === true, "ticket should bind fresh env check readiness");
assert(ticket.expiresInMs === 15 * 60 * 1000, "ticket should expose remaining TTL");
assert(JSON.stringify(ticket.expandedTargetIds) === JSON.stringify(["node", "npm", "codex"]), "ticket should bind expanded dependency target ids");
assert(JSON.stringify(ticket.sourceOrder) === JSON.stringify(["domestic", "global"]), "ticket should bind domestic-first source order");
assert(ticket.binding.manifestVersion === manifest.version, "ticket binding should include manifest version");
assert(ticket.binding.schemaVersion === manifest.schemaVersion, "ticket binding should include schema version");
assert(ticket.binding.runId === ticket.runId, "ticket binding should include runId");
assert(ticket.blockers.length === 0, "ticket should have no blockers when every desktop per-run gate passes");
assert(ticket.canExecute === true && ticket.willExecute === true, "ticket should execute only after desktop per-run gates pass");
assert(ticket.willDownload === true && ticket.willRunInstaller === true && ticket.willRunNpmInstall === true && ticket.willMutateSystem === true, "ticket should expose that real install may mutate only after all gates pass");

const sameTicket = buildRealInstallAuthorizationTicket(manifest, ["codex"], baseOptions);
assert(sameTicket.ticketId === ticket.ticketId, "same manifest/run/target/time/origin should produce deterministic preview ticket");
const differentTargetTicket = buildRealInstallAuthorizationTicket(manifest, ["claude"], baseOptions);
assert(differentTargetTicket.ticketId !== ticket.ticketId, "target changes should change ticket id");
const differentRunTicket = buildRealInstallAuthorizationTicket(manifest, ["codex"], {
  ...baseOptions,
  runId: "run-ticket-002",
});
assert(differentRunTicket.ticketId !== ticket.ticketId, "runId changes should change ticket id");
const differentManifestTicket = buildRealInstallAuthorizationTicket({
  ...manifest,
  version: `${manifest.version}-next`,
}, ["codex"], baseOptions);
assert(differentManifestTicket.ticketId !== ticket.ticketId, "manifest version changes should change ticket id");

const missingDesktopTicket = buildRealInstallAuthorizationTicket(manifest, ["codex"], {
  ...baseOptions,
  desktopOneClick: false,
  origin: "api-script",
});
assert(missingDesktopTicket.blockers.some((blocker) => blocker.type === "desktop-one-click-origin-missing"), "non-desktop origin should block ticket");
assert(missingDesktopTicket.canExecute === false, "non-desktop ticket should not execute");

const missingRunTicket = buildRealInstallAuthorizationTicket(manifest, ["codex"], {
  ...baseOptions,
  runId: "",
});
assert(missingRunTicket.blockers.some((blocker) => blocker.type === "authorization-run-id-missing"), "missing runId should block ticket");

const missingFreshCheckTicket = buildRealInstallAuthorizationTicket(manifest, ["codex"], {
  ...baseOptions,
  freshEnvironmentCheckReady: false,
});
assert(missingFreshCheckTicket.blockers.some((blocker) => blocker.type === "fresh-environment-check-missing"), "missing fresh check should block ticket");

const expiredTicket = buildRealInstallAuthorizationTicket(manifest, ["codex"], {
  ...baseOptions,
  nowMs: nowMs + 20 * 60 * 1000,
});
assert(expiredTicket.expired === true, "expired ticket should mark expired");
assert(expiredTicket.expiresInMs === 0, "expired ticket should expose zero remaining TTL");
assert(expiredTicket.blockers.some((blocker) => blocker.type === "authorization-ticket-expired"), "expired ticket should block execution");

const gate = buildRealInstallExecutionGate(manifest, {
  ...baseOptions,
  targetIds: ["codex"],
  authorizationTicket: ticket,
});
const gateBlockers = blockerTypes(gate.blockers);
assert(gate.allowed === true, "gate should allow a complete desktop one-click ticket after final switches are enabled");
assert(!gateBlockers.includes("real-install-disabled"), "gate should not keep manifest blocker after realInstallEnabled is enabled");
assert(!gateBlockers.includes("real-executor-not-implemented"), "gate should not keep executor blocker after executor implementation is enabled");
assert(!gateBlockers.includes("authorization-ticket-not-executable"), "gate should accept an executable desktop ticket");
assert(!gateBlockers.includes("desktop-one-click-origin-missing"), "valid desktop ticket should satisfy desktop origin gate");
assert(!gateBlockers.includes("authorization-run-id-missing"), "valid desktop ticket should satisfy runId gate");
assert(!gateBlockers.includes("fresh-environment-check-missing"), "valid desktop ticket should satisfy fresh check gate");

const expiredGate = buildRealInstallExecutionGate(manifest, {
  ...baseOptions,
  targetIds: ["codex"],
  authorizationTicket: expiredTicket,
});
assert(blockerTypes(expiredGate.blockers).includes("authorization-ticket-expired"), "gate should block expired tickets");

const nonDesktopGate = buildRealInstallExecutionGate(manifest, {
  ...baseOptions,
  targetIds: ["codex"],
  authorizationTicket: missingDesktopTicket,
});
assert(blockerTypes(nonDesktopGate.blockers).includes("desktop-one-click-origin-missing"), "gate should block missing desktop one-click origin");

const plan = buildRealInstallExecutionPlan(manifest, [], ["codex"], baseOptions);
assert(plan.authorizationTicket.ticketId === ticket.ticketId, "plan should carry the bound authorization ticket");
assert(plan.authorizationTicket.runId === "run-ticket-001", "plan ticket should bind runId");
assert(plan.authorizationTicket.desktopOneClick === true, "plan ticket should bind desktop one-click origin");
assert(plan.authorizationTicket.freshEnvironmentCheckReady === true, "plan ticket should bind fresh check");
assert(plan.executor.authorizationTicket.ticketId === ticket.ticketId, "executor state should expose the same ticket");
assert(plan.allowed === true && plan.willExecute === true, "authorized desktop plan should be allowed after final switches are enabled");
assert(plan.executorRuntimePlan.authorizationTicketExecutable === true, "runtime should see the desktop ticket as executable");
assert(plan.executorRuntimePlan.canDispatch === false, "plan builder should not dispatch unless executorRuntimeEnabled is explicitly set");
assert(plan.executorRuntimePlan.runtimeGuarantees.willMutateSystem === false, "plan-only runtime should guarantee no system mutation");
assert(plan.gate.blockers.length === 0, "plan gate should have no blockers for a complete desktop ticket");
assert(plan.gate.blockers.every((blocker) => blocker.type !== "authorization-ticket-missing"), "issued ticket should remove missing-ticket blocker");

const runtimePlan = buildRealInstallExecutionPlan(manifest, [], ["codex"], {
  ...baseOptions,
  executorRuntimeEnabled: true,
});
assert(runtimePlan.executorRuntimePlan.canDispatch === true, "runtime should dispatch only when explicitly enabled after the desktop gate passes");

console.log("PASS real executor authorization ticket verified");
