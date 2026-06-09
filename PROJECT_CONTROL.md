# AI Code Hub Project Control

Last updated: 2026-06-08
Owner mode: Codex total-control conversation
Product type: commercial Windows desktop AI toolbox
Canonical project directory: `C:\Users\MSI\Desktop\aiAIgzx`
Active total-control goal prompt: `docs/total-control-goal-prompt-v4.md`
Boundary rules: `docs/project-boundary.md`

## 0. Hard Project Boundary

The only active project root is:

```text
C:\Users\MSI\Desktop\aiAIgzx
```

All code edits, script execution, builds, diagnostics, runtime handoff generation, and helper conversation work must stay inside this directory.

The desktop shortcut is allowed outside the project only as a user-facing launcher:

```text
C:\Users\MSI\Desktop\AI Code Hub 测试端.lnk
```

It must point back to:

```text
C:\Users\MSI\Desktop\aiAIgzx\runtime\desktop-test-entry\app\AI-Toolbox.exe
```

Do not use old project paths, desktop parent folders, or `projectless` conversations as active work roots. Historical docs may mention old paths for audit history only; they are not current instructions.

## 1. Product Goal

AI Code Hub is a commercial Windows desktop software product for beginner users who want to use Claude Code, Codex, and future AI tools without understanding local computer environments.

The first product value is not API routing, account balance, or a tool launcher. The first product value is:

```text
Open the desktop app
-> automatically detect the local environment
-> show what is installed and what is missing
-> click one main repair/install button
-> install missing dependencies in order
-> prefer domestic sources
-> fallback to global sources automatically
-> verify every installed item
-> recover from failures
-> re-check the environment
-> enter login only after the environment passes
-> enter the main app after login
```

The P0 product must make a beginner user feel: "I do not need to understand Node, npm, Git, Python, WebView2, Claude Code, Codex, mirrors, PATH, or command lines. The software handles it."

## 2. Center Thought

The whole project must protect this center thought:

```text
Environment first. One-click install second. Login and product features only after the computer is ready.
```

Rules:

- The first screen must be environment detection or a focused environment detection window.
- The user must not choose install source, version, command, package name, registry, or install path in the main flow.
- Domestic source is always primary; global source is automatic fallback.
- Downloading is not success. Installing is not success. Only post-install verification is success.
- Every failure must have logs, a readable reason, and a retry/resume path when possible.
- UI displays state and receives user intent. The sidecar owns local detection, install, verification, logs, and recovery.
- `env/manifest.json` is the canonical environment/software catalog.
- Login, API routes, balance, account center, and tool launcher must not become the first product line again.

## 3. Commercial Product Shape

This is not just a local prototype. The final commercial product has two systems.

### 3.1 User Desktop App

The Windows desktop app is for ordinary users:

- environment detection
- one-click install and repair
- install progress and logs
- failure recovery
- login after environment passes
- Claude/Codex launch after login
- API route selection after login
- account and usage display after login
- diagnostics and updates

The desktop app can mutate the local machine only after explicit user action in the desktop one-click flow and only through the guarded sidecar.

### 3.2 Cloud Management Console

The cloud management console is for product/admin/operations, not for ordinary local install execution.

It will eventually manage:

- users, accounts, plans, membership, balance, usage
- API route inventory, Base URLs, models, route status, rate limits
- software catalog updates, versions, source URLs, checksums, install metadata
- remote feature flags and emergency disable switches
- announcements, maintenance messages, release channels
- desktop app updates
- diagnostics upload and support review

Do not build the full management console during P0. During P0, design local data structures so they can later be driven by cloud configuration.

## 4. Desktop And Web UI Rule

The existing web UI can be reused as the desktop UI base. However, desktop product logic wins over the web UI.

Current known UI base:

- root `index.html`
- `frontend/dist/index.html`
- `src/app/app.js`
- `src/styles/app.css`
- Wails/WebView2 embeds `frontend/dist`

Desktop UI rules:

- Before environment passes, the UI must focus on environment detection and one-click repair.
- Login, API routes, launcher, account center, and updates may be visible only if clearly locked or secondary.
- The right product flow is like the competitor reference: app opens into environment checking, missing items show repair state, one main button starts automatic repair, completed environment opens login, login opens main app.
- Single-item install buttons may exist later as advanced repair affordances, but the beginner path must be one main button.
- Development copy such as "will not execute real install" is acceptable only in development builds, not commercial release copy.
- Recovery UI must consume sidecar fields such as `recoveryAvailability` instead of guessing from stale UI state.

## 5. Scope Priority

### P0: Desktop Environment Butler

Must finish first:

- Wails/WebView2 desktop shell
- sidecar lifecycle and health gate
- first screen environment detection
- environment manifest loading
- detect WebView2, Git, Python, Node.js, npm, Claude Code, Codex
- show installed / missing / needs repair / installing / failed / verified
- one-click install and repair
- dependency ordering from manifest
- domestic source first
- global fallback after failure
- download and checksum verification
- silent installer / npm global install execution through guarded runner
- post-install verification for every item
- transaction logs and snapshots
- retry and resume
- completion re-check
- login gate unlock only after environment passes

### P1: User Product Features

Only after P0 is stable:

- login and account state
- API route selection
- custom Base URL / API key model, with secure storage plan
- launch Claude Code and Codex
- show route status and basic usage/balance
- configuration injection through a safe backup/verify/restore flow

### P2: Commercial Operations

After desktop core works:

- full account center
- usage and balance history
- diagnostics export/upload
- remote catalog/config update
- cloud management console
- version update system
- packaging, signing, installer, release channel
- support tooling

If P1/P2 conflicts with P0, protect P0.

## 6. First Software Catalog

The first release focuses on a small, stable set:

- WebView2 Runtime
- Git
- Python
- Node.js
- npm
- Claude Code
- Codex

Future software must be easy to add, but future breadth must not derail the first release.

Future candidates include Cursor, Windsurf, Gemini CLI, Cherry Studio, Chatbox, Docker, Bun, uv, and other AI tools.

Future additions should mainly require:

```text
add manifest item
-> define detection
-> define install sources
-> define checksum/integrity or manual mode
-> define silent install or npm/zip/winget adapter
-> define post-install verification
-> run common validation
```

Do not hard-code future software cards in UI. UI must render from manifest/capability data.

## 7. Architecture Boundaries

### Desktop Shell

Owns:

- Wails/WebView2 window
- app startup/shutdown
- sidecar process lifecycle
- one-run token injection
- blocking UI until sidecar health is ready

Must not own:

- install logic
- environment detection logic
- checksum logic
- package execution policy

### Frontend UI

Owns:

- layout
- user interactions
- state display
- one-click intent
- login and post-P0 pages

Must not own:

- local system mutation
- install source decisions
- dependency resolution
- direct local file/log parsing for recovery

### Sidecar

Owns:

- manifest parsing
- environment detection
- install preflight
- execution plan
- run lock
- downloads and checksum
- guarded command execution
- npm install
- post-install verify
- transaction logs
- recovery/resume
- diagnostics

### Manifest

Owns:

- software list
- order and dependencies
- detection method
- source metadata
- checksum/integrity
- install arguments
- verification rules
- recovery policy

## 8. Current Known State

As of the current 2026-06-08 control cycle:

- repository is pushed to GitHub on `main`
- working tree was clean after push
- web/desktop UI base exists and opens on environment detection
- Wails/WebView2 desktop shell exists
- sidecar exists as `sidecar-src/dev-sidecar.js`
- release sidecar has been built and synchronized by previous work
- manifest is the canonical environment catalog
- dry-run/preflight/recovery flows exist
- many real-executor safety gates exist
- `recoveryAvailability` has been added to job/latest/resume snapshots
- frontend recovery UI now prefers `recoveryAvailability || recovery` before falling back to legacy item states
- source UI and `frontend/dist` UI are byte-for-byte synchronized by `scripts/verify-ui.js`
- project helper conversations must not use `projectless`; project work must run in the saved project workspace, same-directory conversation, or project worktree for the canonical project directory
- real install gap/readiness/admission/checklist verifiers pass with no remaining manifest-data action items
- `real-executor-flip-checklist` requires structured release/desktop smoke evidence with the exact verifier scripts, not raw boolean claims
- guarded real command process entry now has a pre-spawn seal for command, args, shell/detached flags, stdio logs, finalization paths, env allowlist, timeout, and mutation scope
- P0 status can now be audited by `scripts/verify-p0-status-report.js`, which writes `runtime/p0-status/p0-status.json` and `.md`
- current P0 status is `blocked-by-vm-real-install-smoke`: 9 of 10 tracked P0 requirements are complete, and the only remaining tracked requirement is a clean Windows VM real one-click install smoke
- current operating goal has changed to latest-package real/customer-machine retest: only the latest customer handoff package should be tested, and failures must be diagnosed from diagnostics generated by that same latest package
- current customer real-use package for the next real-machine test is `runtime/AI-Code-Hub-customer-real-use-job-retry-fix-20260609-201137.zip` with SHA256 `3D32C3B67F2D5EEEFFBE7273C6280A63238AE64F06181C4FB380EF991E872E81`; older packages such as `20260609-131840`, `20260609-135503`, `20260609-140647`, `20260609-150351`, and `20260609-152649` must not be used
- launcher real-start fix: the launcher now calls sidecar `/api/tools/launch` for Claude/Codex, rejects non-whitelisted commands, preflights `claude --version`, and only marks a tool running after the sidecar reports a real Windows terminal launch; current package `20260609-201137` includes this fix
- fixed latest customer handoff folder is `runtime/customer-real-use-handoff-latest`; run `node scripts\prepare-customer-real-use-handoff.js` then `node scripts\verify-customer-real-use-handoff.js`, or double-click `OPEN-CUSTOMER-REAL-USE-HANDOFF.cmd`, before asking a real/customer machine to test. This folder must contain exactly one current package, its `.sha256`, `CURRENT-PACKAGE.json`, `NEXT-ACTION.txt`, and `README-CUSTOMER-TEST.md`.
- `/api/diagnostics/export` now writes a complete sidecar diagnostics bundle with `SUMMARY.txt`, `runtime-artifacts.json`, copied `app.log`, and `install-runs`, `real-run-locks`, `command-logs`, and `handler-transactions` directories even when some are empty; dev, release, and extracted customer package verification cover this contract
- VM/customer-machine handoff is refreshed by `scripts/next-p0-vm-smoke-action.js`; current transfer package hash is `e265c5698e6ce88fe953ca6d7d11473e2fe4fe273f18dedb1d7d20cd330272e5  vm-real-install-smoke-package.zip`, and the VM zip packer now serializes concurrent writes with a lock plus temporary `.tmp.zip` replacement to avoid `Compress-Archive` file-in-use failures
- `RUN-LOCAL-REAL-INSTALL-SMOKE.cmd` is available as a guarded local operator helper; it only calls `node scripts\run-local-real-install-smoke.js --execute`, warns about Git/Node/npm/PATH/global npm mutation risks, and is covered by `scripts/verify-local-real-install-smoke-helper.js`
- packaged customer zip verification now covers the bundled npm repair regression: npm remains `bundled-with-node`, Node is provider repair for broken npm, and npm verify does not require npm self-mutation evidence
- VM smoke evidence must be saved as `runtime/p0-status/vm-real-install-smoke.json` using `docs/vm-real-install-smoke.md`
- `scripts/verify-vm-real-install-smoke-evidence.js` validates the VM evidence file and only then allows `scripts/write-p0-status-report.js` to report `p0-complete`
- user has explicitly authorized controlled real install testing on this current computer, but this developer host is not the final zero-to-ready customer proof because many environment items are already installed; local controlled smoke is auxiliary for build verification, diagnostics, reproduction, and fixes
- clean Windows VM or another real customer machine is the required final P0 evidence source for the latest customer package
- real install code switches are intentionally enabled:
  - `REAL_INSTALL_EXECUTOR_IMPLEMENTED = true`
  - `env/manifest.json` has `realInstallEnabled = true`
  - `app.go` desktop bootstrap has `InstallMode: "real-install"` and `RealInstallEnabled: true`
- real install is still gated:
  - frontend sends real install payload only when desktop bootstrap exposes `real-install` and `realInstallEnabled`
  - sidecar requires a desktop one-click authorization ticket, runId, fresh environment check, run lock, checksum/integrity, prepared logs, guarded command allowlist, and process seal
  - real install smoke may run on the current host because the user has explicitly authorized this machine for controlled testing, but it is auxiliary evidence only
  - host real install smoke must use the guarded desktop/sidecar path or `scripts/run-local-real-install-smoke.js --execute`, with complete logs, diagnostics, and post-install verification, and must not be described as proof of clean customer-machine installation
  - the latest attempted `scripts/run-local-real-install-smoke.js --execute` was not run because the Codex escalation approval service returned `503 Service Unavailable`; continue with safe verification/build work until the controlled real smoke can be approved again
  - local smoke now supports preflight-only forced missing target previews with `--preview-missing-targets=<ids>`; this mode is rejected when combined with `--execute`, exercises the install queue on already-ready hosts, writes `local-smoke-preview-results.json` and `local-smoke-plan-summary.json`, and still exports complete diagnostics
  - latest non-mutating local smoke evidence is `runtime/local-real-install-smoke-20260609-163325386-pid13668`, with complete diagnostics bundle `runtime/local-real-install-smoke-20260609-163325386-pid13668/diagnostics/desktop-diagnostics-2026-06-09T08-33-27-300Z`
  - latest forced-missing preflight evidence is `runtime/local-real-install-smoke-20260609-163325463-pid8868`, with complete diagnostics bundle `runtime/local-real-install-smoke-20260609-163325463-pid8868/diagnostics/desktop-diagnostics-2026-06-09T08-33-27-388Z`; it proves a `git` target can enter the real install plan queue without mutating the host
  - local smoke runtime directories now include millisecond precision and `pid` to prevent parallel smoke runs from mixing logs or diagnostics
  - clean Windows VM or disposable machine remains required for final customer-machine confirmation of the latest package

This means the project has passed the code-level P0 gate for real install enablement, and the immediate next engineering loop is latest-package clean VM/customer-machine smoke, log-driven fixes from the returned diagnostics, rebuild, verification, and refreshed handoff.

## 9. Total-Control Management Method

User-visible coordination unit:

- Use the word `conversation` / `对话` for all planning, delegation, reporting, and management.
- If an internal Codex tool or legacy text says `thread` / `线程`, interpret it as `conversation` / `对话`.
- Helper work must be created and managed as visible Codex conversations whenever possible, so the user can see them in the conversation list.
- Every helper conversation must be told that the real project directory is `C:\Users\MSI\Desktop\aiAIgzx`.
- Project helper conversations must not be created as `projectless`; they must run in the saved project local workspace or a same-directory/project worktree conversation for `C:\Users\MSI\Desktop\aiAIgzx`.
- A helper conversation's own `cwd`, `outputs`, or `Documents\Codex\...` directory is only its conversation workspace; it is not the AI Code Hub project.
- Helper conversations must first switch to the canonical project directory before reading code, running checks, or making edits.
- Do not immediately archive completed helper conversations when the user needs visibility. First absorb their result, summarize it, and keep important ones pinned until cleanup is explicitly safe.
- Do not create parent-directory helper conversations and pretend they are correctly scoped. If the Codex app does not list `C:\Users\MSI\Desktop\aiAIgzx` as a saved project, first record the scoping blocker and keep doing local project work until the child directory is available as its own saved project.

Do not run one large open-ended pursuit goal for days.

Temporary "look only" instructions apply only to the named temporary target. They must not be copied into the total-control goal, must not become the project default, and must not stop forward work in `C:\Users\MSI\Desktop\aiAIgzx` after the temporary look is done.

Progress is the default. A control cycle may use reading, auditing, or recap only as a short setup step. It must then produce at least one concrete forward artifact: code, script, validation result, refreshed VM transfer bundle, safer handoff helper, clearer evidence collector, or exact executable VM next step.

Do not repeatedly read the full progress log or broad document set as a substitute for work. Read only the latest progress tail and the files needed for the current gap, then implement or verify.

Git push blockage, helper-conversation scoping blockage, missing returned VM evidence, or temporary user-only VM action must not freeze local project progress. When the external action is still pending, make that action shorter, safer, and easier to complete.

Use small controlled work cycles. The cycle must produce forward motion, not just more status text:

```text
define one small task
-> decide how many helper conversations should run in parallel
-> assign short tasks to multiple helper conversations when useful
-> restrict file scope for each conversation
-> helper conversation implements or verifies an immediately actionable fix
-> helper conversation delivers changed files, checks, findings, and the next executable step
-> total-control conversation reviews diff
-> total-control conversation runs verification
-> commit safety snapshot
-> decide next task
```

If the Codex app cannot create helper conversations in the canonical child project, the correct helper conversation count is `0` for that cycle. In that case the total-control conversation must keep implementing, verifying, refreshing the VM smoke transfer, or giving command-level VM handoff steps itself. It must not create parent-directory helper conversations and call that progress.

When the only remaining P0 blocker is returned VM evidence, the control conversation must not end a cycle by merely restating that blocker. Each cycle must reduce operator friction or evidence risk: generate or refresh the transfer folder, add or verify double-click helpers, make VM artifact discovery easier, harden collection/verification, protect returned evidence from overwrite, or provide a concrete file-and-command next action.

The total-control conversation owns:

- product direction
- priority
- conversation creation
- file ownership
- acceptance checks
- commits and pushes
- stopping runaway work

Helper conversations do not push. Helper conversations do not run long pursuit goals unless explicitly authorized for a short bounded objective. If a helper conversation must inspect first, that inspection is only a brief setup step and must turn into an edit, verification result, executable next action, or concrete blocker that moves P0 closer to completion.

## 10. Conversation Dispatch Rules

Every work cycle must explicitly decide the helper conversation count.

Default dispatch shape:

- Use 2 to 4 helper conversations for non-trivial cycles when tasks can run without file conflicts.
- Prefer progress conversations that either implement, verify, or deliver immediately actionable P0 work: UI, Sidecar, Manifest, Test/QA.
- Use one implementation conversation for a high-risk file, and a separate verification conversation to check the result when useful.
- Use fewer conversations when the task is tiny, the repository is dirty, or the files would conflict.
- Use more only when the task boundaries are clear or separated by ownership.
- Verification conversations must produce implementation-ready findings, a runnable check result, or a concrete blocker; they must not become a parking place for work that should be implemented.
- If the next step is obvious and safe, dispatch implementation or verification work; verification conversations exist to confirm a patch or catch a concrete blocker.
- If the next step is blocked only by returned VM evidence, keep improving the real handoff path or give the operator exact next steps; do not turn the cycle into passive waiting.

Each helper conversation prompt must state:

- canonical project directory
- first action: switch to `C:\Users\MSI\Desktop\aiAIgzx`
- task goal
- work mode: editable or verification-focused by default; inspection is only a short setup step before a concrete result
- allowed files
- file and high-risk operation boundaries
- acceptance checks
- deliver changed files, checks run, findings, and next executable step, then hand back for total-control acceptance without expanding scope
- no scope expansion
- no long pursuit goal

## 11. Conversation Roles

Use these roles when needed:

- Total Control: plan, coordinate, implement, verify, commit, push
- UI Conversation: desktop UI, environment-first flow, gates, recovery panel
- Sidecar Conversation: detection, install, verify, recovery execution logic
- Manifest Conversation: catalog data, software metadata, future extensibility
- Test Conversation: validation scripts, smoke tests, regression checks
- Product Verification Conversation: UX/product logic verification, with code edits only when assigned

Never let two conversations edit the same file at the same time.

## 12. File Ownership Guidelines

High-risk files:

- `sidecar-src/dev-sidecar.js`
- `src/app/app.js`
- `src/styles/app.css`
- `env/manifest.json`
- `scripts/verify-release-layout.js`
- `scripts/verify-real-install-readiness.js`

Rules:

- Only one active conversation may edit a high-risk file.
- If a task touches sidecar and UI, split it into two phases.
- If a task changes manifest behavior, update or run manifest/readiness validation.
- If a task changes user flow, update this control file or related docs when needed.

## 13. Verification Policy

Every change needs focused verification.

Minimum common checks when relevant:

```powershell
node --check sidecar-src\dev-sidecar.js
node scripts\verify-release-layout.js
node scripts\verify-real-install-readiness.js
node scripts\verify-desktop-install-recovery.js
```

UI changes should include:

```powershell
node scripts\verify-ui.js
node scripts\verify-environment-gate.js
node scripts\verify-desktop-bootstrap.js
node scripts\verify-desktop-env-check.js
```

Sidecar/recovery changes should include the closest affected runtime verifier plus:

```powershell
node scripts\verify-sidecar.js
node scripts\verify-release-sidecar.js
```

Do not claim real P0 completion until a real desktop one-click install path is implemented, guarded, verified, and intentionally enabled.

## 14. Git And Snapshot Policy

- Keep GitHub pushed before major management changes.
- Commit after each small completed layer.
- Do not push while another conversation is writing.
- Do not use `git add -A` unless the whole worktree scope is explicitly confirmed.
- Prefer explicit file staging.
- Commit messages should describe the layer completed.
- Push important stable points to GitHub.
- If a direction is wrong, revert to the last pushed snapshot instead of trying to untangle unknown edits.

## 15. Near-Term Roadmap

### Step A: Control And Audit

- Keep current safety snapshot as rollback point.
- Write and commit this total-control document.
- Create a P0 status table from code and tests.
- Keep `scripts/verify-p0-status-report.js` green so total-control wakeups can quickly see the P0 evidence table and final blockers.
- Identify final blockers before enabling real execution.

### Step B: UI Flow Lockdown

- Make environment detection the only active first-run flow.
- Lock or hide login/API/launcher/account until environment passes.
- Make the main action one-click install/repair.
- Make recovery UI consume `recoveryAvailability`.

### Step C: Real Install Final Checklist

- Use `real-executor-flip-checklist` as the canonical gate.
- Confirm every command row is ready except final executor switches.
- Implement the real guarded spawn only when logs, run lock, auth ticket, checksum/integrity, verify, fallback, recovery, and structured smoke evidence are ready.
- Flip final switches only after explicit approval.

### Step D: Login And Main App

- Environment pass opens login.
- Login opens main app.
- Launcher/API/account pages become usable only after environment and login gates pass.

### Step E: Commercial Backend Planning

- Define cloud management console scope.
- Define remote catalog schema and update security.
- Define account/plan/API route APIs.
- Do not block P0 desktop completion on full backend implementation.

## 16. Decision Rules

When uncertain, choose the path that:

1. helps a beginner user install the required environment,
2. keeps system mutation guarded and recoverable,
3. preserves future manifest-driven extensibility,
4. avoids expanding into management console or API/account work before P0,
5. creates a small verified commit instead of a long uncontrolled run.

