
## 2026-06-09 Customer Package 201137 Diagnostics Robust Write And Desktop GUI Catalog

Goal:
- Fix the customer diagnostics helper failure reported from package 20260609-190215: PowerShell `Set-Content : stream was not readable` while writing `sidecar-http-probe.json`.
- Add the newly requested graphical desktop app entries for Claude and Codex without breaking the P0 environment-first gate.
- Rebuild the only customer package that should be tested next.

Completed:
- Updated `scripts/write-customer-desktop-diagnostics.js`.
  - Added generated PowerShell helpers `Write-TextFile` and `Write-JsonFile`.
  - Replaced direct `ConvertTo-Json | Set-Content` diagnostics writes with robust value writes.
  - Kept copy failures as warnings instead of aborting diagnostics collection.
- Updated `env/manifest.json`.
  - Added optional/recommended `claude-desktop` for Claude Desktop / Claude Code Desktop.
  - Added optional/recommended `codex-desktop` for Codex Desktop App.
  - Both use official/manual install entries until stable pinned Windows installer URL, checksum, and silent install contracts are available.
  - P0 required items remain exactly seven: webview2, git, python, node, npm, claude, codex.
- Updated sidecar and frontend readiness summaries so optional desktop apps do not block login or the one-click P0 repair flow.
- Updated verifiers to use the new catalog shape: 9 total items, 7 required P0 items.
- Rebuilt release sidecar, desktop app, and customer real-use package.
- Refreshed `runtime/customer-real-use-handoff-latest`.

Current customer package to test:
- Folder: `runtime/customer-real-use-handoff-latest`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-201137.zip`
- SHA256: `3D32C3B67F2D5EEEFFBE7273C6280A63238AE64F06181C4FB380EF991E872E81`
- Older package `20260609-190215` is now stale and must not be tested again.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check src\app\app.js`
- `node --check frontend\dist\src\app\app.js`
- `node --check scripts\write-customer-desktop-diagnostics.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-sidecar.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\build-desktop.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\write-customer-desktop-diagnostics.js runtime\customer-desktop-diagnostics-helper`
- `node scripts\pack-customer-real-use-package.js`
- `node scripts\verify-customer-job-retry-package.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `cmd /c VERIFY-THIS-PACKAGE-SHA256.cmd` from `runtime\customer-real-use-handoff-latest` returned PASS.

Current conclusion:
- The diagnostics helper bug from `190215` is fixed in the new package.
- Claude/Codex graphical desktop app entries are now present as optional recommended catalog items, but they do not block the P0 environment/login gate.
- P0 remains `blocked-by-vm-real-install-smoke` at 9/10 until the latest package passes on a clean VM or another real customer machine.

# AI 工具箱开发进度记录

**最后更新：2026-06-08**
**当前路线：Windows 桌面端环境检测 + 一键自动安装。**

## 2026-06-09 Customer Package 190215 Claude Real Launch Fix

Goal:
- Fix the launcher page report where Claude showed "running" but no real Claude window opened.
- Remove the frontend fake-running timeout and require the desktop sidecar to perform a real, guarded Windows terminal launch.
- Rebuild the customer package so the next test uses one current package only.

Completed:
- Updated `sidecar-src/dev-sidecar.js`.
  - Added a guarded `/api/tools/launch` endpoint.
  - Added an explicit allowlist for `claude` and `codex`.
  - On Windows, sidecar preflights `claude --version` / `codex --version` through `cmd.exe`.
  - If preflight passes, sidecar opens a real visible `cmd.exe` terminal with `claude` or `codex`.
  - Unsupported tool ids such as `powershell` are rejected with `unsupported-tool`.
- Updated `src/app/app.js` and synchronized `frontend/dist/src/app/app.js`.
  - Added `launchingTools` state.
  - Added `requestToolLaunch()`.
  - `startLaunchableTool()` now awaits `/api/tools/launch` and only marks a tool running after sidecar success.
  - Removed the old `window.setTimeout` fake "running" path.
- Updated verifiers:
  - `scripts/verify-ui.js` guards the no-fake-running launcher behavior.
  - `scripts/verify-sidecar.js` guards the Claude launch plan and allowlist rejection.
  - `scripts/verify-release-sidecar.js` and `scripts/verify-customer-job-retry-package.js` guard packaged sidecar allowlist rejection.
  - `scripts/verify-release-layout.js` requires the launch API and verifier coverage.
- Rebuilt sidecar, desktop, and customer real-use package.
- Refreshed `runtime/customer-real-use-handoff-latest`.

Current customer package to test:
- Folder: `runtime/customer-real-use-handoff-latest`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-190215.zip`
- SHA256: `FBC1796BAB30F1092FFCEE9F2B7EB334F3B2BC95E5B1D9F7B4FD2319DE4D758D`
- Older package `20260609-181220` is now stale for the launcher retest.

Verified:
- `cmd /c claude --version` -> `2.1.165 (Claude Code)` on the developer host.
- `node --check sidecar-src\dev-sidecar.js`
- `node --check src\app\app.js`
- `node --check frontend\dist\src\app\app.js`
- `node --check scripts\verify-ui.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-customer-job-retry-package.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-sidecar.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\build-desktop.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\pack-customer-real-use-package.js`
- `node scripts\verify-customer-job-retry-package.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `cmd /c VERIFY-THIS-PACKAGE-SHA256.cmd` from `runtime\customer-real-use-handoff-latest`

Not run:
- Codex-controlled direct real window launch was requested, but the Codex escalation approval service returned `503 Service Unavailable`.
- No workaround was used. The packaged app path should now be used for the visible Claude launch retest.

Current conclusion:
- The previous launcher behavior was fake UI state, not a real Claude process launch.
- The next test is: use only `runtime/customer-real-use-handoff-latest\AI-Code-Hub-customer-real-use-job-retry-fix-20260609-190215.zip`, extract it, open `AI-Toolbox.exe`, pass environment/login/API line flow, click Claude, and confirm a real Windows terminal opens with Claude.

## 2026-06-09 Goal Recalibration: Clean Customer Machine Evidence

Goal:
- Stop treating the developer host as the final proof machine because it already has many environment items installed.
- Keep developer-host real smoke authorization only as auxiliary verification, reproduction, diagnostics, and fix support.
- Make the final P0 evidence source a clean VM or another real customer machine running the latest customer package.

Completed:
- Updated `docs/current-active-goal.md`.
- Updated `docs/total-control-goal-prompt-v4.md` to v9.
- Updated `PROJECT_CONTROL.md`.
- Updated `scripts/verify-total-control-progress-contract.js` so the goal verifier rejects the old "local host first proves zero install" target.

Current rule:
- Latest package remains `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-181220.zip`.
- SHA256 remains `CBE7B8D8863F2C1829350ADA7FE088019924FD8946CEEB3B32916581206C7FD3`.
- The developer host may run controlled smoke only as auxiliary evidence.
- Final P0 evidence must come from clean VM / another real customer machine.

## 2026-06-09 Customer Package 181220 UI Gate And Diagnostics Collector Fix

Goal:
- Fix the real customer-machine report where the environment screen showed 100% / all items installed, but the launcher still stayed locked behind "please finish environment detection and one-click install".
- Fix the customer diagnostics helper red `Copy-Item` error when copying runtime artifacts into a deep `runtime-source-*` folder.
- Rebuild and refresh the one package the user should test next.

Completed:
- Updated `src/app/app.js` and synchronized `frontend/dist/src/app/app.js`.
  - Added required-row readiness synchronization so all required installed rows set `state.checked = true`.
  - Kept the login gate intact: environment readiness opens login, but launcher/API/account still require login.
  - If rows become not-ready again, the environment gate is locked again.
  - Hides stale "continue repair" resume UI when all required environment rows are already ready.
- Updated `scripts/write-customer-desktop-diagnostics.js`.
  - Added safe copy wrapper `Copy-DiagnosticItem`.
  - Shortened generated runtime source folder labels to `rt-XX-*`.
  - Writes `copy-summary.json`.
  - Records copy failures as warnings / `copyError` instead of letting `Copy-Item` abort diagnostics collection.
- Updated diagnostics analysis in `scripts/summarize-desktop-diagnostics.js` so returned `runtime-source-*` and new `rt-*` folders are scanned as artifact roots.
- Updated verifiers:
  - `scripts/verify-ui.js` now guards the 100%-but-locked regression.
  - `scripts/verify-customer-job-retry-package.js` now guards the safe diagnostics copy contract.
- Rebuilt desktop app and packed a new customer real-use package.
- Refreshed `runtime/customer-real-use-handoff-latest`.

Current customer package to test:
- Folder: `runtime/customer-real-use-handoff-latest`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-181220.zip`
- SHA256: `CBE7B8D8863F2C1829350ADA7FE088019924FD8946CEEB3B32916581206C7FD3`
- Discard older package `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-152649.zip` and all earlier packages.

Verified:
- `node --check scripts\write-customer-desktop-diagnostics.js`
- `node --check src\app\app.js`
- `node --check frontend\dist\src\app\app.js`
- `node --check scripts\verify-ui.js`
- `node --check scripts\summarize-desktop-diagnostics.js`
- `node --check scripts\verify-customer-job-retry-package.js`
- `node scripts\verify-ui.js`
- `node scripts\summarize-desktop-diagnostics.js qqqqqqqqqq\desktop-diagnostics-20260609-174738`
- `node scripts\write-customer-desktop-diagnostics.js runtime\customer-desktop-diagnostics-helper`
- PowerShell parse check for `runtime\customer-desktop-diagnostics-helper\COLLECT-DESKTOP-DIAGNOSTICS.ps1`
- `node scripts\verify-desktop-diagnostics-summary.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node scripts\verify-import-and-analyze-desktop-diagnostics.js`
- `node scripts\build-desktop.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\pack-customer-real-use-package.js`
- `node scripts\verify-customer-job-retry-package.js`
- `node scripts\verify-bundled-npm-repair-real-install.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\run-local-real-install-smoke.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `cmd /c VERIFY-THIS-PACKAGE-SHA256.cmd` from `runtime\customer-real-use-handoff-latest`

Current conclusion:
- The old package `20260609-152649` should not be tested again.
- The next real/customer-machine test should use only `runtime/customer-real-use-handoff-latest\AI-Code-Hub-customer-real-use-job-retry-fix-20260609-181220.zip`.
- If the next test still fails or gets stuck, return the new `desktop-diagnostics-*` folder generated by the package's `COLLECT-DESKTOP-DIAGNOSTICS.cmd`.
- P0 remains `blocked-by-vm-real-install-smoke` at 9/10 until clean/customer-machine one-click evidence passes.

## 2026-06-09 Local Smoke Preview Targets And Unique Runtime Evidence

Goal:
- Keep moving the local real install path even when the developer host already has all seven environment items installed.
- Let total-control verify the real install planning queue and diagnostics without mutating the host.
- Prevent parallel local smoke runs from writing into the same runtime directory.

Completed:
- Updated `scripts/run-local-real-install-smoke.js`.
  - Added `--preview-missing-targets=<ids>` for preflight-only forced missing target previews.
  - The mode cannot be combined with `--execute`; it fails closed before starting sidecar work.
  - It writes `local-smoke-preview-results.json` and `local-smoke-plan-summary.json`.
  - It asserts `previewResultsControlled === true` and requires the forced target to enter the install queue.
  - Runtime directories now include milliseconds and `pid`, for example `local-real-install-smoke-20260609-163325386-pid13668`, so parallel runs cannot mix evidence.
- Added `scripts/verify-local-real-install-smoke-preview.js`.
  - Verifies `--execute --preview-missing-targets=git` is rejected.
  - Runs `--targets=git --preview-missing-targets=git`.
  - Confirms the plan has `git` in the install queue while still reporting no host mutation.
  - Confirms complete diagnostics directories are exported.
- Updated `scripts/verify-release-layout.js` to guard the preview mode, unique runtime stamp, and verifier.

Latest local evidence:
- Normal non-mutating smoke: `runtime/local-real-install-smoke-20260609-163325386-pid13668`
- Normal diagnostics bundle: `runtime/local-real-install-smoke-20260609-163325386-pid13668/diagnostics/desktop-diagnostics-2026-06-09T08-33-27-300Z`
- Forced missing preview smoke: `runtime/local-real-install-smoke-20260609-163325463-pid8868`
- Forced missing preview diagnostics bundle: `runtime/local-real-install-smoke-20260609-163325463-pid8868/diagnostics/desktop-diagnostics-2026-06-09T08-33-27-388Z`

Verified:
- `node --check scripts\run-local-real-install-smoke.js`
- `node --check scripts\verify-local-real-install-smoke-preview.js`
- `node scripts\verify-local-real-install-smoke-preview.js`
- `node scripts\run-local-real-install-smoke.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-total-control-progress-contract.js`

Current conclusion:
- On this already-ready host, total-control can now prove the install-plan queue and diagnostics path without pretending a real install happened.
- P0 remains `blocked-by-vm-real-install-smoke` at 9/10 until controlled real install evidence returns.

## 2026-06-09 Latest Customer Real-Use Handoff Folder

Goal:
- Stop the next customer-machine test from accidentally using an old runtime package.
- Give the operator one fixed folder that always contains the current valid package, hash, and next-action instructions.

Completed:
- Added `OPEN-CUSTOMER-REAL-USE-HANDOFF.cmd`.
- Added `scripts/prepare-customer-real-use-handoff.js`.
  - Finds the latest `AI-Code-Hub-customer-real-use-job-retry-fix-*.zip`.
  - Verifies its `.sha256`.
  - Recreates `runtime/customer-real-use-handoff-latest`.
  - Copies exactly the latest zip and `.sha256`.
  - Writes `CURRENT-PACKAGE.json`, `NEXT-ACTION.txt`, and `README-CUSTOMER-TEST.md`.
- Added `scripts/verify-customer-real-use-handoff.js`.
  - Requires exactly one customer zip in the handoff folder.
  - Requires the handoff zip to match the latest runtime package byte-for-byte.
  - Requires the SHA256 to match.
  - Requires instructions to launch `AI-Toolbox.exe`, check environment detection first, run one-click install/repair, and collect `desktop-diagnostics-*` with `COLLECT-DESKTOP-DIAGNOSTICS.cmd`.
- Updated `scripts/verify-release-layout.js` to require the handoff helper, preparer, and verifier.
- Updated `PROJECT_CONTROL.md` so wakeups point to the fixed handoff folder.

Current fixed customer handoff:
- Folder: `runtime/customer-real-use-handoff-latest`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-152649.zip`
- SHA256: `D7F98A311CD1D51A7B2A19C5862721AA58F53F0EA5A08E466289F72F4B045EA2`

Verified:
- `node --check scripts\prepare-customer-real-use-handoff.js`
- `node --check scripts\verify-customer-real-use-handoff.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\run-local-real-install-smoke.js`
- `node scripts\verify-local-real-install-smoke-helper.js`

Current conclusion:
- The next real-machine/customer-machine test should use only `runtime/customer-real-use-handoff-latest`.
- A controlled `node scripts\run-local-real-install-smoke.js --execute` attempt was requested after the handoff work, but Codex escalation approval returned `503 Service Unavailable`; no workaround was used.
- Latest non-mutating local evidence is `runtime/local-real-install-smoke-20260609-162331`, with diagnostics bundle `runtime/local-real-install-smoke-20260609-162331/diagnostics/desktop-diagnostics-2026-06-09T08-23-33-094Z`.
- P0 remains `blocked-by-vm-real-install-smoke` at 9/10 until real controlled install evidence returns, but the stale-package test risk is now reduced.

## 2026-06-09 Local Real Smoke Helper And Latest Preflight Evidence

Goal:
- Keep pushing the authorized local real install smoke path even while Codex escalation approval for `--execute` is returning `503 Service Unavailable`.
- Add a safe operator entry that still uses the project-controlled sidecar smoke script instead of manual npm/PATH/registry commands.

Completed:
- Added `RUN-LOCAL-REAL-INSTALL-SMOKE.cmd`.
- The helper warns about possible Git, Node.js, npm, Claude Code, Codex, PATH, global npm package, installer cache, and runtime log mutations.
- The helper has a cancellation pause before execution and only calls `node scripts\run-local-real-install-smoke.js --execute`.
- Added `scripts/verify-local-real-install-smoke-helper.js` to prove the helper does not run manual `npm install -g`, `setx`, `reg add`, inline PowerShell, or direct `AI-Toolbox.exe` launches.
- `scripts/verify-release-layout.js` now requires the helper and verifier.
- Ran the non-mutating local preflight again and generated complete diagnostics.

Latest non-mutating local evidence:
- Runtime: `runtime/local-real-install-smoke-20260609-160717`
- Diagnostics bundle: `runtime/local-real-install-smoke-20260609-160717/diagnostics/desktop-diagnostics-2026-06-09T08-07-19-395Z`
- Targets: `(none)`

Verified:
- `node --check scripts\verify-local-real-install-smoke-helper.js`
- `node scripts\verify-local-real-install-smoke-helper.js`
- `node scripts\verify-release-layout.js`
- `node scripts\run-local-real-install-smoke.js`

Blocked this cycle:
- `node scripts\run-local-real-install-smoke.js --execute` was requested through Codex escalation again, but the approval service returned `503 Service Unavailable`. The controlled host real smoke still did not execute; no workaround was used.

Current conclusion:
- The local real smoke path now has both a Codex-run path and a guarded double-click operator path, both using the same controlled script.
- P0 remains `blocked-by-vm-real-install-smoke` at 9/10 until either controlled host execute can run and/or clean VM/customer-machine evidence returns.

## 2026-06-09 VM Transfer Zip Lock And Refreshed Next Action

Goal:
- Keep the VM/customer-machine handoff stable when multiple readiness/next-action checks refresh the same `runtime/vm-real-install-smoke-package.zip`.
- Avoid `Compress-Archive` failures caused by one process reading or writing the zip while another process is replacing it.

Completed:
- Updated `scripts/pack-vm-real-install-smoke-package.js` to serialize zip writes with `vm-real-install-smoke-package.zip.lock`.
- The packer now writes to a unique temporary `.tmp.zip` file first, then replaces the final zip with retry handling for brief `EBUSY`/`EPERM`/`EACCES` windows.
- Updated `scripts/verify-release-layout.js` to guard the lock/temp/retry contract.
- Refreshed the VM transfer folder through `scripts/next-p0-vm-smoke-action.js`.

Current VM transfer:
- Folder: `runtime/vm-real-install-smoke-transfer`
- Package SHA256: `e265c5698e6ce88fe953ca6d7d11473e2fe4fe273f18dedb1d7d20cd330272e5  vm-real-install-smoke-package.zip`

Verified:
- `node --check scripts\pack-vm-real-install-smoke-package.js`
- `node scripts\pack-vm-real-install-smoke-package.js`
- `node scripts\verify-vm-real-install-smoke-package-zip.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-ready.js`
- `node scripts\next-p0-vm-smoke-action.js`

Blocked/Not run:
- A direct concurrent `Start-Process` stress test was not run because Codex escalation approval returned `503 Service Unavailable`. Sequential ready/next-action verification passed after the lock/temp zip fix.

Current conclusion:
- The VM handoff is refreshed and points to the latest transfer package hash above.
- P0 remains `blocked-by-vm-real-install-smoke` at 9/10 until a clean VM/customer-machine returns verified real smoke evidence.

## 2026-06-09 Complete Diagnostics Bundle And Customer Package 152649

Goal:
- Stop real-machine failures from producing partial diagnostics that force the user to repeatedly collect unclear folders.
- Make the built-in sidecar diagnostics export match the customer diagnostics helper expectations.
- Rebuild the release sidecar, desktop app, and customer package after the diagnostics export change.

Completed:
- Added complete sidecar diagnostics bundle generation in `sidecar-src/dev-sidecar.js`.
- `/api/diagnostics/export` now writes `SUMMARY.txt`, `runtime-artifacts.json`, the JSON diagnostics report, copied `app.log`, and the `install-runs`, `real-run-locks`, `command-logs`, and `handler-transactions` directories.
- Missing runtime artifact directories are created as empty placeholders so a returned diagnostics folder has a stable shape.
- `scripts/verify-sidecar.js`, `scripts/verify-release-sidecar.js`, and `scripts/verify-customer-job-retry-package.js` now verify the complete diagnostics bundle contract across dev, release exe, and extracted customer package.
- `scripts/run-local-real-install-smoke.js` now exports and verifies a complete diagnostics bundle even in non-mutating preflight mode, so an already-ready host still leaves inspectable local evidence.
- `scripts/verify-release-layout.js` now guards that local smoke preflight diagnostics behavior.
- Rebuilt release sidecar and desktop, then packed a new customer real-use zip.
- Updated the total-control goal docs so the first hard rule is: use all available resources to push P0 forward; local controlled real install testing is authorized; do not stop on "no authorization", Git, VM, or "just looking".

Current valid customer package:
- `runtime/AI-Code-Hub-customer-real-use-job-retry-fix-20260609-152649.zip`
- SHA256: `D7F98A311CD1D51A7B2A19C5862721AA58F53F0EA5A08E466289F72F4B045EA2`

Do not use older customer packages such as `20260609-131840`, `20260609-135503`, `20260609-140647`, or `20260609-150351` for the next real-machine test.

Verified:
- `node scripts\verify-total-control-progress-contract.js`
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-customer-job-retry-package.js`
- `node scripts\verify-sidecar.js`
- `node scripts\run-local-real-install-smoke.js`
- `node --check scripts\run-local-real-install-smoke.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\build-desktop.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-ui.js`
- `node scripts\pack-customer-real-use-package.js`
- `node scripts\verify-customer-job-retry-package.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-bundled-npm-repair-real-install.js`

Blocked this cycle:
- `node scripts\run-local-real-install-smoke.js --execute` was requested through Codex escalation twice, but the approval service returned `503 Service Unavailable`, so the controlled host real smoke did not run in this cycle. This is an approval-tool blockage, not a project-code failure.

Current conclusion:
- The new customer package includes the `.cmd` spawn fix, bundled npm repair fix, and complete packaged diagnostics export.
- On this machine, preflight still reports no install targets because all seven P0 environment items detect as ready; latest non-mutating local evidence is `runtime/local-real-install-smoke-20260609-154644`, with diagnostics bundle `runtime/local-real-install-smoke-20260609-154644/diagnostics/desktop-diagnostics-2026-06-09T07-46-45-909Z`.
- P0 remains `blocked-by-vm-real-install-smoke` at 9/10 until clean customer-machine/VM evidence is collected, but the local package/diagnostics layer is stronger and the next real-machine test must use package `20260609-152649`.

## 2026-06-09 Local `.cmd` Detection Fix And New Customer Package

Goal:
- Stop npm, Claude Code, and Codex from being falsely marked as repair because Windows `.cmd` paths with spaces were double-escaped when spawned through `cmd.exe`.
- Record that the user authorized controlled real install testing on this computer, and make local smoke the first test loop before VM/customer-machine confirmation.
- Rebuild the release sidecar, desktop app, and customer package after the fix.

Completed:
- Updated `docs/total-control-goal-prompt-v4.md`, `docs/current-active-goal.md`, and `PROJECT_CONTROL.md` to make controlled local real install smoke the immediate priority after user authorization.
- Fixed `sidecar-src/dev-sidecar.js` so `.cmd` / `.bat` invocations carry `windowsVerbatimArguments: true`; this prevents Node spawn from passing escaped quotes that Windows treats as part of the command name.
- Added regression coverage in `scripts/verify-sidecar.js` with an actual `npm.cmd` shim inside a path containing spaces.
- Made `scripts/verify-sidecar.js` and `scripts/verify-release-sidecar.js` use controlled fixture results for install-plan fallback assertions, so tests no longer depend on whether the developer machine already has Node/npm/Codex installed.
- Added a `completion-check` event for the dry-run "nothing to install" path so diagnostics still show the final recheck when the environment is already ready.
- Updated `scripts/run-local-real-install-smoke.js` so `--execute` on an already-ready machine exports diagnostics and exits successfully instead of failing on an empty target set.
- Updated `scripts/verify-total-control-progress-contract.js` to enforce the new local-test authorization wording.
- Rebuilt sidecar and desktop, then packed a new customer real-use zip.

Superseded customer package:
- `runtime/AI-Code-Hub-customer-real-use-job-retry-fix-20260609-150351.zip`
- SHA256: `72267A79E191982A1771F5B398EA265BCFD776C790BD7F5190B6EBF779EB3498`

Do not use this superseded package or older customer packages such as `20260609-131840`, `20260609-135503`, or `20260609-140647` for the next real-machine test.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-sidecar.js`
- `node scripts\verify-sidecar.js`
- `node scripts\run-local-real-install-smoke.js`
- `node scripts\run-local-real-install-smoke.js --execute`
- `node scripts\verify-ui.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-bundled-npm-repair-real-install.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\build-desktop.js`
- `node scripts\pack-customer-real-use-package.js`
- `node scripts\verify-customer-job-retry-package.js`

Current conclusion:
- The previous local smoke false repair state is fixed. On this machine, local smoke preflight and execute mode now report no targets because WebView2, Git, Python, Node.js, npm, Claude Code, and Codex all detect as ready; execute mode safely exports diagnostics instead of trying to install.
- The new customer package includes the `.cmd` spawn fix and passed customer-package verification.
- P0 still reports `blocked-by-vm-real-install-smoke` in the existing status gate until customer-machine/VM evidence is collected, but the immediate local detection blocker is cleared.

## 2026-06-09 Customer Package Bundled npm Repair Regression

Goal:
- Fix the customer real install failure where npm verify stopped before spawn with `real-command-runner-spawn-gate-not-cleared`.
- Prove the fix in the packaged customer zip, not only in source-level probes.

Completed:
- Added bundled npm provider repair behavior: when npm needs repair while Node is detected, Node stays in the work order as provider repair for npm.
- Marked bundled npm verify stages as verify-only and `verifyAfterPreviousMutationRequired: false`.
- Allowed verify-only / `bundled-with-node` verify stages to skip npm self-mutation evidence gates.
- Added `scripts/verify-bundled-npm-repair-real-install.js`.
- Strengthened `scripts/verify-customer-job-retry-package.js` so the extracted customer zip proves:
  - zip SHA-256 sidecar matches the zip
  - packaged manifest matches `build/bin/env/manifest.json`
  - packaged sidecar matches `build/bin/sidecars/env-sidecar.exe`
  - packaged manifest keeps npm as `bundled-with-node` with provider `node`
  - packaged sidecar accepts controlled preview results
  - Node is marked as provider repair for bundled npm
  - npm verify is verify-only and does not require self-mutation evidence
- Updated `scripts/verify-release-layout.js` to require this customer package regression coverage.
- Rebuilt sidecar, rebuilt desktop, and repacked the customer real-use zip.

Superseded customer package:
- superseded by `runtime/AI-Code-Hub-customer-real-use-job-retry-fix-20260609-150351.zip`
- superseded SHA256: `72267A79E191982A1771F5B398EA265BCFD776C790BD7F5190B6EBF779EB3498`

Do not use this superseded package or older customer packages such as `20260609-131840`, `20260609-135503`, or `20260609-140647` for the next real-machine test.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-customer-job-retry-package.js`
- `node scripts\verify-bundled-npm-repair-real-install.js`
- `node scripts\verify-real-executor-runtime-post-install-verify-binding.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\build-desktop.js`
- `node scripts\pack-customer-real-use-package.js`
- `node scripts\verify-customer-job-retry-package.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-embedded-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- The previous npm verify blocker is covered at source level and customer-package level.
- P0 remains `blocked-by-vm-real-install-smoke` until the current valid customer package passes a real desktop one-click install on a disposable/clean Windows machine.

## 2026-06-08 Real Install Switches Enabled, VM Smoke Required

Goal:
- Move P0 out of the old "real install switches are still off" state.
- Keep developer-host verification non-destructive.
- Make the next blocker explicit: a clean Windows VM real desktop one-click install smoke.

Completed:
- Enabled the three coordinated real-install switches:
  - `REAL_INSTALL_EXECUTOR_IMPLEMENTED = true`
  - `env/manifest.json` `realInstallEnabled = true`
  - desktop bootstrap `InstallMode: "real-install"` and `RealInstallEnabled: true`
- Wired executable real install jobs through the runtime dispatcher with run lock, fresh check, command logs, checksum verification, guarded runner, stage progress, final completion check, and job snapshots.
- Tightened the real job entry so `userAuthorized`, `executorEnabled`, and `desktopOneClick` must come from the parsed desktop one-click payload instead of being invented by the job runner.
- Passed runtime options into `buildRealInstallExecutorRuntimePlan()` so a fully authorized desktop run can dispatch.
- Updated authorization-ticket, flip-checklist, desktop bootstrap/env, and P0 status verifiers to the enabled-but-gated state.
- Rebuilt the desktop app and release sidecar, then synchronized `build/bin/env/manifest.json` and `build/bin/sidecars/env-sidecar.exe`.
- Updated P0 status to `blocked-by-vm-real-install-smoke`: 9/10 requirements complete; the only remaining blocker is real smoke in a clean Windows VM.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node scripts\verify-real-executor-authorization-ticket.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\build-desktop.js`

Current conclusion:
- Code-level P0 real-install enablement is no longer blocked by final switches.
- Do not run real install smoke on the developer host.
- Next required step is user-driven testing in a clean Windows 10/11 VM snapshot: install/open the packaged desktop app, confirm the first screen is environment detection, click one-click install, watch progress/logs/fallback/recovery, and verify login unlocks only after final environment completion check passes.

## 2026-06-08 P0 Status Report Gate

Goal:
- Give the total-control conversation a fast, machine-readable P0 status audit instead of rereading the long progress log every wakeup.
- Prove which P0 requirements are already complete and which blockers remain.
- Keep real install protected; do not enable downloads, installers, npm mutation, PATH repair, registry writes, or system mutation.

Completed:
- Added `scripts/write-p0-status-report.js`:
  - Writes `runtime/p0-status/p0-status.json` and `.md`.
  - Audits env-first desktop startup, the 7-item manifest catalog, manifest real-install metadata, one-click dry-run, progress/log/recovery surfaces, login gate, release artifact sync, final flip checklist, and real-install switches.
  - Reports the current status as `blocked-by-real-install-switches`.
  - Shows 8 of 9 tracked P0 requirements complete, with only real guarded install enablement still blocked.
  - Names the three intentional blockers:
    - `real-install-disabled`
    - `real-executor-not-implemented`
    - `desktop-bootstrap-real-install-disabled`
- Added `scripts/verify-p0-status-report.js`:
  - Runs the writer and verifies the report structure.
  - Proves all non-real-install P0 requirements are complete.
  - Proves the remaining blocker is still the intentional real-install switch set before user authorization.
- Updated `scripts/verify-release-layout.js`:
  - Requires the new P0 status writer and verifier as release inputs.
  - Adds static checks that the report preserves the user authorization gate and final-switch-only blocked state.
- Updated `PROJECT_CONTROL.md`:
  - Records the new P0 status audit and the current 8/9 completion state.
  - Records the third final switch in `app.go`: `RealInstallEnabled: false`.

Verified:
- `node --check scripts\write-p0-status-report.js`
- `node --check scripts\verify-p0-status-report.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-release-layout.js`

Current conclusion:
- The project now has a compact total-control status gate that says exactly where P0 stands.
- P0 is not complete because real guarded install remains intentionally disabled.
- The current remaining tracked blockers are not manifest data, UI flow, dry-run, recovery, login gating, or release sync. They are the final real install switches:
  - sidecar executor constant
  - manifest `realInstallEnabled`
  - desktop bootstrap `RealInstallEnabled`
- Next layer, after explicit user authorization: implement the real-install enablement change as one coordinated switch set, update verifiers from disabled-real-install assertions to enabled gated-real-install assertions, rebuild/sync release sidecar, run full release and desktop smoke checks, then perform any real install smoke only from the desktop one-click flow on a disposable machine.

## 2026-06-08 Guarded Real Command Spawn Error Event

Goal:
- Ensure the future guarded real command process helper records child process errors as structured events.
- Preserve failure evidence for recovery/support when child process creation or runtime spawn handling fails.
- Keep the real executor hard switch off; do not enable downloads, installers, npm mutation, PATH repair, or system mutation.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added a `spawn-error` event in the guarded real command process helper's child `error` handler.
  - The error event records item, stage, and error message before returning `guarded-real-command-error`.
  - Event logging failure is swallowed so the runner still returns a fail-closed process result.
- `scripts/verify-guarded-real-command-process-seal.js`:
  - Added static checks proving the process helper contains `spawn-error` logging and logs it before resolving the error result.
- `scripts/verify-release-layout.js`:
  - Added release static coverage for the spawn-error verifier.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-process-seal.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-process-seal.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-sidecar.js`

Current conclusion:
- Future real spawn failures now have a structured `spawn-error` event path, improving diagnostics and recovery evidence before the real executor is enabled.
- Real install remains blocked because `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, the manifest still has `realInstallEnabled: false`, and all guarded runner checks continue to stop at `real-executor-not-implemented`.
- Next layer: continue tightening the reviewed real spawn implementation path, then rebuild and run the full release/desktop smoke set before any executor flip.

## 2026-06-08 Guarded Real Command No-Spawn Finalization Block

Goal:
- Make the future real command runner stop before exit logging and finalization if the process helper did not actually create a child process.
- Prevent a start-log failure or any future pre-spawn process helper failure from being recorded as a normal spawn exit.
- Keep the real executor hard switch off; do not enable downloads, installers, npm mutation, PATH repair, or system mutation.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added a `processResult.willSpawn !== true` branch inside `runGuardedRealCommandRunner()`.
  - The runner now returns a fail-closed `guarded-real-command-process-did-not-spawn` style result before writing `spawn-exited` or calling `finalizeGuardedRealCommandRunnerLogs()`.
  - Runtime guarantees now report no installer/npm/path mutation/log finalization work for the no-spawn branch.
- `scripts/verify-guarded-real-command-process-seal.js`:
  - Added static checks proving the no-spawn branch exists before `spawn-exited` and before finalization.
- `scripts/verify-release-layout.js`:
  - Added release static coverage for the no-spawn branch verifier.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-process-seal.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-process-seal.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-sidecar.js`

Current conclusion:
- The future real runner can no longer continue to `spawn-exited` logging or command-result finalization if the process helper reports that no child process was created.
- Real install remains blocked because `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, the manifest still has `realInstallEnabled: false`, and all guarded runner checks continue to stop at `real-executor-not-implemented`.
- Next layer: continue tightening the reviewed real spawn implementation path, then rebuild and run the full release/desktop smoke set before any executor flip.

## 2026-06-08 Guarded Real Command Start Event After Process Seal

Goal:
- Tighten the future real command process entry so `spawn-started` is written only after the last process seal passes.
- Fail closed if the start event cannot be written, before any child process is created.
- Keep the real executor hard switch off; do not enable downloads, installers, npm mutation, PATH repair, or system mutation.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Moved the real runner `spawn-started` event into `runGuardedRealCommandProcess()`.
  - The process helper now writes `spawn-started` after `buildGuardedRealCommandProcessSeal(..., { processEntry: true })` passes and before `spawn(...)`.
  - If the start event cannot be written, the helper returns `guarded-real-command-start-log-failed` and does not create a child process.
  - The outer runner no longer writes `spawn-started` before the process seal.
- `scripts/verify-guarded-real-command-process-seal.js`:
  - Added static checks proving the process seal runs before `spawn-started`, `spawn-started` runs before child process creation, start-log failure is fail-closed, and the outer runner does not log start early.
- `scripts/verify-release-layout.js`:
  - Updated static release checks for the async process helper.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-process-seal.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-process-seal.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-sidecar.js`

Current conclusion:
- The future real spawn path now has a clearer event ordering guarantee: no `spawn-started` can be recorded before the final process seal, and no child process is created if the start event cannot be persisted.
- Real install remains blocked because `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, the manifest still has `realInstallEnabled: false`, and all guarded runner checks continue to stop at `real-executor-not-implemented`.
- Next layer: continue toward the reviewed real spawn implementation path, then rebuild and run the full release/desktop smoke set before any executor flip.

## 2026-06-08 Guarded Real Command Process Seal

Goal:
- Add a final pre-spawn seal for the future guarded real command process helper.
- Ensure the real process helper rechecks command, args, shell/detached flags, stdio log bindings, finalization paths, env allowlist, timeout, log placeholders, and mutation scope immediately before any future spawn.
- Keep the real executor hard switch off; do not enable downloads, installers, npm mutation, PATH repair, or system mutation.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `buildGuardedRealCommandProcessSeal()`.
  - `buildGuardedRealCommandRunnerPlan()` now exposes `processSeal`.
  - `runGuardedRealCommandProcess()` now calls the seal before creating a child process and returns a blocked result if the seal fails.
  - The seal blocks command/argument mismatches, `shell: true`, detached children, visible windows, stdio/finalization log mismatches, outside-root log paths, missing prepared logs, unsafe env inheritance, invalid timeouts, and mutating process scope.
  - Current state remains ready only up to the executor hard blocker: `real-executor-not-implemented`.
- Added `scripts/verify-guarded-real-command-process-seal.js`:
  - Proves the normal prepared runner path is sealed except for `real-executor-not-implemented`.
  - Proves command mismatch, shell enablement, detached mode, stdio mismatch, finalization mismatch, unsafe env, and missing logs are blocked.
  - Proves no `spawn-started` or `spawn-exited` events are written while the executor remains blocked.
- `scripts/verify-release-layout.js`:
  - Added the process seal verifier as a required release input.
  - Added static checks for the process seal and key blockers.
- `PROJECT_CONTROL.md`:
  - Recorded the process entry seal as part of the current known P0 safety state.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-process-seal.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-process-seal.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-guarded-real-command-runner-controlled-result.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-release-layout.js`

Current conclusion:
- The future real command process entry no longer relies only on upstream runner planning. It has its own last-moment seal before any child process can be created.
- Real install remains blocked because `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, the manifest still has `realInstallEnabled: false`, and the process seal itself still reports only the executor hard blocker in the prepared path.
- Next layer: continue tightening the guarded spawn implementation path, then run the full release/desktop smoke set after rebuilding the release sidecar.

## 2026-06-08 Structured Smoke Evidence For Real Executor Flip Checklist

Goal:
- Tighten the final real-executor flip checklist so release/desktop smoke readiness cannot be satisfied by raw boolean payload claims.
- Require structured evidence naming the exact verifier scripts that passed.
- Keep real install protected; do not enable downloads, installers, npm mutation, PATH repair, or system mutation.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added required release smoke scripts:
    - `scripts/verify-release-sidecar.js`
    - `scripts/verify-release-layout.js`
  - Added required desktop smoke scripts:
    - `scripts/verify-desktop-bootstrap.js`
    - `scripts/verify-desktop-env-check.js`
    - `scripts/verify-desktop-install-dry-run.js`
    - `scripts/verify-desktop-install-recovery.js`
  - Added structured smoke evidence normalization and gate validation.
  - `buildRealExecutorFlipChecklist()` now rejects bare `releaseSmokeVerified: true` / `desktopSmokeVerified: true` as insufficient evidence.
  - The checklist now exposes `smokeEvidence.release` and `smokeEvidence.desktop`, including `requiredScripts`, `missingScripts`, `rawBoolean`, and `satisfied`.
  - `/api/env/install/real-executor-checklist` accepts structured `releaseSmokeEvidence` and `desktopSmokeEvidence`.
- `scripts/verify-real-executor-flip-checklist.js`:
  - Proves default smoke blockers remain.
  - Proves raw boolean smoke claims remain blocked.
  - Proves partial script evidence remains blocked.
  - Proves complete structured release/desktop smoke evidence clears only those smoke blockers while final hard gates remain.
- `scripts/verify-release-layout.js`:
  - Added static assertions for the structured smoke evidence gate and verifier coverage.
- `PROJECT_CONTROL.md`:
  - Recorded that the final checklist requires structured smoke evidence rather than boolean claims.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-flip-checklist.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-real-install-admission.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-command-execution-boundary.js`
- `node scripts\verify-guarded-real-command-spawn-gate.js`
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- The final real executor checklist is now more auditable: smoke readiness must name the concrete release and desktop verifier scripts.
- The checklist still cannot enable real execution because `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, the manifest still has `realInstallEnabled: false`, and preview tickets remain non-executable.
- Next layer: continue toward guarded real command spawn implementation behind the desktop one-click flow; keep final switches disabled until explicit approval.

## 2026-06-08 Frontend Recovery Availability Consumption

Goal:
- Make the desktop environment recovery panel consume sidecar-provided recovery state instead of guessing from stale UI item states.
- Keep source UI and desktop `frontend/dist` UI synchronized.
- Keep real install protected; do not enable downloads, installers, npm mutation, PATH repair, or system mutation.

Completed:
- `src/app/app.js` and `frontend/dist/src/app/app.js`:
  - Added `recoveryAvailabilityForRun(run)`.
  - Added `recoveryTargetIds(run)`.
  - Added `itemsForRecoveryTargets(run, targetIds)`.
  - `resumableItems(run)` now prefers `run.recoveryAvailability || run.recovery`.
  - `recovery.available !== true` now returns no active repair items.
  - `recoveryAvailability.targetIds` maps to `run.items`; missing item ids get a small `{ id, name: id, state: "repair" }` placeholder.
  - Legacy state filtering remains only as fallback for old sidecars without recovery fields.
- `scripts/verify-ui.js`:
  - Added a static assertion that both source and desktop dist UI prefer sidecar recovery availability before the old state fallback.
- `PROJECT_CONTROL.md`:
  - Clarified that project helper conversations must not be created as `projectless`; project work must run in the saved project workspace, same-directory conversation, or project worktree for `C:\Users\MSI\Desktop\aiAIgzx`.

Verified:
- `node scripts\verify-ui.js`
- `node scripts\verify-environment-gate.js`
- Behavior probe for `available:false`, `targetIds` placeholder mapping, and legacy fallback.
- `git diff --check`

Current conclusion:
- The frontend recovery panel now consumes the recovery surface created by the sidecar recovery-availability layer.
- UI, sidecar recovery fields, and UI validation are aligned for this P0 recovery path.
- Real install remains protected by the final hard gates: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- Next layer: continue toward the guarded real executor path behind desktop one-click, using the current gap/readiness/admission/checklist verifiers before touching executor code.

## 2026-06-08 Desktop Recovery Availability Surface

Goal:
- Connect persisted/retryable install recovery evidence to the desktop job surfaces that the UI reads.
- Let the environment page know, in plain structured fields, whether a failed one-click install can be resumed and which items should be repaired.
- Keep this as a safe dry-run/recovery surface only; do not enable real installer execution yet.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `recoveryAvailability` snapshots for install jobs.
  - Added stable aliases `recovery` and `recoveryFromPrevious`.
  - Added persisted resume evidence summaries without exposing local resume-hint file paths to the UI.
  - `/api/env/jobs/latest` now returns recovery availability for persisted failed runs.
  - `/api/env/jobs/:runId/resume` now returns recovery availability and preserves the previous run recovery evidence on the new repair job.
  - Job snapshots/events now refresh recovery availability from current item states, so stale queued dependency targets do not remain resumable after they are skipped or verified.
- Updated `scripts/verify-desktop-install-recovery.js`:
  - Verifies failed dry-run jobs expose `recoveryAvailability.available === true`.
  - Verifies latest jobs expose the failed `codex` recovery target.
  - Verifies resume responses preserve recovery availability and previous-run evidence.
  - Verifies completed repair jobs no longer expose active recovery availability while keeping `recoveryFromPrevious`.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-desktop-install-recovery.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-persisted-resume-evidence.js`

Current conclusion:
- The desktop recovery UI/API surface is now wired to failed job state and resume responses.
- The user-facing environment page can now prefer `recoveryAvailability.targetIds` instead of guessing failed items from raw job arrays.
- Real install remains protected by the final hard gates: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- Next layer: wire the frontend recovery panel to prefer `recoveryAvailability`, then continue toward guarded real command spawn enablement behind the desktop one-click flow.

## 2026-06-08 Real Executor Persisted Resume Evidence

Goal:
- Make the P0 one-click install recovery chain survive a sidecar/process restart.
- Rebuild runtime fallback evidence from persisted `resume-hint.json` files instead of trusting loose payload flags.
- Keep the beginner-user source policy intact: domestic/primary failure can resume to global/fallback, but only after run lock and fresh environment check evidence are present.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added persisted resume evidence helpers:
    - `buildRuntimeFallbackResumeEvidenceFromResumeHint()`
    - `restoreRuntimeFallbackResumeEvidenceFromResumeHint()`
    - `restorePersistedFallbackResumeEvidenceForStage()`
  - Supported both persisted hint formats:
    - `guarded-real-command-resume-hint`
    - `real-executor-handler-resume-hint`
  - Persisted guarded command hints now include `sourcePriority`, so restart recovery can prove the failed attempt was primary/domestic.
  - Handler transaction hints now include `action: "try-fallback-source"` and `nextSource: "fallback"` when a primary source failure can legally continue to fallback.
  - Fallback stages now attempt persisted recovery before spawn-gate fallback evidence checks.
  - Explicit `resumeHintFile` recovery is strict: if the supplied hint is wrong or malformed, recovery fails instead of silently scanning another valid hint nearby.
  - Persisted recovery rejects outside-root files, malformed JSON, unsupported modes, wrong item/stage, stale fresh-check evidence, missing run lock, run-id mismatch, and non-domestic/non-primary failures.
- Added `scripts/verify-real-executor-persisted-resume-evidence.js`.
  - Proves persisted guarded command hints and handler transaction hints restore `runtime-fallback-resume-evidence`.
  - Proves fallback spawn gate consumes restored persisted evidence only up to `real-executor-not-implemented`.
  - Proves wrong item, stale fresh-check, missing run lock, outside-root, malformed JSON, and non-domestic primary hints are blocked.
  - Proves runtime dispatch restores persisted evidence before the fallback handler runs.
  - Proves no real installer, npm install, PATH repair, or system mutation happens.
- Updated `scripts/verify-release-layout.js`:
  - Added the new persisted resume verifier to required release inputs.
  - Added static checks for persisted recovery helpers, root-boundary blockers, item/fresh-check/run-lock blockers, and no-mutation assertions.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-persisted-resume-evidence.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-persisted-resume-evidence.js`
- `node scripts\verify-real-executor-runtime-fallback-resume-binding.js`
- `node scripts\verify-guarded-real-command-runner-controlled-result.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-executor-runtime-download-checksum-binding.js`
- `node scripts\verify-real-executor-runtime-post-install-verify-binding.js`
- `node scripts\verify-real-executor-runtime-npm-integrity-binding.js`
- `node scripts\verify-real-executor-runtime-authorization-ticket-binding.js`
- `node scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-real-executor-flip-checklist.js`

Current conclusion:
- The one-click install recovery base now has restart-safe fallback evidence.
- A future real run can persist a domestic-source failure hint, restart the sidecar, and still prove that fallback/global is allowed.
- User development authorization remains recorded in the active goal; the remaining blocker is not permission, but completing the guarded desktop execution chain and final switch criteria.
- Real install is still protected by final hard gates: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- Next layer: connect persisted resume evidence to the desktop recovery UI/job resume path, then continue toward guarded real command spawn enablement behind the desktop one-click flow.

## 2026-06-08 Real Executor Runtime Fallback Resume Binding

Goal:
- Bind global fallback handoff to runtime evidence created by a failed domestic source attempt.
- Prevent fallback source install/verify stages from running just because a payload says fallback is allowed.
- Preserve the beginner-user product rule: domestic source first, global source only after automatic failure classification.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `runtime-fallback-resume-evidence`.
  - Runtime snapshots now expose:
    - `fallbackResumeReady`
    - `fallbackResumeItemId`
    - `fallbackResumeStage`
    - `fallbackResumeFailedSource`
    - `fallbackResumeNextSource`
    - `fallbackResumeAction`
  - `finalizeGuardedRealCommandRunnerLogs()` now returns the structured resume hint payload it writes.
  - `runControlledGuardedRealCommandRunnerResult()` now refuses controlled results unless the spawn gate is clear except the executor hard switch.
  - Primary install/npm/verify failures can create fallback resume evidence only when finalization writes a retryable `try-fallback-source` resume hint.
  - Fallback source stages now require matching runtime fallback evidence for the same item, after run lock and fresh check.
  - Invalid fallback evidence cannot overwrite an already-valid primary fallback evidence.
- Added `scripts/verify-real-executor-runtime-fallback-resume-binding.js`.
  - Proves payload-only fallback evidence is blocked.
  - Proves valid `runtime-fallback-resume-evidence` clears the fallback gate only up to `real-executor-not-implemented`.
  - Proves wrong item and stale fresh-check fallback evidence are blocked.
  - Proves a primary controlled failure writes a resume hint and produces runtime fallback evidence.
  - Proves runtime controlled probe carries primary failure evidence into the fallback source install handoff.
  - Proves no real installer, npm install, PATH repair, or system mutation happens.
- Updated `scripts/verify-release-layout.js`:
  - Added the new fallback resume verifier to required release inputs.
  - Added static checks for `runtime-fallback-resume-evidence`, `fallback-resume-evidence-missing`, fallback action preservation, and no installer execution.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-runtime-fallback-resume-binding.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-runtime-fallback-resume-binding.js`
- `node scripts\verify-guarded-real-command-runner-controlled-result.js`
- `node scripts\verify-real-executor-runtime-download-checksum-binding.js`
- `node scripts\verify-real-executor-runtime-post-install-verify-binding.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-guarded-real-command-spawn-gate.js`
- `node scripts\verify-real-executor-runtime-authorization-ticket-binding.js`
- `node scripts\verify-real-executor-runtime-npm-integrity-binding.js`
- `node scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- The future real one-click runtime now has a checked handoff from domestic failure to global fallback.
- Fallback source stages cannot be entered by loose payload flags; they need runtime resume evidence created by the failed primary source attempt.
- Controlled test injection is also gated and cannot bypass checksum/authorization/fresh-check/spawn-gate readiness.
- Real install remains blocked by final hard gates: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- Next layer: continue wiring persisted transaction logs/recovery resume orchestration so a failed real run can be resumed from saved evidence across process restarts.

## 2026-06-08 Guarded Real Command Runner Controlled Result Handoff

Goal:
- Make guarded runner completion flow back into the real executor handler result.
- Ensure future successful install/npm runner completion can create the previous mutation evidence needed by post-install verify.
- Ensure failed runner completion produces resume/fallback evidence without spawning real commands in tests.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `runControlledGuardedRealCommandRunnerResult()`.
  - Controlled runner result finalizes supplied process data through `finalizeGuardedRealCommandRunnerLogs()` without spawning commands.
  - `runGuardedRealCommandHandlerHandoff()` now maps runner success/failure into the outer handler result instead of always returning `ok: false`.
  - Successful controlled runner handoff now returns `status: guarded-runner-completed` and clears handler blockers.
  - Failed controlled runner handoff preserves fallback/resume information from finalization.
  - Verify-stage success now continues to `completion-check`, while install/npm success continues to post-install verify.
- Added `scripts/verify-guarded-real-command-runner-controlled-result.js`.
  - Proves controlled successful install result marks the handler ok and writes an after snapshot.
  - Proves controlled successful npm result still requires runtime npm integrity evidence.
  - Proves controlled verify result consumes previous mutation evidence and hands off to completion check.
  - Proves controlled failure exit code `1619` writes a `guarded-real-command-resume-hint` pointing to fallback.
  - Proves no real installer, npm install, PATH repair, or system mutation happens.
- Updated `scripts/verify-release-layout.js`:
  - Added the new controlled runner result verifier to required release inputs.
  - Added static checks for the controlled runner result helper, success handoff, fallback handoff, resume hints, and no real installer/npm execution.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-runner-controlled-result.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-runner-controlled-result.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-guarded-real-command-result-finalization.js`
- `node scripts\verify-guarded-command-fixture-runner.js`
- `node scripts\verify-real-executor-installer-npm-handler.js`
- `node scripts\verify-real-executor-runtime-post-install-verify-binding.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- The guarded runner path can now report a completed command result back to the handler layer.
- This closes an important future gap: after the real runner is enabled, a successful install/npm stage can feed runtime previous mutation evidence for post-install verify.
- Failed command results can now carry structured fallback/resume hints.
- Real install remains blocked by final hard gates: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- Next layer: continue wiring retry/fallback resume orchestration and transaction log persistence behind the same desktop one-click gates.

## 2026-06-08 Real Executor Runtime Post-Install Verify Binding

Goal:
- Bind post-install verify to runtime proof that a previous install or npm mutation succeeded.
- Prevent verify stages from trusting loose payload-only `previousMutationSucceeded: true`.
- Keep this layer non-mutating while preparing the guarded desktop one-click real install chain.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `runtime-previous-mutation-evidence`.
  - Runtime snapshots now expose:
    - `previousMutationItemId`
    - `previousMutationStage`
    - `previousMutationSource`
    - `previousMutationReadyForVerify`
  - `runGuardedRealCommandHandlerHandoff()` now checks previous mutation evidence for `verify` stages.
  - Verify handoff now passes `previousMutationSucceeded` only when runtime evidence matches the same item and was produced after run lock plus fresh check.
  - Spawn gate now exposes `previousMutationEvidence` and `previousMutationEvidenceReady`.
  - Missing or invalid evidence adds `previous-mutation-evidence-missing`.
  - Controlled evidence mode can prove the handoff path without running installers, npm, PATH repair, or system mutation.
- Added `scripts/verify-real-executor-runtime-post-install-verify-binding.js`.
  - Proves payload-only `previousMutationSucceeded: true` cannot clear verify.
  - Proves valid `runtime-previous-mutation-evidence` clears verify only up to `real-executor-not-implemented`.
  - Proves wrong item evidence and stale fresh-check evidence are blocked.
  - Proves controlled runtime probe carries previous mutation evidence into verify.
  - Proves no real installer, npm install, PATH repair, or system mutation happens.
- Updated:
  - `scripts/verify-release-layout.js`
  - `scripts/verify-real-install-readiness.js`
  - `scripts/verify-guarded-real-command-runner-handler-integration.js`
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-runtime-post-install-verify-binding.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-runtime-post-install-verify-binding.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-executor-runtime-authorization-ticket-binding.js`
- `node scripts\verify-real-executor-runtime-npm-integrity-binding.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-real-run-lock-controlled.js`
- `node scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node scripts\verify-real-executor-runtime-fresh-check-binding.js`
- `node scripts\verify-real-executor-runtime-download-checksum-binding.js`
- `node scripts\verify-guarded-real-command-spawn-gate.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- Post-install verify now has runtime proof of the previous successful mutation instead of trusting a raw request flag.
- Verify cannot run for the wrong item or with stale evidence from before the fresh environment check.
- Real install is still blocked by the final hard gates: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- User authorization for developing the real one-click install capability is recorded, but actual system mutation must still happen only through the guarded desktop one-click sidecar flow.
- Next layer: continue wiring the real guarded command runner body/finalizer and retry/fallback handoff behind the existing gates, without flipping the final executor switches until the release checklist proves readiness.

## 2026-06-08 Real Executor Runtime Authorization Ticket Binding

Goal:
- Bind per-run desktop one-click authorization ticket evidence into the real executor runtime.
- Prevent install/npm/verify handoffs from trusting payload-only `authorizationTicketExecutable: true`.
- Require future command-bound stages to prove the ticket is tied to desktop one-click origin, runId, target ids, domestic/global source order, run lock, and fresh check evidence.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `runtime-authorization-ticket-evidence`.
  - Runtime snapshots now expose:
    - `authorizationTicketReadyExceptExecutor`
    - `authorizationTicketReady`
    - `authorizationTicketId`
    - `authorizationTicketRunId`
    - `authorizationTicketOrigin`
  - `runGuardedRealCommandHandlerHandoff()` now builds runtime authorization evidence for `install`, `npm-install`, and `verify` stages.
  - Command-bound handoffs now use runtime ticket evidence for the authorization gate instead of raw payload booleans.
  - Spawn gate now exposes `authorizationTicketEvidence` and `authorizationTicketEvidenceReady`.
  - Missing or invalid runtime ticket evidence adds `authorization-ticket-evidence-missing`.
  - Runtime ticket evidence checks:
    - issued ticket
    - user authorization
    - executor enablement request
    - desktop one-click origin
    - non-preview runId
    - runId match with held lock/runtime plan
    - not expired
    - ticket fresh-check readiness
    - stage target covered by expanded target ids
    - source order match
    - run lock held
    - fresh check after run lock
  - Evidence can be `readyExceptExecutor` while the final executor hard gate remains closed.
- Added `scripts/verify-real-executor-runtime-authorization-ticket-binding.js`.
  - Proves payload-only `authorizationTicketExecutable: true` cannot clear the gate.
  - Proves valid desktop preview ticket evidence clears the authorization gate only up to `real-executor-not-implemented`.
  - Proves wrong runId, wrong target, non-desktop origin, and stale fresh-check evidence are blocked.
  - Proves runtime controlled probe carries authorization evidence into command-bound stages.
  - Proves no real installer, npm install, PATH repair, or system mutation happens.
- Updated:
  - `scripts/verify-real-executor-runtime-npm-integrity-binding.js`
  - `scripts/verify-guarded-real-command-runner-handler-integration.js`
  - `scripts/verify-real-install-readiness.js`
  - `scripts/verify-release-layout.js`
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-runtime-authorization-ticket-binding.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-runtime-authorization-ticket-binding.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node scripts\verify-real-executor-runtime-fresh-check-binding.js`
- `node scripts\verify-real-executor-runtime-download-checksum-binding.js`
- `node scripts\verify-real-executor-runtime-npm-integrity-binding.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- Runtime evidence now covers the per-run desktop authorization ticket chain: desktop one-click -> bound runId/targets/source order -> run lock -> fresh check.
- Install/npm/verify stages no longer trust loose `authorizationTicketExecutable` booleans.
- Real install is still blocked: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- This layer does not run real installers, npm install, PATH repair, external downloads, or system mutation.
- Next layer: continue wiring the guarded real executor body/finalizer behind these gates, especially controlled spawn finalization, retry/fallback handoff, and desktop-only executable authorization.

## 2026-06-08 Real Executor Runtime Npm Integrity Binding

Goal:
- Bind npm package integrity evidence into the real executor runtime before any future Claude/Codex npm global install.
- Prevent future npm handoffs from relying on payload-only booleans or stale forged evidence.
- Require npm stages to prove package version, package args, selected registry args, integrity, run lock, and fresh check evidence are all aligned.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added runtime npm integrity state fields:
    - `npmIntegrityReady`
    - `npmPackageSpec`
    - `npmRegistry`
    - `npmIntegrity`
  - `runGuardedRealCommandHandlerHandoff()` now rebuilds npm integrity evidence from the guarded npm command at handoff time.
  - Npm handoff now blocks with `npm-integrity-evidence-missing` unless runtime evidence is ready.
  - Npm evidence now requires:
    - pinned package version
    - package spec present in npm args
    - selected registry present in npm args
    - package integrity present
    - run lock held
    - fresh environment check after run lock
  - Command allowlist now requires exact package spec and exact `--registry=<selected registry>` instead of accepting any registry-looking arg.
  - Registry and integrity metadata now flow through boundary row, preflight, log preparation, spawn gate, and runner allowlist repeat-check.
- Added `scripts/verify-real-executor-runtime-npm-integrity-binding.js`.
  - Proves payload-only `npmIntegrityEvidenceReady: true` cannot clear the gate.
  - Proves stale forged runtime evidence is rebuilt from the guarded command.
  - Proves unpinned package, missing package arg, missing registry arg, mismatched registry arg, and missing integrity are blocked.
  - Proves runtime controlled probe records npm evidence for the manifest Codex package.
  - Proves the final `real-executor-not-implemented` blocker still remains.
  - Proves no real `npm install -g`, installer, PATH repair, or system mutation happens.
- Updated `scripts/verify-release-layout.js`:
  - Added the new npm integrity verifier to required release inputs.
  - Added static checks for `runtime-npm-integrity-evidence`, `npm-integrity-evidence-missing`, exact registry/package arg blockers, and no npm execution coverage.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-runtime-npm-integrity-binding.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-runtime-npm-integrity-binding.js`
- `node scripts\verify-real-run-lock-controlled.js`
- `node scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node scripts\verify-real-executor-runtime-fresh-check-binding.js`
- `node scripts\verify-real-executor-runtime-download-checksum-binding.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- The runtime evidence chain now covers npm package installs: run lock -> fresh check -> pinned npm package/version -> exact selected registry arg -> integrity.
- Claude/Codex npm stages can no longer be cleared by loose booleans or stale evidence.
- Real install is still blocked: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- This layer does not run real npm install, installers, PATH repair, external downloads, or system mutation.
- Next layer: continue wiring the guarded real executor body behind the existing gates, especially the controlled command runner/finalizer path and desktop-only executable authorization.

## 2026-06-08 Real Executor Runtime Download And Checksum Binding

Goal:
- Bind download cache evidence and checksum evidence into the real executor runtime.
- Prevent future installer handoffs from relying on stale `checksumPassed: true` booleans.
- Require installer stages to see a verified cached artifact produced after run lock and fresh check evidence.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Runtime state now records:
    - `downloadCached`
    - `downloadCacheFile`
    - `checksumPassed`
    - `checksumFile`
    - `checksumValue`
    - `checksumAfterFreshCheck`
  - `updateRealExecutorRuntimeStateFromHandler()` now records download cache evidence after successful download.
  - Download handler results that include successful sha256 verification now also create runtime checksum evidence.
  - Standalone checksum handler results now create runtime checksum evidence.
  - Installer handoff checksum gate now requires `runtimeState.checksumEvidence.passed === true`.
  - Payload-only `checksumPassed: true` no longer satisfies installer spawn gates by itself.
- Added `scripts/verify-real-executor-runtime-download-checksum-binding.js`.
  - Proves installer handoff blocks with `checksum-not-passed` when it has only stale payload booleans.
  - Proves runtime checksum evidence satisfies the installer checksum gate.
  - Proves runtime controlled probe can download a loopback fixture, verify sha256, store cache/checksum evidence, and pass it to installer handoff.
  - Proves installer handoff still keeps `real-executor-not-implemented`.
  - Proves no real installer, npm install, PATH repair, or system mutation happens.
- Updated:
  - `scripts/verify-release-layout.js`
  - `scripts/verify-real-install-readiness.js`
  - `scripts/verify-guarded-real-command-runner-handler-integration.js`
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-runtime-download-checksum-binding.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-runtime-download-checksum-binding.js`
- `node scripts\verify-real-executor-download-checksum-handler.js`
- `node scripts\verify-real-executor-runtime-fresh-check-binding.js`
- `node scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node scripts\verify-real-executor-runtime-skeleton.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-run-lock-controlled.js`
- `node scripts\verify-real-install-admission.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- The runtime now carries the chain of evidence required before installer handoff: run lock -> fresh check -> download cache -> checksum.
- Installer handoff can no longer be cleared by loose booleans; it must see runtime checksum evidence.
- Real install is still blocked: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- This layer may download only the local loopback fixture in verification; it does not run real MSI/EXE installers, run `npm install -g`, repair PATH, or mutate the system.
- Next layer: bind npm package integrity/runtime evidence or installer finalizer handoff so npm/install stages have the same evidence chain before any future real mutation.

## 2026-06-08 Real Executor Runtime Fresh Check Binding

Goal:
- Bind fresh environment check evidence into the real executor runtime after the run lock stage.
- Prevent future download/checksum/install/npm/verify handoffs from relying on stale payload booleans.
- Require command-bound stages to see fresh check evidence produced after the lock is held.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - `runFreshEnvironmentCheckHandler()` now supports controlled fresh check evidence.
  - Controlled fresh check evidence is rejected with `fresh-env-check-run-lock-required` if the run lock is not held.
  - Real `checkAll(ctx)` fresh checks now mark whether they happened after the run lock.
  - Runtime state now records:
    - `freshEnvironmentCheckReady`
    - `freshEnvironmentCheckAfterRunLock`
    - `freshEnvironmentCheckRunId`
    - `freshEnvironmentCheckCheckedAt`
  - `updateRealExecutorRuntimeStateFromHandler()` now marks fresh check evidence only when it is attached after a held lock.
  - `realExecutorRuntimeOptionsForStage()` now forwards fresh-check evidence through runtime options.
  - `runGuardedRealCommandHandlerHandoff()` now requires runtime fresh-check-after-lock evidence for command-bound stages (`download`, `checksum`, `install`, `npm-install`, `verify`).
  - Payload-only `freshEnvironmentCheckReady: true` no longer satisfies install/npm/verify handoff gates by itself.
- Added `scripts/verify-real-executor-runtime-fresh-check-binding.js`.
  - Proves fresh-check evidence without a held run lock is rejected.
  - Proves install handoff blocks with `fresh-environment-check-missing` when it has only stale payload booleans.
  - Proves runtime fresh-check-after-lock evidence satisfies the guarded spawn gate.
  - Proves runtime controlled probe runs lock first, attaches fresh-check evidence second, and passes the evidence to later command-bound stages.
  - Proves final real executor blocker remains in place.
  - Proves no installer, npm install, PATH repair, download, or system mutation happens.
- Updated:
  - `scripts/verify-release-layout.js`
  - `scripts/verify-real-install-readiness.js`
  - `scripts/verify-guarded-real-command-runner-handler-integration.js`
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-runtime-fresh-check-binding.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-runtime-fresh-check-binding.js`
- `node scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node scripts\verify-real-executor-runtime-skeleton.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- The real executor runtime now has stateful fresh-check evidence after the run lock.
- Future command-bound stages can no longer proceed from a stale pre-lock boolean; they must see a fresh recheck after the exclusive run lock is held.
- Real install is still blocked: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- This layer still does not download files, run MSI/EXE installers, run `npm install -g`, repair PATH, or mutate the system.
- Next layer: bind download/checksum evidence into the runtime so installer stages require a verified cached artifact after lock and fresh check, while still keeping real installer/npm/PATH mutation blocked.

## 2026-06-08 Real Executor Runtime Run Lock Binding

Goal:
- Bind the controlled real run lock into the real executor runtime state.
- Make later download/checksum/install/npm/verify handoffs see `runLockHeld === true` only after the lock stage succeeds.
- Keep real execution blocked while proving the runtime state gate works.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `realExecutorRuntimeStateSnapshot()`.
  - Added `realExecutorRuntimeOptionsForStage()`.
  - Added `updateRealExecutorRuntimeStateFromHandler()`.
  - `runRealInstallExecutorDispatchRuntime()` now carries runtime state across handler probes.
  - The lock stage now marks runtime state as held after controlled acquisition.
  - The release-lock stage now clears runtime state.
  - Runtime probe stages now expose `runtimeStateBefore` and `runtimeStateAfter`.
  - Runtime result now exposes final `runtimeState`.
  - Runtime guarantees now expose controlled `willWriteRunLock`.
  - `runGuardedRealCommandHandlerHandoff()` now accepts run lock, fresh check, checksum, and previous mutation evidence from runtime state, not only from raw options.
- Added `scripts/verify-real-executor-runtime-run-lock-binding.js`.
  - Proves install handoff blocks with `run-lock-not-held` when no runtime lock exists.
  - Proves the same install handoff satisfies the run-lock gate when runtime state has `runLockHeld: true`.
  - Proves runtime lock state does not bypass `real-executor-not-implemented`.
  - Proves runtime controlled probe acquires lock first, passes lock state to later stages, and clears it at release-lock.
  - Proves no installer, npm install, PATH repair, download, or system mutation happens.
- Updated `scripts/verify-release-layout.js`:
  - Added the runtime lock binding verifier to required release inputs.
  - Added static assertions for runtime probe coverage, `run-lock-not-held`, runtime state propagation, release state clearing, controlled lock write guarantee, and no installer execution.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-runtime-run-lock-binding.js`
- `node scripts\verify-real-run-lock-controlled.js`
- `node scripts\verify-real-executor-runtime-skeleton.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current conclusion:
- The real executor runtime now has stateful lock evidence.
- Later guarded command stages can require `runLockHeld === true` based on the actual lock handler result.
- The final executor hard switch still blocks real spawn: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`, and `env/manifest.json` still has `realInstallEnabled: false`.
- This layer still does not download files, run MSI/EXE installers, run `npm install -g`, repair PATH, or mutate the system.
- Next layer: bind fresh environment check evidence into the runtime the same way, so install stages require a fresh recheck after the lock and before any future mutating stage.

## 2026-06-08 Controlled Real Install Run Lock

Goal:
- Complete the controlled real run lock layer for the desktop one-click installer path.
- Prevent two future real install runs from modifying cache, installers, npm, PATH, logs, or snapshots at the same time.
- Keep the lock write controlled-only and keep real download, MSI/EXE install, npm install, PATH repair, and system mutation blocked.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Completed `buildRealInstallRunLockPlan()` with explicit local blockers and separate gate blockers.
  - Added `readRealInstallRunLock()`.
  - Added `realInstallRunLockExpired()`.
  - Added `acquireRealInstallRunLock()`.
  - Added `releaseRealInstallRunLock()`.
  - Added explicit `controlledRealRunLockEnabled` parsing in `realInstallExecutionOptionsFromPayload()`.
  - Wired `acquireRealInstallRunLockHandler()` to acquire the lock only when controlled real run lock mode is explicitly enabled.
  - Wired `releaseRealInstallRunLockHandler()` to release the lock only when controlled real run lock mode is explicitly enabled.
  - Added `willWriteRunLock` to handler runtime guarantees so lock writes are visible and separate from system mutation.
- Added `scripts/verify-real-run-lock-controlled.js`.
  - Proves default mode does not write a lock file.
  - Proves controlled mode writes only the runtime global lock and transaction lock.
  - Proves duplicate acquisition returns `real-run-lock-already-held`.
  - Proves wrong runId release returns `real-run-lock-owned-by-another-run`.
  - Proves disabled release cannot remove a lock.
  - Proves owner release removes the lock.
  - Proves stale locks recover with `stale-real-run-lock-recovered`.
  - Proves handler integration can acquire/release in controlled mode without running installers, npm, PATH repair, downloads, or system mutation.
- Updated `scripts/verify-release-layout.js`:
  - Added the new controlled run lock verifier to required release inputs.
  - Added static assertions for controlled lock acquire/release, duplicate rejection, stale recovery, explicit enablement, handler integration, and non-mutation guarantees.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-run-lock-controlled.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-run-lock-controlled.js`
- `node scripts\verify-real-install-admission.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-real-executor-runtime-skeleton.js`

Current conclusion:
- The future real one-click install path now has a controlled exclusive run lock primitive.
- The lock can be validated in controlled runtime tests, but default desktop/API paths still do not acquire it.
- Real install is still not enabled: `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false` and `env/manifest.json` still has `realInstallEnabled: false`.
- This layer does not download files, run MSI/EXE installers, run `npm install -g`, repair PATH, or mutate the system.
- Next layer: bind the controlled lock result into the real executor runtime so later stages can require `runLockHeld === true`, then connect fresh environment check evidence and command log preparation before any future guarded spawn.

## 2026-06-08 Guarded Real Command Runner Preflight

Goal:
- Start the actual guarded command runner layer without spawning real MSI/EXE/npm commands.
- Add a preflight object that validates command allowlist, command log paths, admin/UAC policy, post-install verify handoff, PATH repair handoff, and completion-check login gate before any future real spawn.
- Keep the layer non-mutating and make it visible in real install plans and blocked snapshots.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `commandExecutionLogFilesForRow()`.
  - Added `buildGuardedRealCommandRunnerPreflight()`.
  - Added `buildGuardedRealCommandRunnerPreflightPlan()`.
  - Real install plans now include `commandRunnerPreflightPlan`.
  - Blocked real-install snapshots now preserve `commandRunnerPreflightPlan`.
  - Blocked snapshot summary now includes:
    - `commandRunnerPreflightRowCount`
    - `commandRunnerPreflightBlockerCount`
  - Command log path planning sanitizes path segments so odd run ids cannot escape the command log root.
- Added `scripts/verify-guarded-real-command-runner-preflight.js`.
  - Verifies every command-boundary row gets a guarded runner preflight row.
  - Verifies allowlist decisions are preserved.
  - Verifies planned log files stay inside the command log root.
  - Verifies preflight does not create log files yet.
  - Verifies admin/UAC rows preserve no-background-elevation and exit code `1602` cancellation handling.
  - Verifies PATH repair remains a separate blocked handoff for mutation rows.
  - Verifies verify rows remain read-only and keep completion-check login gate.
  - Verifies blocked snapshots preserve preflight summaries.
- Updated:
  - `scripts/verify-real-install-readiness.js`
  - `scripts/verify-sidecar.js`
  - `scripts/verify-release-sidecar.js`
  - `scripts/verify-release-layout.js`
- Release sidecar was rebuilt and synchronized:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-runner-preflight.js`
- `node scripts\verify-guarded-real-command-runner-preflight.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-real-command-execution-boundary.js`
- `node scripts\verify-real-executor-authorization-ticket.js`
- `node scripts\verify-real-executor-installer-npm-handler.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-env-check.js`

Current conclusion:
- The real command runner layer has started, but only as preflight.
- It now proves which command rows would be allowed, where logs would go, which rows need admin/UAC, and which handoffs must happen after execution.
- No real command is spawned.
- No real log files are created yet.
- No MSI/EXE, npm global install, PATH mutation, or system mutation is enabled.
- Next real work: turn this preflight into controlled log file preparation, then enforce allowlist immediately before a future spawn, then wire admin/UAC/user-cancel handling.

## 2026-06-08 Real Command Execution Boundary Contract

Goal:
- Add the final pre-execution boundary before any future real MSI/EXE, npm global install, PATH repair, or login unlock handoff can run.
- Make admin/UAC handling, real command allowlist, transaction log capture, PATH repair handoff, post-install verify handoff, and completion-check login gate visible in the plan and API.
- Keep every real command non-executing while `REAL_INSTALL_EXECUTOR_IMPLEMENTED` and `realInstallEnabled` remain false.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `commandAllowlistDecision()`.
  - Added `buildRealCommandExecutionBoundaryContract()`.
  - Added `buildRealCommandExecutionBoundaryPlan()`.
  - `buildInstallCapabilities()` now exposes `commandExecutionBoundary`.
  - `buildRealInstallExecutionPlan()` now includes `commandExecutionBoundaryPlan`.
  - `buildRealInstallBlockedSnapshot()` now preserves `commandExecutionBoundaryPlan` and summarizes command-boundary row/failure counts.
- The command boundary contract now records required gates:
  - desktop one-click authorization ticket
  - manifest readiness
  - fresh environment check
  - single run lock
  - domestic source first
  - sha256 before install
  - real command allowlist
  - admin/UAC policy
  - transaction log capture
  - installer/npm exit-code policy
  - post-install verify handoff
  - PATH repair handoff
  - completion-check login gate
- The boundary plan now emits rows for installer, npm-install, and verify handoffs.
  - MSI rows must go through `msiexec.exe`.
  - npm rows must pin package, version, registry, and integrity.
  - verify rows are marked read-only post-install checks.
  - installer/npm mutation rows keep PATH repair as a separate blocked handoff.
  - admin/UAC-sensitive installer rows are flagged.
- Added `scripts/verify-real-command-execution-boundary.js`.
  - Verifies the contract blocks real commands.
  - Verifies admin/UAC, log capture, PATH repair, verify, and completion-check login gates are required.
  - Verifies MSI/npm/verify rows are planned but non-executing.
  - Verifies blocked snapshots preserve command-boundary summaries.
- Updated verification coverage:
  - `scripts/verify-real-install-readiness.js`
  - `scripts/verify-sidecar.js`
  - `scripts/verify-release-sidecar.js`
  - `scripts/verify-release-layout.js`
- Release sidecar was rebuilt and synchronized:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-command-execution-boundary.js`
- `node scripts\verify-real-command-execution-boundary.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-real-executor-authorization-ticket.js`
- `node scripts\verify-real-executor-installer-npm-handler.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-env-check.js`

Current conclusion:
- The real executor now has an explicit command execution boundary contract.
- Future real command execution cannot be unlocked by a generic spawn call, arbitrary shell string, or loose boolean flag.
- Admin/UAC, command allowlist, log capture, PATH repair handoff, post-install verify, and completion-check login gate are now visible in capabilities, plans, blocked snapshots, and release verification.
- Real MSI/EXE execution, real `npm install -g`, PATH mutation, and real system mutation are still blocked.
- Next real work: implement the actual guarded real command runner behind this boundary, starting with log file preparation and command allowlist enforcement, then admin/UAC/user-cancel handling, then post-install verify and PATH repair handoff.

## 2026-06-08 Real Executor Authorization Ticket Gate

Goal:
- Make the future real one-click installer executable only from the desktop environment one-click flow.
- Replace loose boolean authorization with a per-run ticket contract bound to manifest version, schema version, runId, requested/expanded targets, source order, TTL, desktop origin, and fresh environment check.
- Keep real system mutation blocked while `REAL_INSTALL_EXECUTOR_IMPLEMENTED` and `realInstallEnabled` are still false.

Completed:
- `sidecar-src/dev-sidecar.js`:
  - Added `REAL_INSTALL_AUTHORIZATION_TICKET_TTL_MS`.
  - Added `REAL_INSTALL_DESKTOP_ONE_CLICK_ORIGIN`.
  - Added `buildRealInstallAuthorizationTicketBinding()`.
  - Extended `realInstallExecutionOptionsFromPayload()` to parse desktop one-click origin, runId, ticket timestamps, and fresh environment check readiness.
  - Extended `buildRealInstallAuthorizationTicket()` so tickets are bound to manifest version, schema version, one-time runId, requested target ids, expanded dependency target ids, domestic/global source order, desktop one-click origin, fresh check readiness, and TTL/expiry.
  - Extended `buildRealInstallExecutionGate()` with `desktop-one-click-origin-missing`, `authorization-run-id-missing`, `fresh-environment-check-missing`, `authorization-ticket-expired`, and `authorization-ticket-not-executable`.
  - Real install plan and blocked real install job now mark the fresh environment check as attached after `checkAll()`.
- `src/app/app.js` and `frontend/dist/src/app/app.js`:
  - Reserved the future real-install desktop one-click payload.
  - Normal dry-run remains unchanged.
  - Only when desktop bootstrap explicitly sets `installMode: "real-install"` and `realInstallEnabled: true` will the UI send `realInstall`, `authorizationPreview`, `userAuthorized`, `executorEnabled`, `desktopOneClick`, and `origin: "desktop-env-one-click"`.
- Added `scripts/verify-real-executor-authorization-ticket.js`.
  - Verifies no preview means no issued ticket.
  - Verifies forced authorization booleans are ignored without preview.
  - Verifies desktop one-click origin, runId, fresh environment check, and unexpired TTL are required.
  - Verifies target changes, runId changes, and manifest version changes produce different ticket ids.
  - Verifies issued preview tickets still cannot download, run installers, run npm, repair PATH, or mutate the system.
- `scripts/verify-release-layout.js`:
  - Added the new verifier to required release inputs.
  - Added static checks for ticket TTL, desktop origin, ticket binding, fresh-check blocker, expiry blocker, and non-executable preview ticket blocker.
- Release sidecar was rebuilt and synchronized:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-authorization-ticket.js`
- `node scripts\verify-real-executor-authorization-ticket.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-real-executor-download-checksum-handler.js`
- `node scripts\verify-real-executor-installer-npm-handler.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-desktop-env-check.js`

Current conclusion:
- The real executor authorization layer is now much stronger.
- A future real install cannot be unlocked by only sending `userAuthorized: true` or `executorEnabled: true`.
- The ticket must come from the desktop environment one-click flow, must be bound to the current run, must include a fresh environment check, and must not be expired.
- Real MSI/EXE execution, real `npm install -g`, PATH mutation, and real system mutation are still blocked.
- Next real work: implement the remaining pre-execution boundary for actual command execution, including admin/UAC handling, real command allowlist, installer log capture, PATH repair handoff, and post-install verify handoff before flipping the real executor implementation flag.

## 2026-06-08 User Authorization To Build Real Executor

Decision:
- The product owner has explicitly authorized moving beyond dry-run planning into real one-click installer implementation.
- Future development should not treat "user authorization missing" as a blocker for building the real executor code.
- The next implementation phase is to build the real executor handlers behind the existing safety gates.

What is now authorized for development:
- Implement real download handlers.
- Implement cached file sha256 verification.
- Implement silent MSI/EXE installer execution handlers.
- Implement npm global install handlers for Claude/Codex packages.
- Implement PATH repair planning and guarded mutation handlers.
- Implement post-install verification after every item.
- Implement completion recheck and login gate unlock after all required items pass.
- Implement domestic-primary and global-fallback execution, not just planning.
- Implement transaction logs, snapshots, resume hints, failure recovery, and blocked/failed job persistence.

Required safety boundary:
- Real executor code may now be developed.
- The desktop UI one-click action is the end-user authorization point for a real install run.
- Keep explicit gates in place so real system mutation only happens through the intended one-click install flow.
- Do not run ad-hoc real installers from tests or scripts.
- Tests must continue to use dry-run, fixture execution, local loopback downloads, or explicit guarded modes unless the user intentionally starts a real install run from the app.

Implementation direction:
- Replace the current scaffold-only handler contracts with guarded handlers in this order:
  1. run lock
  2. fresh environment check
  3. domestic download
  4. sha256 checksum
  5. silent installer or npm global install
  6. post-install verify
  7. fallback to global source only after domestic failure
  8. completion recheck
  9. login gate unlock
  10. release lock and persist transaction snapshot

Current status:
- Authorization to build the real executor is granted.
- The real executor is not complete yet.
- `realInstallEnabled` and `REAL_INSTALL_EXECUTOR_IMPLEMENTED` can be changed only when the guarded handlers and verification coverage are ready.

## 2026-06-08 Current Active Goal Handoff

Goal:
- Make the active goal impossible to miss for future AI/developer handoff.
- Record that the product owner has authorized real one-click installer executor development.
- Add the rule that every completed layer must be recorded, then work must continue to the next layer instead of stopping at planning/scaffold/fixture proof.

Completed:
- Added `docs/current-active-goal.md`.
- The active goal now explicitly says:
  - keep P0 focused on desktop environment detection and real one-click install
  - authorization to build the real executor is granted
  - do not stop at dry-run, preflight, handler map, dispatch plan, scaffold, fixture proof, or release sidecar sync
  - record each completed layer in `docs/development-progress.md` and `docs/development-progress.txt`
  - after P0 is complete, continue into P1/P2 instead of stopping
- Rebuilt `sidecars/env-sidecar.exe`.
- Synced `sidecars/env-sidecar.exe` to `build/bin/sidecars/env-sidecar.exe`.

Verified:
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current boundary:
- The active goal is updated and recorded.
- Release sidecar and desktop dry-run/recovery flows are still healthy.
- Real installer handlers are still not complete.
- Next step: implement the guarded real executor handler skeleton and fixture-verified dispatch path.

## 2026-06-08 Real Executor Handler Dispatch Plan

Goal:
- Move the real one-click installer closer to implementation by naming the future handler for every executor transcript stage.
- Keep the beginner flow intact: one click, domestic source first, global fallback only after failure, verify after each item, completion check before login.
- Make it impossible for future work to guess or fork the execution path: every transcript stage now has one handler contract.

Completed:
- Added `buildRealInstallExecutorHandlerMap()` in `sidecar-src/dev-sidecar.js`.
- Added `buildRealInstallExecutorDispatchPlan()` in `sidecar-src/dev-sidecar.js`.
- Real install plans now include `executorHandlerMap` and `executorDispatchPlan`.
- Blocked real-install snapshots now preserve both the handler map and dispatch plan.
- Install capabilities now expose the non-executing `executorDispatch` contract.
- Handler mapping is now explicit:
  - `lock` -> `acquireRealInstallRunLockHandler`
  - `fresh-check` -> `runFreshEnvironmentCheckHandler`
  - `download` -> `downloadInstallerToCacheHandler`
  - `checksum` -> `verifyCachedInstallerChecksumHandler`
  - `install` -> `runSilentInstallerHandler`
  - `npm-install` -> `runNpmGlobalInstallHandler`
  - `verify` -> `runPostInstallVerifyHandler`
  - `completion-check` -> `runCompletionEnvironmentCheckHandler`
  - `release-lock` -> `releaseRealInstallRunLockHandler`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

Current boundary:
- This is still not real installation.
- `realInstallEnabled` remains `false`.
- `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`.
- Every handler and dispatch row remains `implemented: false`, `canDispatch: false`, and `willExecute: false`.
- No real download, installer, npm install, PATH repair, log write, or system mutation is executed.
- Next real work: implement the guarded real handlers one by one behind authorization, run lock, checksum, transaction, rollback, and post-install verification gates.

## 2026-06-08 Real Executor Transcript Plan

Goal:
- Move the real one-click installer closer to implementation by linearizing future executor stages.
- Give future executor work a single non-executing transcript instead of requiring developers to infer order from workOrder, runnerPlan, transactionPlan, and audit data.
- Preserve the required order for beginner-safe installs: lock, fresh check, source attempt stages, completion check, release lock.

Completed:
- Added `buildRealInstallExecutorTranscript()` in `sidecar-src/dev-sidecar.js`.
- Real install plans now include `executorTranscript`.
- Install capabilities now expose a non-executing `executorTranscript` contract.
- Blocked real-install snapshots now preserve the transcript and summarize transcript stage count.
- Dev/release sidecar verifiers now assert:
  - transcript starts with `lock`
  - `fresh-check` runs before install stages
  - transcript includes download/checksum/npm/verify/completion-check stages when planned
  - transcript ends with `release-lock`
  - all transcript stages remain `willExecute: false`

Transcript order:
- `lock`
- `fresh-check`
- source attempt stages such as `download`, `checksum`, `install`, `npm-install`, `verify`
- `completion-check`
- `release-lock`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

Current boundary:
- This is still not real installation.
- `realInstallEnabled` remains `false`.
- `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`.
- The transcript is a non-executing implementation contract only.
- No real download/install/npm/PATH/system mutation is executed.
- Next real work: implement guarded executor stages against this transcript, still behind authorization, lock, and safety gates.

## 2026-06-08 Fixture Install Pipeline Run Lock Gate

Goal:
- Move the future real executor closer to safe execution ordering.
- Prove that an install pipeline must acquire a single-run lock before download, checksum, install, or verify stages.
- Keep all behavior fixture-only and non-mutating for the real system.

Completed:
- `runFixtureInstallPipeline()` now starts with a `lock` stage.
- The fixture pipeline stops before download when `fixtureRunLockEnabled` is not explicitly enabled.
- Successful fixture pipeline order is now:
  - `lock`
  - `download`
  - `checksum`
  - `install`
  - `verify`
- `runFixtureSourceAttemptSequence()` now passes fixture lock enablement into each source attempt.
- Installer execution, sidecar, readiness, and release-layout verifiers now assert the lock-before-download order.

Verified:
- `node scripts\verify-installer-execution-contract.js`
- `node scripts\verify-run-lock-contract.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`

Current boundary:
- This is still not real installation.
- `realInstallEnabled` remains `false`.
- `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`.
- The lock is enforced only in fixture install pipelines.
- No real download/install/npm/PATH/system mutation is executed.
- Next real work: move from fixture pipeline proof to a guarded real executor skeleton that can acquire the real lock only after explicit authorization and all gates pass.

## 2026-06-08 Fixture Run Lock Primitive

Goal:
- Move the future real executor closer to safe single-run behavior without enabling real download/install.
- Prove the lock lifecycle in a local fixture directory before any real cache write, installer execution, npm install, PATH repair, or system mutation exists.
- Make duplicate install runs, ownership checks, release, and stale-lock recovery testable.

Completed:
- Added `buildFixtureRunLockPlan()` in `sidecar-src/dev-sidecar.js`.
- Added `acquireFixtureRunLock()` using atomic lock-file creation.
- Added `releaseFixtureRunLock()` with owner/runId checks.
- Install capabilities now expose `fixtureRunLock` as a fixture-only contract.
- Added `scripts/verify-run-lock-contract.js`.
- Release layout validation now requires the run-lock verifier and fixture lock primitives.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Fixture lock behavior:
- Disabled by default; no lock file is written unless fixture lock execution is explicitly enabled.
- Lock file must stay inside the fixture root.
- First acquisition writes a fixture-only `run.lock`.
- Duplicate acquisition is rejected with the existing owner/runId.
- Release requires the same runId unless forced.
- Stale locks can be recovered and replaced in the fixture test path.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-run-lock-contract.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-run-lock-contract.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current boundary:
- This is still not real installation.
- `realInstallEnabled` remains `false`.
- `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`.
- The new lock primitive is fixture-only and does not acquire the future real install lock.
- No real MSI/EXE installer, `npm install -g`, PATH mutation, network install, or system mutation is executed.
- Next real work: wire the guarded executor stages so a future authorized real run acquires the real lock before download/cache/write/install stages.

## 2026-06-08 Real Install Blocked Run Snapshot And Lock Plan

Goal:
- Move one-click install closer to a resumable real executor without enabling real download/install.
- When an explicit real-install request is rejected, preserve a structured run record instead of returning only a 403 payload.
- Define the future single-run lock that must protect cache writes, installer execution, npm global install, PATH repair, logs, snapshots, and resume state.

Completed:
- Added `buildRealInstallRunLockPlan()` in `sidecar-src/dev-sidecar.js`.
- Real install plans now include a non-acquiring `lockPlan`.
- Install capabilities now expose `realInstallRunLock`.
- Explicit real install requests still return `403`, but now create a persisted `real-install-blocked` job snapshot with:
  - `runId`
  - `realInstallPlan`
  - `blockedSnapshot`
  - `realInstallLockPlan`
  - `realInstallBlocked: true`
- Blocked real-install snapshots are visible in latest jobs and diagnostics.
- Resume logic will not treat a blocked-before-start real-install run as a dry-run repair target.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

Current boundary:
- This is still not real installation.
- `realInstallEnabled` remains `false`.
- `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`.
- No real MSI/EXE installer, `npm install -g`, PATH mutation, network install, lock acquisition, or system mutation is executed.
- Next real work: implement the guarded executor stages that acquire the lock only after authorization, fresh env check, manifest gate, checksum gate, transaction plan, and runner audit all pass.

## 2026-06-08 Real Install Executor Stage Audit

Goal:
- Move one-click install closer to a real, safe Windows executor without enabling real download/install yet.
- Make every future real install stage machine-auditable before it can touch the computer.
- Record the hard pre-execution checks for download, checksum, MSI/EXE install, npm global install, post-install verify, logs, snapshots, source fallback, authorization, and UAC/admin-sensitive stages.

Completed:
- Added `buildRealInstallExecutorStageAudit()` in `sidecar-src/dev-sidecar.js`.
- Real install plans now include `executorStageAudit`.
- Install capabilities now expose a non-executing executor stage audit capability.
- Blocked real-install snapshots now preserve the executor stage audit and summarize failed pre-execution checks.
- Runner attempts now carry `installScope` and `requiresAdmin`, so the future executor can identify admin/UAC-sensitive stages.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Executor audit rules:
- Fresh environment check must happen before any mutating stage.
- Authorization ticket must be bound to manifest version and expanded target ids.
- Domestic source must run before global fallback.
- Checksum must pass before MSI/EXE install.
- npm package version and integrity must be pinned before npm global install.
- Installer/npm exit codes must be classified before fallback, retry, resume, or verify.
- Post-install verification must pass before the next item starts.
- Logs, snapshots, and resume hints must be planned before mutation.
- PATH repair remains blocked until the real executor is implemented and authorized.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-release-sidecar.js`

Current boundary:
- This is still not real installation.
- `realInstallEnabled` remains `false`.
- `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`.
- No real MSI/EXE installer, `npm install -g`, PATH mutation, network install, or system mutation is executed.
- Next real work: implement the guarded executor stages behind the audit, ticket, gate, transaction, and decision-plan model.

## 2026-06-08 Real Install Authorization Ticket Plan

Goal:
- Move one-click install closer to safe real execution without enabling real download/install.
- Add a per-run authorization ticket model so future real installs cannot start from only a boolean flag.
- Bind any future real-install run to manifest version, expanded target ids, source order, fresh env check, checksum, logs, and per-item verify requirements.

Completed:
- Added `buildRealInstallAuthorizationTicket()` in `sidecar-src/dev-sidecar.js`.
- Real install execution gate now includes an authorization ticket and blocks missing tickets with `authorization-ticket-missing`.
- Real install plans now include `authorizationTicket`.
- Install capabilities now expose the authorization ticket contract.
- Blocked real-install snapshots preserve the authorization ticket state.
- Preview authorization requests now produce a deterministic `preview-*` ticket id, but the ticket remains non-executing.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-installer-execution-contract.js`
- `node scripts\verify-npm-execution-contract.js`
- `node scripts\verify-path-repair-contract.js`
- `node scripts\verify-transaction-log-contract.js`
- `node scripts\verify-download-only-install.js`

Current boundary:
- This is still not real installation.
- `realInstallEnabled` remains `false`.
- `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`.
- No real MSI/EXE installer, `npm install -g`, PATH mutation, network install, or system mutation is executed.
- Next real work: implement the guarded executor behind this ticket/gate model.

## 2026-06-08 Real Install Stage Decision Plan

Goal:
- Move one-click install closer to real execution while still keeping real download/install disabled.
- Define what the future real runner must do after an MSI/EXE/npm command exits.
- Make fallback/retry/verify/reboot/cancel behavior visible in dev sidecar, release sidecar, and blocked real-install snapshots.

Completed:
- Added `decideRealInstallStageResult()` in `sidecar-src/dev-sidecar.js`.
- Added `buildRealInstallStageDecisionPlan()` in `sidecar-src/dev-sidecar.js`.
- Installer/npm runner stages now carry a non-executing `decisionPlan`.
- Capability responses now expose `stageDecisionPolicy`.
- Blocked real-install snapshots preserve the stage decision plan.
- Rebuilt and synchronized release sidecar:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Decision rules:
- Exit code `0`: continue to post-install verify.
- Exit code `3010`: record reboot required, then verify.
- Exit code `1619`: try fallback source when fallback source exists.
- Exit code `1618`: retry current source later and write resume hint.
- Exit code `1602`: stop because the user cancelled; require new authorization.
- Unknown failures: fail closed or use fallback only when policy allows it.

Verified:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-installer-execution-contract.js`
- `node scripts\verify-npm-execution-contract.js`
- `node scripts\verify-path-repair-contract.js`
- `node scripts\verify-transaction-log-contract.js`
- `node scripts\verify-download-only-install.js`

Current boundary:
- One-click install is still not a real installer.
- `realInstallEnabled` remains `false`.
- `REAL_INSTALL_EXECUTOR_IMPLEMENTED` remains `false`.
- No real MSI/EXE installer, `npm install -g`, PATH mutation, or system mutation is executed.
- Next real work: implement the guarded executor for download, hash verify, silent installer/npm execution, logs, PATH repair, per-item verify, and explicit user authorization.

## 1. 当前目标

```text
当前主线：
  做桌面端环境管家，不再按旧的“API 线路管家 / 一键启动器优先”路线开发。

第一价值：
  用户打开软件后第一屏看到环境检测；
  缺什么环境，点击“一键安装”；
  后台自动安装、自动校验、自动切换国内/国外源。

技术路线：
  Wails / WebView2 桌面壳
  + env-sidecar.exe
  + env/manifest.json
  + SQLite / app.log
  + NSIS 安装器

当前项目状态：
  Wails / WebView2 桌面壳骨架、frontend/dist 嵌入、env/manifest.json、canonical 开发版 sidecar、环境页门禁和 dry-run 一键安装队列已经存在。
  前端“一键安装”已接入 /api/env/install/preflight，用户点击后会先展示软件自动确认的缺失项、依赖顺序、国内源优先/国外源兜底计划，再创建 dry-run 安装 job。
  环境页安装面板已有结构化结果列表，会按环境项显示状态、安装源和校验结果，避免用户只能读日志。
  最近安装任务失败或未完成时，环境页会把可继续修复项同步显示到结果列表，已成功项不会重复处理。
  已新增 scripts/verify-desktop-toolchain.js，用于检查 Go / gofmt / Wails CLI / Node / release sidecar 是否可用；它只输出 PASS/INFO，不安装任何软件。
  已新增 scripts/write-desktop-readiness-report.js，用于生成 runtime/desktop-readiness/desktop-readiness.json，汇总桌面运行状态、阻塞项和下一步动作。
  已新增 scripts/build-sidecar-sea.js 和 scripts/verify-release-sidecar.js；当前已生成并验证发布版 sidecars/env-sidecar.exe。
  已新增 scripts/build-desktop.js；当前已生成 build/bin/AI-Toolbox.exe。
  build/bin 发布目录现在会携带 build/bin/env/manifest.json 和 build/bin/sidecars/env-sidecar.exe。
  已新增 scripts/verify-desktop-bootstrap.js；当前已验证编译后的桌面 exe 可从 build/bin 发布目录启动发布版 sidecar，bootstrap 默认第一屏为 env，并读取 build/bin/env/manifest.json。
  已新增 scripts/verify-desktop-env-check.js；当前已验证发布目录里的桌面 exe + 发布版 sidecar 可以实际调用 /health、/api/env/manifest、/api/env/check。
  已新增 scripts/verify-desktop-install-dry-run.js；当前已验证发布目录里的桌面 exe + 发布版 sidecar 可以实际调用一键安装 preflight、创建 dry-run job、轮询完成并执行 completion recheck。
  已新增 scripts/verify-desktop-install-recovery.js；当前已验证发布目录里的桌面 exe + 发布版 sidecar 可以模拟 codex dry-run 失败，并通过 /api/env/jobs/:runId/resume 继续修复失败项。
  `/api/env/manifest/validate` 现在返回 `readinessMatrix`，逐项列出真实安装前还缺固定版本、直链、文件名、sha256、静默参数、npm 包版本、npm integrity、来源证据和安装后校验中的哪些资料。
  已新增 scripts/write-real-install-gap-report.js，会把 `readinessMatrix` 输出为 `runtime/real-install-gap/real-install-gap.json` 和 `.md`，后续补真实安装资料优先看这个报告。
  当前缺口是：真实打开 Wails 桌面窗口做视觉验收、补齐真实安装数据、实现真实下载/hash 校验/安装/安装后复检。
  已新增真实安装前 readiness gate；当前正确状态是继续阻止真实安装，直到用户授权且 manifest 补齐直链、checksum、固定版本、npm 包完整性和来源证据。
  已新增本地 fixture-only 安装流水线，只验证 download → checksum → fixture spawn → marker verify；它证明一键安装底层链路顺序正确，但不运行真实安装器、不执行 npm install、不修改 PATH。
  不要再重复“新建 manifest / 新建 sidecar 开发接口 / 搭建桌面壳骨架”这些已完成的阶段任务，也不要继续深挖 API 线路页。

硬门槛：
  Wails 桌面壳只有在 sidecar /health 返回 ok: true 且 manifestReady: true 后，才允许向前端暴露 sidecar.baseUrl。
  端口活着但 env/manifest.json 不可读时，不能触发真实环境检测，也不能放行登录、API 或启动器。
```

## 2. 必读文件

```text
AGENTS.md
docs/desktop-development-plan.md
docs/modules/env-checker.md
docs/ai-development-map.md
docs/project-strategy-notes.md
docs/development-progress.md
```

## 3. 最新完成内容

### 2026-06-08: Installer exit-code policy added to real install plans

Goal:
- Move the future real installer closer to safe execution without running any installer.
- Define how Windows installer and npm exit codes will be interpreted before the executor is enabled.
- Prevent the future runner from treating every non-zero code as the same kind of failure.

Completed:
- `sidecar-src/dev-sidecar.js` now exposes:
  - `buildInstallerExitCodePolicy`
  - `classifyInstallerExitCode`
- `installerCommandForOperation()` now attaches `exitCodePolicy` to:
  - MSI command plans.
  - EXE command plans.
  - npm command plans.
- Real install `stagePlan` now carries exit-code policy on:
  - `install`
  - `npm-install`
- `runnerPlan`, `transactionPlan`, and `blockedSnapshot` preserve the same policy.
- The policy currently classifies important Windows installer codes:
  - `0`: success; must still run post-install verify.
  - `3010`: success, reboot required; still verify and record reboot need.
  - `1641`: success, reboot initiated/requested.
  - `1601`: Windows Installer service unavailable; retryable.
  - `1602`: user cancelled; stop and require new authorization.
  - `1603`: fatal installer error; retryable and may trigger fallback.
  - `1612`: install source unavailable; trigger fallback.
  - `1618`: another install already running; retry current source later.
  - `1619` / `1620`: package open or package validity issue; retry/fallback.
  - `1638`: another version installed; re-detect before continuing.
- `scripts/verify-real-install-readiness.js` now verifies:
  - MSI/EXE/npm command plans carry exit-code policies.
  - `3010` is treated as success with reboot and verify.
  - `1618` is retryable without fallback.
  - `1619` triggers fallback.
  - unknown MSI codes fail closed and allow recovery/fallback.
- `scripts/verify-sidecar.js` verifies the API plan and rejected real-install snapshot preserve exit-code policies.
- `scripts/verify-release-sidecar.js` verifies the packaged `sidecars/env-sidecar.exe` returns the same policies.
- `scripts/verify-release-layout.js` guards this coverage.
- Rebuilt and synchronized:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Conclusion:
```text
The future real installer now has a tested exit-code decision layer.

This matters for beginner users because the desktop app must know whether to:
verify success, show "restart required", retry later, switch source, or stop for user authorization.

Real installation is still not enabled:
no installer is executed.
no npm install -g is run.
no PATH repair or system mutation occurs.
realInstallEnabled remains false and real-executor-not-implemented remains the hard gate.
```

Verification:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath sidecars\env-sidecar.exe -Destination build\bin\sidecars\env-sidecar.exe -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-npm-execution-contract.js`
- `node scripts\verify-installer-execution-contract.js`
- `node scripts\verify-path-repair-contract.js`
- `node scripts\verify-transaction-log-contract.js`
- `node scripts\verify-download-only-install.js`

### 2026-06-08: Real install blocked snapshot added

Goal:
- Prepare the real one-click installer path without allowing any system mutation.
- Make explicit real-install requests return a structured blocked snapshot instead of only a plain 403 error.
- Preserve beginner-user safety while giving the next executor work a clear stage-by-stage shape.

Completed:
- `sidecar-src/dev-sidecar.js` now exposes `buildRealInstallBlockedSnapshot(plan, options)`.
- The blocked snapshot summarizes:
  - requested targets and dependency-expanded targets.
  - item, source-attempt, and stage counts.
  - domestic-first / global-fallback policy.
  - gate blockers, including `real-executor-not-implemented`.
  - transaction planning without writing transaction files.
  - non-resumable state before any real install starts.
- Explicit `/api/env/install` requests with `realInstall: true` still return `403`, but now also include `blockedSnapshot`.
- The blocked snapshot guarantees:
  - no download.
  - no installer execution.
  - no `npm install -g`.
  - no PATH repair.
  - no install log writes.
  - no system mutation.
- `scripts/verify-real-install-readiness.js` verifies the blocked snapshot builder directly.
- `scripts/verify-sidecar.js` verifies the development sidecar returns the blocked snapshot on rejected real install requests.
- `scripts/verify-release-sidecar.js` verifies the packaged `sidecars/env-sidecar.exe` returns the same blocked snapshot.
- `scripts/verify-release-layout.js` now guards this coverage.
- Rebuilt and synchronized:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Conclusion:
```text
The real install path now fails closed with a structured blocked snapshot.

This is progress toward the real executor because the future runner now has a stable shape for:
blocked stages, source attempts, transaction planning, and recovery messaging.

Real installation is still not enabled:
realInstallEnabled remains false.
real-executor-not-implemented remains the hard gate.
no downloader, installer, npm command, PATH repair, or system mutation runs.
```

Verification:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath sidecars\env-sidecar.exe -Destination build\bin\sidecars\env-sidecar.exe -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-npm-execution-contract.js`
- `node scripts\verify-installer-execution-contract.js`
- `node scripts\verify-path-repair-contract.js`
- `node scripts\verify-transaction-log-contract.js`
- `node scripts\verify-download-only-install.js`

### 2026-06-08: Release npm command plan pinned and verified

Goal:
- Move the Claude/Codex part of one-click install closer to the future real installer.
- Make npm-based tools use generated command plans from manifest data, not hand-written ad hoc args.
- Verify the same npm command planning through source tests and the packaged release sidecar.

Completed:
- `sidecar-src/dev-sidecar.js` now includes `npmInstallArgsForOperation(operation)`.
- `installerCommandForOperation()` now derives npm install args from:
  - `package`
  - `packageVersion`
  - `registry`
- The generated npm command shape is:
  - `npm install -g <package>@<version> --registry=<registry>`
- Codex domestic source is now verified as:
  - package: `@openai/codex@0.137.0`
  - registry: `https://registry.npmmirror.com`
  - integrity: `sha512-1jUsCnzDBwv7Z4VFZajIlsz41fC18qg6d5qK4PEZhiUk0zJHS90/uGBA70aQPUJLTUZShvyKVAANjw6J/D9eYQ==`
- Codex global fallback is now verified as:
  - package: `@openai/codex@0.137.0`
  - registry: `https://registry.npmjs.org`
- `scripts/verify-real-install-readiness.js` verifies generated npm args, pinned registry, package spec, and integrity propagation.
- `scripts/verify-sidecar.js` verifies the `/api/env/install/plan` API exposes Codex domestic/global npm command plans.
- `scripts/verify-release-sidecar.js` now starts `sidecars/env-sidecar.exe` and verifies the packaged sidecar returns the same Codex npm command plan.
- `scripts/verify-release-layout.js` now guards these checks so future edits cannot remove npm command planning coverage silently.
- Rebuilt and synchronized:
  - `sidecars/env-sidecar.exe`
  - `build/bin/sidecars/env-sidecar.exe`

Conclusion:
```text
The future real installer now has explicit, pinned npm command planning for Codex:
domestic registry first, global registry fallback, fixed package version, and integrity metadata.

Real installation is still not enabled:
no real npm install -g is run.
no registry network request is made by the normal desktop flow.
no installer is executed.
no PATH or system environment is changed.
realInstallEnabled remains false and real-executor-not-implemented still blocks execution.
```

Verification:
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath sidecars\env-sidecar.exe -Destination build\bin\sidecars\env-sidecar.exe -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-npm-execution-contract.js`
- `node scripts\verify-installer-execution-contract.js`
- `node scripts\verify-path-repair-contract.js`
- `node scripts\verify-transaction-log-contract.js`
- `node scripts\verify-download-only-install.js`

### 2026-06-08: Transaction log and resume-hint fixture proof

Goal:
- Move the real one-click installer closer to a recoverable product flow without running real installers.
- Prove that future real install stages will have before/after snapshots, stdout/stderr logs, event logs, and retry hints.
- Make failures traceable so beginner users can resume repair instead of being stranded after a partial install.

Completed:
- `sidecar-src/dev-sidecar.js` now exposes `buildTransactionLogContract`.
- The transaction logging contract is included in `/health`, `/api/env/install/preflight`, and `/api/env/install/capabilities`.
- The contract states:
  - real transaction logging is not implemented.
  - real install log writes are blocked.
  - real snapshot writes are blocked.
  - real rollback plan writes are blocked.
  - fixture transaction logging is implemented but disabled by default.
  - fixture transaction files must stay inside `fixtureRoot`.
  - retryable failures must write a resume hint.
- `scripts/verify-transaction-log-contract.js` now proves:
  - fixture transaction logging is disabled by default.
  - transaction directories outside `fixtureRoot` are rejected.
  - success path writes before snapshot, stdout/stderr logs, events, and after snapshot.
  - failure path writes before snapshot, stdout/stderr logs, failure event, and `resume-hint.json`.
  - success and failure stage order are preserved.
- `scripts/verify-real-install-readiness.js`, `scripts/verify-sidecar.js`, `scripts/verify-release-sidecar.js`, and `scripts/verify-release-layout.js` now guard this contract.

Conclusion:
```text
The future real installer now has a tested transaction logging shape:
before snapshot -> stage logs/events -> after snapshot on success
before snapshot -> stage logs/events -> resume hint on retryable failure

Real installation is still not enabled:
no installer or npm install -g is run.
no real install log, snapshot, rollback plan, or system path is written.
Only fixture transaction files inside a test fixture root can be written, and only when tests explicitly enable them.
```

Verification:
- `node scripts\verify-transaction-log-contract.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: PATH repair safety contract and fixture proof

Goal:
- Move one-click install closer to the real beginner experience where installed tools must also be usable from command line.
- Cover the common failure case: Git/Node/Python/Claude/Codex is installed, but the command is not found because PATH is not repaired.
- Prove PATH repair order with local fixtures without writing Windows user or machine environment variables.

Completed:
- `sidecar-src/dev-sidecar.js` now exposes `buildPathRepairContract`.
- The PATH repair contract is included in `/health`, `/api/env/install/preflight`, and `/api/env/install/capabilities`.
- The contract states:
  - real PATH repair is not implemented.
  - real user PATH writes are blocked.
  - real machine PATH writes are blocked.
  - real PATH repair must not mutate the system.
  - fixture PATH repair is implemented but disabled by default.
  - fixture PATH repair may only write a snapshot file inside `fixtureRoot`.
  - command resolution must pass after repair before the next item can start.
- `scripts/verify-path-repair-contract.js` now proves:
  - real PATH repair reports `real-executor-not-implemented`.
  - fixture PATH repair is disabled by default.
  - fixture PATH entries outside `fixtureRoot` are rejected.
  - snapshot files outside `fixtureRoot` are rejected.
  - unresolved commands still block repair.
  - enabled fixture repair runs stages in order: snapshot, repair, verify-command-resolution.
- `scripts/verify-real-install-readiness.js`, `scripts/verify-sidecar.js`, `scripts/verify-release-sidecar.js`, and `scripts/verify-release-layout.js` now guard this contract.
- Rebuilt and synchronized `sidecars/env-sidecar.exe` and `build/bin/sidecars/env-sidecar.exe`.

Conclusion:
```text
The one-click install path now has a planned and verified PATH repair layer.

Real installation is still not enabled:
no real Windows PATH is read or written.
no user or machine environment variable is changed.
no installer or npm install -g is run.
Only fixture snapshot files inside a test fixture root can be written, and only when tests explicitly enable them.
```

Verification:
- `node scripts\verify-path-repair-contract.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: npm execution safety contract and Claude/Codex fixture proof

Goal:
- Move the Claude/Codex part of one-click install closer to real execution without running `npm install -g` on the user's computer.
- Make npm execution a separate, visible capability contract instead of hiding it inside generic installer execution.
- Prove the order for npm-based tools with local fixtures: package metadata -> fixture npm install -> post-install command verify.

Completed:
- `sidecar-src/dev-sidecar.js` now exposes `buildNpmExecutionContract`.
- The npm contract is included in `/health`, `/api/env/install/preflight`, and `/api/env/install/capabilities`.
- The contract states:
  - real npm global install is not implemented.
  - real `npm install -g` is blocked.
  - real registry network access is blocked.
  - real npm execution must not mutate the system.
  - fixture npm execution is implemented but disabled by default.
  - fixture npm commands must stay inside `fixtureRoot`.
  - package version and integrity must be pinned before npm execution.
  - post-install command verification must pass before the next item can start.
- `scripts/verify-npm-execution-contract.js` now proves:
  - real npm execution reports `real-executor-not-implemented`.
  - fixture npm execution is disabled by default.
  - missing package metadata stops before execution.
  - fixture command boundary rejects scripts outside the fixture root.
  - enabled fixture pipeline runs stages in order: package metadata, npm install, verify.
  - Claude/Codex-style command verification succeeds only after the fixture install marker exists.
- `scripts/verify-real-install-readiness.js`, `scripts/verify-sidecar.js`, `scripts/verify-release-sidecar.js`, and `scripts/verify-release-layout.js` now guard this contract.
- Rebuilt and synchronized `sidecars/env-sidecar.exe` and `build/bin/sidecars/env-sidecar.exe`.

Conclusion:
```text
The npm/Claude/Codex stage now has a safety contract and a complete fixture proof.

Real installation is still not enabled:
no real npm install -g is run.
no registry network request is made by default.
no PATH repair is executed.
no system environment is mutated.
Only fixture scripts inside a test fixture root can execute, and only when tests explicitly enable them.
```

Verification:
- `node scripts\verify-npm-execution-contract.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: Installer execution safety contract and fixture runner proof

Goal:
- Move toward the real installer stage without running real installers on the user's computer.
- Define the boundary between future real MSI/EXE/npm/PATH execution and current fixture-only execution.
- Prove the complete stage order with local fixtures: download -> checksum -> fixture install -> verify, including domestic-to-global fallback.

Completed:
- `sidecar-src/dev-sidecar.js` now exposes `buildInstallerExecutionContract`.
- The contract is included in install capabilities and states:
  - real installer execution is not implemented.
  - real MSI/EXE execution is blocked.
  - real npm global install is blocked.
  - PATH repair is blocked.
  - fixture execution is implemented but disabled by default.
  - fixture commands must remain inside `fixtureRoot`.
  - checksum must pass before any install stage.
- `scripts/verify-installer-execution-contract.js` now proves:
  - real executor contract reports `real-executor-not-implemented`.
  - fixture install spawn is disabled by default.
  - fixture command boundary rejects scripts outside the fixture root.
  - fixture pipeline stops at the download gate unless download is explicitly enabled.
  - enabled fixture pipeline runs stages in order: download, checksum, install, verify.
  - domestic checksum failure falls back to global source.
- `scripts/verify-real-install-readiness.js`, `scripts/verify-sidecar.js`, and `scripts/verify-release-layout.js` now guard this contract.
- Rebuilt and synchronized `sidecars/env-sidecar.exe` and `build/bin/sidecars/env-sidecar.exe`.

Conclusion:
```text
The installer stage now has a safety contract and a complete fixture proof.

Real installation is still not enabled:
no WebView2/Git/Python/Node installer is run.
no npm install -g is run.
PATH repair is not executed.
Only fixture scripts inside a test fixture root can execute, and only when tests explicitly enable them.
```

Verification:
- `node scripts\verify-installer-execution-contract.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-download-only-install.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: Install capability contract and guarded stage selector

Goal:
- Make the one-click install pipeline stage-aware without silently enabling downloads or real installation.
- Give the desktop UI a single request builder for current dry-run, guarded download-only, and future real-install stages.
- Expose sidecar capabilities so future work does not guess which install stages are safe to call.

Completed:
- `sidecar-src/dev-sidecar.js` now exposes `buildInstallCapabilities`.
- `/health`, `/api/env/install/preflight`, and `/api/env/install/capabilities` now report:
  - `defaultMode: "dry-run"`.
  - dry-run is enabled and non-downloading.
  - download-only is implemented but disabled by default and requires explicit enablement.
  - external network is disabled for download-only by default.
  - real install remains disabled and blocked by `real-executor-not-implemented`.
- `src/app/app.js` now uses `installRequestPayload(ids)` for the one-click install request.
- The default UI request body remains `{ ids }`.
- The UI will only request `mode: "download-only"` if desktop bootstrap explicitly provides `installMode: "download-only"` and `downloadOnlyEnabled: true`.
- `scripts/verify-real-install-readiness.js`, `scripts/verify-sidecar.js`, `scripts/verify-ui.js`, and `scripts/verify-release-layout.js` now guard this staged contract.
- Rebuilt and synchronized `sidecars/env-sidecar.exe` and `build/bin/sidecars/env-sidecar.exe`.

Conclusion:
```text
One-click install now has a clear stage contract:
normal desktop UI -> dry-run
guarded future stage -> download-only
real install -> still blocked

This makes the next executor work safer because the UI and sidecar agree on what each stage is allowed to do.
```

Verification:
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-download-only-install.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: UI renders download-only cache progress safely

Goal:
- Make the environment page understand the new download-only cache stage before switching the main one-click button to it.
- Show beginner-readable progress for installer download, hash verification, and domestic-to-global fallback.
- Preserve the hard gate: a downloaded and verified installer package must not count as an installed environment.

Completed:
- `src/app/app.js` and `frontend/dist/src/app/app.js` now render download-only states:
  - `downloaded_verified`: installer package downloaded and hash-verified.
  - `download_skipped`: no standalone installer package for that item.
  - `download_failed`: download or hash verification failed.
- Install logs now translate download-only sidecar events into user-facing copy:
  - domestic source is tried first.
  - domestic failure triggers automatic fallback.
  - checksum success and failure are visible.
- The install result list shows fallback success clearly when global source takes over.
- `trackInstallJob` now keeps `downloaded_verified` out of the environment pass mapping. A cached installer package does not unlock login/API/launcher.
- `scripts/verify-ui.js` now asserts that both source and desktop dist UI:
  - render download-only cache states.
  - render download-only event copy.
  - do not use `downloaded_verified` to unlock the environment gate.

Conclusion:
```text
The UI can now explain the new download/cache/sha256 stage without confusing it with a completed installation.

Real installation is still not complete:
the visible one-click button still uses the existing dry-run install flow, and real installers/npm/PATH mutation remain blocked.
```

Verification:
- `node scripts\verify-ui.js`
- `node scripts\verify-download-only-install.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: Download-only cache stage added to one-click install

Goal:
- Move one-click install closer to the real P0 flow without mutating the user's computer.
- Prove the first executable part of the future installer runner: download installer bytes to cache, verify sha256, and stop before installer/npm/PATH stages.
- Keep the beginner flow intact: domestic source first, global fallback only after domestic failure, structured job progress, final environment recheck.

Completed:
- `sidecar-src/dev-sidecar.js` now accepts explicit `/api/env/install` payloads with `mode: "download-only"`.
- The new download-only job runner:
  - expands dependencies in manifest order.
  - skips items already detected as installed.
  - tries domestic download source first.
  - switches to global source after domestic download or checksum failure.
  - writes structured per-item source attempt results into the install job.
  - verifies sha256 after download.
  - records final completion check results.
  - never runs installers, never runs npm global installs, and never mutates PATH or system state.
- External network is still blocked by default. The verifier enables only local loopback fixture downloads.
- `scripts/verify-download-only-install.js` now proves:
  - default download-only requests fail closed when the download switch is not explicit.
  - external URLs are blocked by default even when download is enabled.
  - local loopback fixture download succeeds and verifies sha256.
  - domestic checksum mismatch falls back to global source.
  - installer/npm/PATH mutation flags remain false.
- `scripts/verify-release-layout.js` now statically requires the download-only runner and verifier.
- Rebuilt and synchronized `sidecars/env-sidecar.exe` and `build/bin/sidecars/env-sidecar.exe`.

Conclusion:
```text
One-click install is no longer only a dry-run shell: it now has a tested download-cache + sha256 stage.

Real installation is still not complete:
realInstallEnabled remains false.
real-executor-not-implemented still blocks real install execution.
The new stage does not run WebView2/Git/Python/Node installers, does not run npm install -g, and does not modify PATH.
```

Verification:
- `node scripts\verify-download-only-install.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-ui.js`

### 2026-06-08: Non-executing real-install transaction safety plan

Goal:
- Start the guarded real executor phase without mutating the user's computer.
- Define the transaction boundary a future real runner must obey before download/install/PATH mutation is allowed.
- Keep one-click install behavior unchanged for users: current flow remains dry-run and blocked for real execution.

Completed:
- `sidecar-src/dev-sidecar.js` now builds `transactionPlan` inside `/api/env/install/plan`.
- `transactionPlan` is non-executing and includes, for every item:
  - planned transaction directory
  - before/after snapshots
  - stdout/stderr/event logs
  - rollback/resume triggers
  - verify-before-next-item gate
  - checksum-before-install invariant
  - PATH repair as planned-only safeguard
- `scripts/verify-real-install-readiness.js` now asserts transaction plan coverage:
  - `mode === "real-install-transaction-plan"`
  - `willExecute === false`
  - snapshots/logs/rollback are required but non-writing/non-executing
  - each next item is gated on verification.
- `scripts/verify-sidecar.js` now validates the same plan through the live sidecar API and explicit real-install rejection path.
- `scripts/verify-release-layout.js` statically guards the transaction plan builder and tests.
- Rebuilt and synchronized `sidecars/env-sidecar.exe` and `build/bin/sidecars/env-sidecar.exe`.

Conclusion:
```text
The next real-executor stage now has a safety transaction contract.
It still does not download, install, run npm install, write logs, write snapshots, repair PATH, or mutate the system.

Real installation remains disabled:
realInstallEnabled is false and real-executor-not-implemented still blocks execution.
```

Verification:
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: Real-install gap report now points to guarded executor work

Goal:
- After closing all manifest-data gaps, stop telling future AI agents to keep filling URLs and hashes.
- Make the next phase explicit: real executor, user authorization, rollback/logging, and PATH safeguards.
- Keep real installation disabled while improving the development map.

Completed:
- `scripts/write-real-install-gap-report.js` now changes `nextRequiredWork` based on actual gap state:
  - when gaps exist, it still lists manifest metadata work.
  - when gaps are zero, it points to guarded real executor work.
- `scripts/verify-real-install-gap-report.js` now requires:
  - `blockingItems: 0`
  - `missingChecks: 0`
  - WebView2 shown as `ready`
  - next work mentions the guarded real executor
  - old URL/hash fill guidance is absent once gaps are closed.
- `scripts/verify-release-layout.js` now statically guards this new report behavior.

Conclusion:
```text
Manifest metadata is complete.
The project has moved from "fill install data" to "build the guarded real executor".

Real installation is still disabled:
realInstallEnabled remains false; real downloads, installers, npm install, and PATH mutation are still blocked.
```

Verification:
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: WebView2 Runtime metadata pinned and manifest gaps cleared

Goal:
- Remove the final manifest-data blocker without enabling real installation.
- Keep WebView2 as the first P0 environment item because the desktop shell depends on it.
- Use Microsoft-published metadata for the exact installer URL, sha256, and silent switches.

Completed:
- `env/manifest.json` and `build/bin/env/manifest.json` now pin WebView2 Runtime:
  - `targetVersion`: `149.0.4022.52`
  - fileName: `MicrosoftEdgeWebView2RuntimeInstallerX64.exe`
  - direct URL: `https://msedge.sf.dl.delivery.mp.microsoft.com/filestreamingservice/files/1fcec104-a146-420d-8694-62f5c50c4ebf/MicrosoftEdgeWebView2RuntimeInstallerX64.exe`
  - sha256: `c79735d360e591476e43c8f0603feec8abd21fad891486f856f0fe9620ad47f9`
  - silent args: `/silent /install`
- WebView2 provenance points to Microsoft WinGet manifest:
  - `https://raw.githubusercontent.com/microsoft/winget-pkgs/master/manifests/m/Microsoft/EdgeWebView2Runtime/149.0.4022.52/Microsoft.EdgeWebView2Runtime.installer.yaml`
- `scripts/verify-real-install-gap-report.js` baseline updated:
  - blocking items: `1 -> 0`
  - missing checks: `15 -> 0`
  - action items/workstreams are now empty because manifest-data gaps are closed.
- `scripts/verify-real-install-readiness.js` and `scripts/verify-sidecar.js` now distinguish two states:
  - manifest data is complete for all 7 P0 items.
  - real installation is still blocked by `realInstallEnabled: false`, missing user authorization, and the not-yet-implemented executor.
- `sidecar-src/dev-sidecar.js` runner audit now stops asking for manifest data once fields are complete and points the next work at the real executor, authorization, rollback, logs, and PATH safeguards.
- Rebuilt and synchronized `sidecars/env-sidecar.exe` and `build/bin/sidecars/env-sidecar.exe`.

Conclusion:
```text
All manifest-data gaps are now closed.
The next real work is not more URLs or hashes; it is the guarded real executor.

Real installation is still disabled:
realInstallEnabled remains false; the executor still blocks real downloads, installer execution, npm install, and PATH mutation.
```

Verification:
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: Python Windows installer metadata pinned

Goal:
- Remove Python from the manifest-data blocker list without downloading or running the installer.
- Keep Python as an automatic one-click install item with domestic source first and official python.org fallback.
- Preserve post-install verification through `python --version` and `pip --version`.

Completed:
- `env/manifest.json` and `build/bin/env/manifest.json` now pin Python:
  - `targetVersion`: `3.13.13`
  - fileName: `python-3.13.13-amd64.exe`
  - domestic source: `https://mirrors.aliyun.com/python-release/windows/python-3.13.13-amd64.exe`
  - global source: `https://www.python.org/ftp/python/3.13.13/python-3.13.13-amd64.exe`
  - sha256: `3c9c81d80f91c002ced86d645422d81432c68c7d9b6b0e974768ca2e449a4d00`
  - silent args remain `/quiet InstallAllUsers=0 PrependPath=1 Include_pip=1`
- Python provenance now points to the Aliyun mirror listing for domestic source and the official Python 3.13.13 release page for global source.
- `scripts/verify-real-install-gap-report.js` baseline updated:
  - blocking items: `2 -> 1`
  - missing checks: `28 -> 15`
  - `version-pinning`: `2 -> 1`
  - `source-provenance`: `12 -> 6`
  - `download-installer`: `14 -> 8`
  - Python manifest paths must no longer appear in action items.
- `scripts/verify-real-install-readiness.js` now asserts Python is ready in the readiness matrix while the global real-install gate remains closed.

Conclusion:
```text
Python is no longer a manifest-data blocker.
Only WebView2 remains as a manifest-data blocker.

Real installation is still disabled:
realInstallEnabled remains false; the executor still blocks real downloads, installer execution, npm install, and PATH mutation.
```

Verification:
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: Git for Windows installer metadata pinned

Goal:
- Remove Git from the real-install manifest blocker list without running an installer.
- Keep the beginner flow unchanged: Git is installed automatically by the one-click queue, domestic source first, global fallback second.
- Record enough evidence for a future real executor to download, hash-check, install silently, and verify `git --version`.

Completed:
- `env/manifest.json` and `build/bin/env/manifest.json` now pin Git:
  - `targetVersion`: `2.54.0`
  - fileName: `Git-2.54.0-64-bit.exe`
  - domestic source: `https://mirrors.huaweicloud.com/git-for-windows/v2.54.0.windows.1/Git-2.54.0-64-bit.exe`
  - global source: `https://github.com/git-for-windows/git/releases/download/v2.54.0.windows.1/Git-2.54.0-64-bit.exe`
  - sha256: `2b96e7854f0520f0f6b709c21041d9801b1be44d5e1a0d9fa621b2fbc40f1983`
  - silent args: `/VERYSILENT /NORESTART /NOCANCEL /SP- /CLOSEAPPLICATIONS /RESTARTAPPLICATIONS /COMPONENTS=icons,ext\reg\shellhere,assoc,assoc_sh`
- Git provenance now points to the Huawei Cloud mirror listing for domestic source and the official Git for Windows GitHub release for global source.
- `scripts/verify-real-install-gap-report.js` baseline updated:
  - blocking items: `3 -> 2`
  - missing checks: `43 -> 28`
  - `version-pinning`: `3 -> 2`
  - `source-provenance`: `18 -> 12`
  - `download-installer`: `22 -> 14`
  - Git manifest paths must no longer appear in action items.
- `scripts/verify-real-install-readiness.js` now asserts Git is ready in the readiness matrix while real install remains closed overall.

Conclusion:
```text
Git is no longer a manifest-data blocker.
Remaining manifest blockers are WebView2 and Python.

Real installation is still disabled:
realInstallEnabled remains false; the executor still blocks real downloads, installer execution, npm install, and PATH mutation.
```

Verification:
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08: npm bundled-with-node provenance cleared

Goal:
- Move one more real-install blocker out of the gap report without enabling real installation.
- Treat npm as a Node.js bundled capability, not a separate user-facing installer choice.
- Keep the beginner flow unchanged: user clicks one-click install, Node is installed first, npm is verified afterward.

Completed:
- `env/manifest.json` and `build/bin/env/manifest.json` now record npm source evidence for both sources:
  - domestic npm provenance inherits `https://npmmirror.com/mirrors/node/v24.16.0/SHASUMS256.txt`
  - global npm provenance inherits `https://nodejs.org/dist/v24.16.0/SHASUMS256.txt`
  - verification method states that npm inherits the pinned Node.js MSI source and is verified with `npm --version`.
- `scripts/verify-real-install-gap-report.js` baseline updated:
  - blocking items: `4 -> 3`
  - missing checks: `49 -> 43`
  - `source-provenance` workstream: `24 -> 18`
  - npm provenance paths must no longer appear in action items.
- `scripts/verify-real-install-readiness.js` now asserts npm is ready only because it is bundled with pinned Node.js metadata, while the overall real-install gate remains closed.

Conclusion:
```text
npm is no longer a separate real-install blocker.
It stays in the dependency chain as node -> npm -> claude/codex and must be verified after Node installation.

Real installation is still disabled:
realInstallEnabled remains false; the executor still blocks installer execution, npm install, and PATH mutation.
Remaining manifest blockers are WebView2, Git, and Python.
```

Verification:
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：补齐 Node.js LTS Windows MSI 真实安装元数据

本轮目标：
- 继续减少真实安装前 manifest 缺口，优先补 Codex/Claude 依赖链里的基础环境 Node.js。
- 选用稳定 LTS，而不是最新非 LTS。
- 只读取发布索引和 checksum，不下载 MSI、不运行安装器、不修改 PATH。

完成内容：
- 选择 Node.js LTS `24.16.0`。
- `env/manifest.json` 和 `build/bin/env/manifest.json` 同步补齐 Node.js：
  - `targetVersion`: `24.16.0`
  - fileName: `node-v24.16.0-x64.msi`
  - 国内源直链: `https://npmmirror.com/mirrors/node/v24.16.0/node-v24.16.0-x64.msi`
  - 国外源直链: `https://nodejs.org/dist/v24.16.0/node-v24.16.0-x64.msi`
  - sha256: `43749d78a28ff11a36cb279407bc13e79bcfb8670e7926e469018d31c2ec6453`
  - MSI 静默参数: `/qn /norestart`
  - 国内/国外 provenance 均指向对应 `SHASUMS256.txt`。
- `scripts/verify-real-install-gap-report.js` 更新为新的缺口基线：
  - blocking items 从 5 降为 4。
  - missing checks 从 64 降为 49。
  - Node.js 的 targetVersion / directUrl / checksum / installer args 不再允许出现在 gap actionItems。
- `scripts/verify-real-install-readiness.js` 和 `scripts/verify-sidecar.js` 更新断言：
  - Node.js 在 readiness matrix 中已 ready。
  - Codex preflight 中 `node -> npm -> codex` 依赖链仍展开，但 Node/Codex 不再缺真实安装字段，剩余缺口在 npm provenance。

本轮结论：
```text
Node.js 真实安装资料已补齐，Codex/Claude 的基础依赖链更接近真实可执行。

但真实安装仍未开启：
realInstallEnabled 继续保持 false；当前不会下载 Node MSI，不会运行 msiexec，也不会修改 PATH。
```

验证：
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：补齐 Claude/Codex npm 真实安装元数据

本轮目标：
- 开始减少真实安装前 manifest 缺口，而不是只增加 dry-run 验证。
- 先补风险较低的 npm 包元数据：固定版本、npm integrity、来源证明。
- 仍不执行 `npm install`，不下载 tarball，不修改系统环境。

完成内容：
- `env/manifest.json` 和 `build/bin/env/manifest.json` 同步补齐：
  - Claude Code `targetVersion/packageVersion`: `2.1.168`
  - Claude Code npm integrity: `sha512-4NRDjZZJa8VbHm4emoZ87G3EEz2itIyKAmQgimWMmg9eaQwIewYA7lcgPEGfCfPd17bkzRrKOMA9puP3EFNMcA==`
  - Codex `targetVersion/packageVersion`: `0.137.0`
  - Codex npm integrity: `sha512-1jUsCnzDBwv7Z4VFZajIlsz41fC18qg6d5qK4PEZhiUk0zJHS90/uGBA70aQPUJLTUZShvyKVAANjw6J/D9eYQ==`
  - 国内源 provenance 指向 `registry.npmmirror.com` packument。
  - 国外源 provenance 指向 `registry.npmjs.org` packument。
- `scripts/verify-real-install-gap-report.js` 更新为新的缺口基线：
  - blocking items 从 7 降为 5。
  - missing checks 从 86 降为 64。
  - `npm-package` workstream 清零。
  - Claude/Codex 的 packageVersion / integrity / targetVersion 不能再出现在 gap actionItems 里。

本轮结论：
```text
真实安装资料开始减少了：
Claude Code 和 Codex 的 npm 安装元数据已补齐，后续真实执行器可以用固定版本和 integrity 做审计。

但真实安装仍未开启：
realInstallEnabled 继续保持 false；当前不会执行 npm install，也不会下载 npm tarball 或修改 PATH。
```

验证：
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：fixture 级安装后命令校验骨架

本轮目标：
- 继续推进“一键安装后必须校验是否成功”的真实执行器基础能力。
- 先用本地 fixture 验证命令校验流程，不运行用户电脑上的真实 `git/node/python/codex` 命令。
- 保持真实安装关闭，不下载外网文件、不运行真实安装器、不修改 PATH。

完成内容：
- `sidecar-src/dev-sidecar.js` 新增 fixture-only 命令校验能力：
  - `buildFixtureCommandVerifyPlan()` 生成安装后命令校验计划。
  - `runFixtureCommandVerify()` 只在显式打开 fixture 开关时执行测试目录里的命令。
  - 默认状态必须阻断，并返回 `verify-command: fixture verification disabled`。
  - 命令必须位于 fixture root 内；如果使用 Node runtime host，脚本也必须位于 fixture root 内。
  - 支持 `expectedOutputIncludes` / `expectedOutputPattern`，输出不匹配会失败。
- `scripts/verify-real-install-readiness.js` 新增验证：
  - 默认不开关时，fixture 命令校验不会执行。
  - 显式开启 fixture 开关后，只运行测试目录里的 `fake-tool.js`。
  - 成功时捕获 `fake-tool version 1.2.3` 输出。
  - 输出不匹配时返回 `verify-command-output-mismatch`。
  - 试图用 runtime host 执行 root 外脚本时会被拒绝。
- `scripts/verify-release-layout.js` 新增静态守护：
  - 如果后续删除安装后命令校验计划/执行函数或 readiness 覆盖，发布布局验证会失败。

本轮结论：
```text
“每项安装后必须校验是否成功”又往真实执行器靠近了一步：
现在除了 marker verify，还能用 fixture 命令模拟真实的 version/check 命令校验。

但真实安装仍未开启：
realInstallEnabled 继续保持 false；真实系统命令、真实安装器、npm install 和 PATH 修改仍被阻断。
```

验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：fixture 级国内源失败自动国外兜底验证

本轮目标：
- 继续推进真实一键安装执行器，但不真实下载外网文件、不运行真实安装器、不改 PATH。
- 把“国内源失败后自动切国外源”从计划描述推进到本地 fixture 执行顺序验证。
- 保持用户无选择：源顺序仍由 manifest 和 sidecar 决定，用户只点“一键安装”。

完成内容：
- `sidecar-src/dev-sidecar.js` 新增 `runFixtureSourceAttemptSequence()`：
  - 按 `sourceOrder` 顺序执行本地 fixture 安装流水线。
  - 默认顺序仍是 `domestic -> global`。
  - 只有前一个 source attempt 失败后才继续后一个 source attempt。
  - 返回 `selectedSource`、`fallbackUsed`、每个 attempt 的结果和执行过的 stage。
  - 只允许 fixture-only 流程，不会执行真实安装器。
- `scripts/verify-real-install-readiness.js` 新增验证：
  - 国内源使用本地 loopback 下载，但故意给错 sha256，触发 checksum 失败。
  - 国外源使用同一个本地 loopback 文件和正确 sha256，完成 download -> checksum -> fixture spawn -> marker verify。
  - 断言尝试顺序必须是 `domestic` 再 `global`。
  - 断言最终 `selectedSource === "global"` 且 `fallbackUsed === true`。
- `scripts/verify-release-layout.js` 新增静态守护：
  - 如果后续删除 fixture source fallback sequencing 或对应验证，发布布局检查会失败。

本轮结论：
```text
一键安装底层执行顺序又往真实执行器靠近了一步：
已经能用本地 fixture 证明“国内源失败 -> 自动切国外源 -> 校验成功”。

但真实安装仍未开启：
realInstallEnabled 继续保持 false，真实安装器、npm install、PATH 修改仍被 real-executor-not-implemented 阻断。
```

验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：发布版一键安装复检 smoke 补强

本轮目标：
- 不改变真实安装关闭状态，只加强发布版一键安装 dry-run 的验收力度。
- 确认发布目录里的 `AI-Toolbox.exe` + 发布版 sidecar 完成安装任务后，不只是写日志，而是真的返回结构化 completion recheck。
- 确认失败恢复完成后，同样有结构化复检和每项校验结果。

完成内容：
- `scripts/verify-desktop-install-dry-run.js` 新增结构化断言：
  - completion recheck 必须保留发布版 manifest version。
  - completion recheck 必须返回 7 个 P0 环境项结果。
  - completion recheck summary 必须包含 `blockingIds`。
  - job events 必须包含 `state === "completion-check"`。
  - 每个 job item 必须有 `verifyResult.checkedAt`。
  - 安装项必须是 `mode === "dry-run"` 的成功校验结果；跳过项必须是 `mode === "precheck-skip"`。
- `scripts/verify-desktop-install-recovery.js` 新增结构化断言：
  - repair run 完成后必须有 7 个 P0 复检结果。
  - repair run 必须记录结构化 completion-check 事件。
  - `node`、`npm`、`codex` 依赖链必须都有成功 `verifyResult`。
  - `codex` 修复项必须以 dry-run 校验通过结束。
- `scripts/verify-release-layout.js` 新增静态守护：
  - 如果后续有人删掉 completion recheck、7 项结果、结构化事件或 verifyResult 断言，发布布局验证会失败。

本轮结论：
```text
发布版“一键安装”流程验证更扎实了：
preflight -> dry-run job -> 逐项校验 -> completion recheck -> 失败恢复 -> 修复后复检，都有发布版 smoke 覆盖。

但真实安装仍未开启：
realInstallEnabled 继续保持 false，当前不会真实下载 Git/Node/Python/Claude/Codex，不会执行安装器、npm install 或修改 PATH。
```

验证：
- `node --check scripts\verify-desktop-install-dry-run.js`
- `node --check scripts\verify-desktop-install-recovery.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

### 2026-06-08：发布目录与源码同步硬验收

本轮目标：
- 防止桌面端实际运行的发布目录读取旧 UI、旧 manifest 或旧 sidecar。
- 继续保持真实安装关闭，只加强验收契约。

完成内容：
- `scripts/verify-ui.js` 新增字节级同步检查：
  - `index.html` 必须和 `frontend/dist/index.html` 完全一致。
  - `src/app/app.js` 必须和 `frontend/dist/src/app/app.js` 完全一致。
  - `src/styles/app.css` 必须和 `frontend/dist/src/styles/app.css` 完全一致。
- `scripts/verify-release-layout.js` 新增发布版同步检查：
  - `build/bin/env/manifest.json` 必须和 `env/manifest.json` 完全一致。
  - `build/bin/sidecars/env-sidecar.exe` 必须和 `sidecars/env-sidecar.exe` 完全一致。
  - 发布版 manifest 的每个安装源都必须保留 `provenance.referenceUrl`、`provenance.verifiedAt`、`provenance.verificationMethod` 占位。

本轮结论：
```text
以后改 UI、manifest 或 sidecar，如果忘记同步到桌面发布目录，验证脚本会直接失败。
这保护的是“用户双击桌面 exe 看到和使用的东西”，不是只保护开发预览。
```

验证：
- `node --check scripts\verify-ui.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：真实安装缺口报告 actionItems

本轮目标：
- 把真实安装缺口报告从“缺什么”升级为“应该填到 manifest 的哪个路径”。
- 继续不执行真实下载、不运行安装器、不修改系统环境。

完成内容：
- `scripts/write-real-install-gap-report.js` 现在为每个缺口生成：
  - `manifestPath`
  - `expected`
  - `detail`
- JSON 报告新增扁平 `actionItems`，和缺口一一对应。
- Markdown 报告新增 `Action Items` 表，直接列出 `Item / Source / Manifest path / Expected`。
- 新增 `scripts/verify-real-install-gap-report.js`，验证 actionItems 数量、关键 manifest 路径和 Markdown 表都存在。
- `scripts/verify-release-layout.js` 已把该验证脚本列为发布路线输入。

本轮结论：
```text
后续补真实安装资料时，先跑 verify-real-install-gap-report；
然后按 Action Items 的 manifestPath 逐项填 env/manifest.json；
填完仍必须保持 realInstallEnabled false，直到用户授权和真实执行器完成。
```

验证：
- `node --check scripts\write-real-install-gap-report.js`
- `node --check scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：真实安装授权预览契约

本轮目标：
- 让后续真实执行器阶段可以审计授权状态，但不能靠请求参数绕过安全闸门。
- 继续保证没有真实下载、安装器执行、npm install 或 PATH 修改。

完成内容：
- `sidecar-src/dev-sidecar.js` 新增 `realInstallExecutionOptionsFromPayload()`。
- `/api/env/install/plan` 支持 `authorizationPreview: true`：
  - 只在返回的 `executor` 状态里显示 `authorizationMode: "preview-only"`。
  - 可显示 `userAuthorized` / `executorEnabled` 的预览状态。
  - 仍保持 `allowed: false` 和 `willExecute: false`。
- `/api/env/install` 即使收到 `realInstall: true`、`authorizationPreview: true`、`userAuthorized: true`、`executorEnabled: true`，仍返回 403。
- `scripts/verify-real-install-readiness.js` 和 `scripts/verify-sidecar.js` 已覆盖该行为。

本轮结论：
```text
authorizationPreview 只是计划预览，不是执行授权。
真实安装仍必须等待 manifest 完整、用户真实授权、执行器实现、执行器开关全部满足。
```

验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`

### 2026-06-08：真实安装缺口 workstreams 分工

本轮目标：
- 把 86 个真实安装资料缺口按可并行分工整理。
- 继续只生成报告和验证，不执行真实下载或安装。

完成内容：
- `scripts/write-real-install-gap-report.js` 为每个 action item 增加 `category`。
- JSON 报告新增 `workstreams`。
- Markdown 报告新增 `Workstreams` 表。
- 当前分工结果：
  - `version-pinning`：6 项
  - `source-provenance`：42 项
  - `download-installer`：30 项
  - `npm-package`：8 项
- `scripts/verify-real-install-gap-report.js` 已验证这些分工和数量。

本轮结论：
```text
后续可以按四条线并行补 manifest：
先冻结版本，再补来源证明和下载包字段，最后补 npm 包版本与 integrity。
真实安装仍保持关闭。
```

验证：
- `node --check scripts\write-real-install-gap-report.js`
- `node --check scripts\verify-real-install-gap-report.js`
- `node scripts\verify-real-install-gap-report.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：真实安装安全字段格式硬校验

本轮目标：
- 让 `readinessMatrix` 和真实安装 gate 保持一致。
- 防止后续只填任意字符串就绕过真实安装前置检查。

完成内容：
- `sourceReadinessIssues()` 改为复用 `sourceReadinessChecks()`，真实安装 gate 现在会阻断矩阵中缺失或格式错误的字段。
- 下载类安装源新增硬校验：
  - `directUrl` 必须是 http/https。
  - `fileName` 必须是安全文件名，不能带路径穿越。
  - `checksum` 必须是 64 位 sha256 十六进制。
  - 需要静默参数的安装器必须有 args。
- npm 类安装源新增硬校验：
  - `packageVersion` 必须固定。
  - `integrity` 必须是 sha256/sha384/sha512 格式。
- `scripts/verify-real-install-readiness.js` 新增坏 URL、坏文件名、坏 checksum、坏 npm integrity 的失败关闭验证。

本轮结论：
```text
真实安装前置检查更严格了；
gap report 里显示的缺口现在也是 gate 的硬阻断；
仍不会真实下载、安装或修改系统。
```

验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-install-readiness.js`

### 2026-06-08：真实安装资料缺口报告

本轮目标：
- 让后续开发者不用阅读原始 JSON，也能一眼看到真实安装还缺哪些硬资料。
- 继续保持不联网、不下载安装、不修改系统环境。

完成内容：
- 新增 `scripts/write-real-install-gap-report.js`。
- 脚本读取同源 `env/manifest.json`，调用 canonical `validateManifestForRealInstall()`。
- 输出：
  - `runtime/real-install-gap/real-install-gap.json`
  - `runtime/real-install-gap/real-install-gap.md`
- Markdown 表格按环境项列出当前状态和缺失字段，例如 `targetVersion`、`domestic:directUrl`、`domestic:checksum`、`global:packageIntegrity`。
- `scripts/verify-release-layout.js` 已把该脚本列为发布路线输入，防止后续删除。
- README 和桌面开发计划已加入该脚本。

本轮结论：
```text
后续补真实安装资料时，先跑 write-real-install-gap-report；
按报告逐项补 manifest；
补完后再跑 readiness 和发布版 smoke，仍不能绕过用户授权直接真实安装。
```

验证：
- `node --check scripts\write-real-install-gap-report.js`
- `node scripts\write-real-install-gap-report.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：真实安装 readinessMatrix 缺口矩阵

本轮目标：
- 继续推进真实一键安装前的安全准备，但不执行真实下载、不运行安装器、不修改系统环境。
- 把“真实安装还差什么”从散落字段整理成可审计的矩阵，方便后续逐项补齐 manifest。

完成内容：
- `sidecar-src/dev-sidecar.js` 新增 `buildManifestReadinessMatrix()`。
- `validateManifestForRealInstall()` 现在返回 `readinessMatrix`。
- 矩阵按 7 个 P0 环境项输出：
  - `targetVersion`
  - 国内/国外源 `directUrl`
  - `fileName`
  - `checksum`
  - 静默安装参数
  - npm `packageVersion`
  - npm integrity
  - `postInstallVerify`
- `scripts/write-desktop-readiness-report.js` 会把矩阵摘要写入 `runtime/desktop-readiness/desktop-readiness.json`。
- `scripts/verify-real-install-readiness.js`、`scripts/verify-sidecar.js` 和 `scripts/verify-release-layout.js` 已验证矩阵存在、覆盖 7 项、国内源优先、国外源兜底，并能明确列出缺失字段。

本轮结论：
```text
真实安装仍然关闭；
但下一步要补哪些真实安装资料已经变成机器可读矩阵；
后续补 manifest 时应按 readinessMatrix 逐项填，不要凭感觉开启真实安装。
```

验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\write-desktop-readiness-report.js`

### 2026-06-08：发布目录失败恢复 dry-run 验证

本轮目标：
- 在不执行真实下载安装的前提下，验证发布目录里的失败恢复链路可用。
- 证明 `build/bin/AI-Toolbox.exe` 启动发布版 sidecar 后，可以模拟安装失败、持久化失败快照，并通过 resume API 继续修复。

完成内容：
- 新增 `scripts/verify-desktop-install-recovery.js`。
- 验证脚本从 `build/bin` 启动 `AI-Toolbox.exe --smoke-bootstrap --smoke-keepalive-ms=30000`。
- 验证脚本调用 `/api/env/install`，目标为 `codex`，并传入 `simulateFailureIds: ["codex"]`。
- 验证失败任务会保留 `runId`、`requestedTargetIds`、`expandedTargetIds`、`dependencyTargetIds`、国内源优先、国外源兜底和失败校验结果。
- 验证脚本调用 `/api/env/jobs/:runId/resume`，只继续修复失败的 `codex` 项。
- 验证继续修复任务完成后仍保持 `realInstallEnabled === false`，并执行 completion recheck。
- `scripts/verify-release-layout.js` 和 `scripts/verify-desktop-shell.js` 已把该脚本列为发布版 P0 验收输入。

本轮结论：
```text
发布目录里的 dry-run 失败恢复链路已经有 smoke 验证；
用户失败后“继续修复”的后台 API 路径在发布版桌面程序里可用；
真实安装失败恢复仍要等真实执行器接入后再验收。
```

验证：
- `node --check scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-desktop-shell.js`

### 2026-06-08：发布目录一键安装 dry-run 验证

本轮目标：
- 在不打开 GUI、不执行真实安装的前提下，验证发布目录里的一键安装 dry-run 队列可用。
- 证明 `build/bin/AI-Toolbox.exe` 启动发布版 sidecar 后，可以跑完整的 preflight → install job → job polling → completion recheck。

完成内容：
- 新增 `scripts/verify-desktop-install-dry-run.js`。
- 验证脚本从 `build/bin` 启动 `AI-Toolbox.exe --smoke-bootstrap --smoke-keepalive-ms=20000`。
- 验证脚本调用 `/api/env/install/preflight`，目标为 `codex`。
- 验证 `codex` 会按 manifest 依赖展开为 `node → npm → codex`。
- 验证每个安装项的第一个 source attempt 是 `domestic`，并存在 `global` fallback。
- 验证脚本调用 `/api/env/install` 创建 dry-run job，并轮询 `/api/env/jobs/:id` 直到完成。
- 验证 job 完成后保留 `realInstallEnabled === false`，并执行 completion recheck。

本轮结论：
```text
发布目录里的一键安装 dry-run 队列已经跑通；
用户点击“一键安装”背后的顺序、源策略、job 轮询和复检链路已有发布版验证；
真实安装器、npm install、PATH 修改仍未开启。
```

验证：
- `node scripts\build-desktop.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`

### 2026-06-08：发布目录环境检测 smoke 验证

本轮目标：
- 在不打开 GUI、不执行真实安装的前提下，验证发布目录里的桌面 exe 能完成环境检测 API 调用。
- 证明 `build/bin/AI-Toolbox.exe` 不只会启动 sidecar，还能通过发布版 sidecar 读取 manifest 并扫描环境项。

完成内容：
- `main.go` 的 smoke 模式新增 `--smoke-keepalive-ms=<毫秒>`，只用于验证脚本让 sidecar 短暂保活。
- 新增 `scripts/verify-desktop-env-check.js`。
- 验证脚本从 `build/bin` 启动 `AI-Toolbox.exe --smoke-bootstrap --smoke-keepalive-ms=12000`。
- 验证脚本随后调用：
  - `/health`；
  - `/api/env/manifest`；
  - `/api/env/check`。
- 验证发布版 sidecar 使用 `build/bin/env/manifest.json`，返回 7 个 P0 环境项，仍保持国内源优先、国外源兜底。
- 验证真实安装仍关闭：`realInstallEnabled === false`。

本轮结论：
```text
发布目录里的桌面 exe + 发布版 sidecar 已能完成真实环境检测 API 链路；
这仍不是真实安装，只是检测、manifest 和 dry-run 边界验证；
真实一键安装仍需补齐固定版本、直链、sha256、静默参数和真实执行器。
```

验证：
- `node scripts\build-desktop.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：桌面 bootstrap smoke 验证

本轮目标：
- 不打开 GUI 的情况下，验证编译后的桌面 exe 能启动发布版 sidecar。
- 验证桌面 bootstrap 仍默认进入环境检测页，而不是登录页。

完成内容：
- `main.go` 新增测试专用参数 `--smoke-bootstrap`。
- 正常双击不会触发 smoke；只有验证脚本传入该参数时，桌面程序会启动 sidecar、输出 bootstrap JSON、关闭 sidecar 并退出。
- 新增 `scripts/verify-desktop-bootstrap.js`。
- 验证脚本会检查：
  - `defaultView === "env"`；
  - `environmentFirst === true`；
  - `realInstallEnabled === false`；
  - `sidecar.mode === "managed-env-sidecar"`；
  - `sidecar.baseUrl` 来自本机 `127.0.0.1`；
  - `sidecar.appRoot` 指向 `build/bin`；
  - `sidecar.manifestPath` 指向 `build/bin/env/manifest.json`；
  - 桌面端不允许 fallback 模拟通过。
- `scripts/verify-desktop-shell.js` 和 `scripts/verify-release-layout.js` 已加入 smoke 契约检查。

本轮结论：
```text
编译后的桌面 exe 已经能从 build/bin 发布目录启动发布版 sidecar；
桌面 bootstrap 已证明第一屏配置是环境检测页，且 manifest 来自发布目录；
真实窗口视觉验收仍需打开 GUI 看一眼；
真实一键安装仍未完成，realInstallEnabled 继续保持 false。
```

验证：
- `node scripts\build-desktop.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：Wails 桌面 exe 构建

本轮目标：
- 从桌面壳骨架推进到可编译的 Windows 桌面程序。
- 解决 Wails 构建时 Go 扫描 `runtime/` 缓存目录的问题。

完成内容：
- 新增 `scripts/build-desktop.js`。
- 构建脚本隔离 `GOCACHE` / `GOMODCACHE`，并给 `runtime/` 写入独立 `go.mod` 作为模块边界，避免 `go list ./...` 扫描缓存目录。
- 构建脚本优先复用已有 `runtime/go-mod-cache`，避免重新联网下载 Go 模块。
- 已成功运行 Wails build，生成 `build/bin/AI-Toolbox.exe`。
- 构建后会同步 `env/manifest.json` 到 `build/bin/env/manifest.json`，并同步 `sidecars/env-sidecar.exe` 到 `build/bin/sidecars/env-sidecar.exe`。
- `scripts/verify-release-layout.js` 已加入桌面构建脚本和 `build/bin/AI-Toolbox.exe` 静态检查。

本轮结论：
```text
Windows 桌面 exe 已经能编译出来；
发布版 sidecar 也已存在；
下一步要运行桌面窗口，真实验证第一屏环境检测和 sidecar 注入；
真实一键安装仍未完成，realInstallEnabled 继续保持 false。
```

验证：
- `node scripts\build-desktop.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：发布版 env-sidecar.exe 生成与健康检查

本轮目标：
- 补齐桌面端双击链路里的发布版本地能力服务。
- 在不下载依赖、不安装软件、不修改系统环境的前提下生成 `sidecars/env-sidecar.exe`。

完成内容：
- 新增 `scripts/build-sidecar-sea.js`，使用本机 Node SEA 生成 `sidecars/env-sidecar.exe`。
- 新增 `scripts/verify-release-sidecar.js`，启动发布版 sidecar 并验证 `/health`。
- `verify-release-sidecar.js` 会确认 `ok: true`、`manifestReady: true`、同源 `env/manifest.json`、国内源优先、国外源兜底。
- `verify-release-sidecar.js` 同时确认 `realInstallEnabled === false`，发布版 sidecar 仍不能真实安装。
- `scripts/verify-release-layout.js` 已加入构建脚本、验证脚本和发布版 sidecar 静态检查。
- `sidecars/README.md` 已记录构建和验证命令。

本轮结论：
```text
发布版 env-sidecar.exe 已生成并可启动；
桌面壳下一步可以优先启动发布版 sidecar；
真实一键安装仍未完成，真实下载/安装器/npm/PATH 修改仍被阻止。
```

验证：
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：fixture-only 一键安装流水线

本轮目标：
- 把一键安装底层链路从分散原语推进成可验证流水线。
- 只用本地 fixture 验证 `download → checksum → fixture spawn → marker verify` 顺序，不触碰真实用户环境。

完成内容：
- `sidecar-src/dev-sidecar.js` 新增 `runFixtureInstallPipeline()`。
- 流水线先调用受控下载缓存，再做 sha256 校验，然后只运行 fixture 目录内的假安装脚本，最后检查 marker 文件。
- 默认仍会因为 `download: disabled` 被阻止，必须显式传入 `downloadEnabled: true`。
- fixture 执行仍必须显式启用 `fixtureExecutionEnabled: true`，Node fixture host 还必须传入 `allowFixtureRuntimeHost: true`。
- `scripts/verify-real-install-readiness.js` 和 `scripts/verify-sidecar.js` 已验证这条流水线只能跑本地 fixture。
- `scripts/verify-release-layout.js` 已加入 `runFixtureInstallPipeline` 静态检查。

本轮结论：
```text
一键安装的安全流水线已经能完整演练；
真实安装器、npm install、PATH 修改仍未开启；
用户电脑上的真实一键安装还没完成，下一步要补 manifest 真实安装数据和真实执行器。
```

验证：
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：fixture-only 安装器 spawn 执行壳

本轮目标：
- 继续推进真实 runner 的执行原语。
- 只允许本地 fixture 假安装脚本运行，验证 spawn、退出码、输出和边界检查，不运行真实安装器。

完成内容：
- `sidecar-src/dev-sidecar.js` 新增 `buildInstallerSpawnExecutionPlan()`。
- `sidecar-src/dev-sidecar.js` 新增 `runInstallerSpawnFixture()`。
- 默认不允许 spawn；必须显式传入 `fixtureExecutionEnabled: true`。
- 普通 fixture 命令必须位于 fixture root 内。
- 允许一个受控的 Node fixture host：命令可以是当前 Node，但脚本必须在 fixture root 内，且需要 `allowFixtureRuntimeHost: true`。
- Windows `.cmd/.bat` shim 调用改为 `cmd.exe /d /c call ...`，避免引号路径执行失败。
- 验证脚本创建 runtime 内假安装脚本，只写 marker 文件，不修改系统环境。

本轮结论：
```text
spawn / 等待退出码 / 输出收集 / fixture 边界检查的安全壳已经有了；
真实安装器、npm install、PATH 修改仍未开启；
真实安装请求仍被 403 和 real-executor-not-implemented 阻止。
```

验证：
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：真实 runner 非执行审计层

本轮目标：
- 继续推进真实一键安装 runner 的可审计结构。
- 让后续开发者能清楚看到每个阶段为什么仍被阻止，以及真实执行前还缺什么。

完成内容：
- `sidecar-src/dev-sidecar.js` 新增 `buildRealInstallRunnerAudit()`。
- `/api/env/install/plan` 现在返回 `runnerAudit`。
- `runnerAudit` 会统计 item、attempt、stage、blocked stage、缺失字段、gate blocker、fallback item。
- `runnerAudit.sourcePolicy` 明确国内源优先、国外源只在失败后兜底。
- `runnerAudit.gates` 明确 `realInstallEnabled`、executor、用户授权和阻塞原因。
- 显式真实安装请求仍返回 403，并带回非执行 `runnerAudit`。

本轮结论：
```text
真实 runner 的审计层已经有了；
现在能解释“为什么还不能真实安装”和“下一步缺什么”；
当前仍不会运行安装器、npm install 或修改 PATH。
```

验证：
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`

### 2026-06-08：真实 runner 非执行状态机计划

本轮目标：
- 继续推进 P0 一键安装真实 runner 的执行结构。
- 先把未来真实执行顺序固化为可验证状态机，不执行安装器、不执行 npm install、不修改 PATH。

完成内容：
- `sidecar-src/dev-sidecar.js` 新增 `buildRealInstallRunnerPlan()`。
- `/api/env/install/plan` 现在返回 `runnerPlan`。
- `runnerPlan` 按环境项分组，保持每项国内源优先，国外源只在 `previous-source-attempt-failed` 后进入。
- 每个源尝试内部按 `download / checksum / install / verify` 或 `npm-install / verify` 展开阶段。
- 所有 runner item、attempt、stage 仍明确 `canExecute: false` / `willExecute: false`。
- 显式真实安装请求仍返回 403，并带回非执行 `runnerPlan`，不会创建真实安装任务。

本轮结论：
```text
真实 runner 的状态机骨架已经有了；
后续真实执行器可以消费 runnerPlan / workOrder；
当前仍不会运行安装器、npm install 或修改 PATH。
```

验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`

### 2026-06-07：受控 HTTP 下载底座接入

本轮目标：
- 继续推进 P0 一键安装的真实 runner 底层能力。
- 只实现“下载安装包到缓存并校验 sha256”这条子链路，不执行安装器、不执行 npm install、不修改系统环境。

完成内容：
- `sidecar-src/dev-sidecar.js` 将 HTTP 下载从纯计划壳推进为受控下载底座。
- `downloadInstallerToCache()` 现在支持显式启用后的 HTTP/HTTPS 下载、临时文件写入、rename 入缓存、重定向记录和 sha256 校验。
- 默认仍不下载：未传 `downloadEnabled: true` 时返回 `download: disabled`。
- 默认不访问外网：未传 `allowExternalNetwork: true` 时只允许 loopback 下载；本地 URL 如果重定向到外网也会被阻止。
- 下载成功后仍明确 `willExecute: false`，不会执行安装器。
- `scripts/verify-real-install-readiness.js` 和 `scripts/verify-sidecar.js` 新增本地 HTTP fixture 服务，验证本机下载、重定向、sha256 成功、sha256 mismatch 失败、外网默认阻断。

本轮结论：
```text
一键安装的下载缓存底座已经前进一步；
真实安装执行器仍被 real-executor-not-implemented 闸门阻止；
当前仍不会运行安装器、npm install 或修改 PATH。
```

验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`

### 2026-06-07：真实 runner 源兜底决策计划

本轮目标：

- 把“国内源优先，失败自动切国外源”从 UI/dry-run 表述推进到真实 runner 计划层。
- 保持用户无选择、后台自动决策的产品原则。

完成内容：

- `sidecar-src/dev-sidecar.js` 新增 `buildRealInstallFallbackPlan()`。
- `/api/env/install/plan` 现在返回 `fallbackPlan`。
- `fallbackPlan` 按环境项分组，明确国内源是 primary，国外源是 fallback。
- fallback 触发条件已结构化：primary 未就绪、下载失败、checksum 失败、安装失败、安装后验证失败。
- `fallbackPlan` 仍全部 `canExecute: false` / `willExecute: false`。
- `scripts/verify-real-install-readiness.js` 和 `scripts/verify-sidecar.js` 已验证国内源 primary、国外源 fallback、global 只在 previous-attempt-failed 后进入。

本轮结论：

```text
真实 runner 的源兜底决策层已经有了；
后续真实执行时不需要用户选择国内/国外源；
当前仍不会真实下载或安装。
```

### 2026-06-07：HTTP 下载请求计划和 fail-closed 下载器壳

本轮目标：

- 继续推进真实下载器基础，但不发起任何网络请求。
- 先把真实下载前需要的 URL、缓存路径、临时文件、超时、重定向、重试和 checksum 计划整理出来。

完成内容：

- `sidecar-src/dev-sidecar.js` 新增 `REAL_HTTP_DOWNLOAD_IMPLEMENTED = false`。
- `sidecar-src/dev-sidecar.js` 新增 `buildHttpDownloadRequestPlan()`。
- `sidecar-src/dev-sidecar.js` 新增 `downloadInstallerToCache()` fail-closed 壳。
- `workOrder.items[].cache.downloadRequest` 现在会携带下载请求计划。
- 当前 HTTP 下载底座已经实现，但默认仍由 `download: disabled` / `external network disabled` 安全闸门阻止；只有显式启用并通过安全检查的下载请求才会落到缓存并校验 sha256。
- `scripts/verify-real-install-readiness.js` 和 `scripts/verify-sidecar.js` 已验证下载计划存在、不会下载、阻断原因正确。

本轮结论：

```text
真实 HTTP 下载底座已经有了；
默认不会访问外网；
本地测试服务可验证下载、重定向和 checksum；
失败重试、断点续传和代理处理仍未实现。
```

### 2026-06-07：离线缓存准备与 hash 校验原语

本轮目标：

- 继续推进真实安装 runner 的基础能力，但不联网、不安装、不改系统。
- 先把“安装包落到缓存路径并校验 sha256”这条链路用本地 fixture 跑通。

完成内容：

- `sidecar-src/dev-sidecar.js` 新增 `prepareCachedInstallerFromFixture()`。
- `sidecar-src/dev-sidecar.js` 新增 `prepareAndVerifyCachedInstaller()`。
- 缓存写入使用临时文件 + rename，避免半成品文件被当作安装包。
- 缓存路径继续使用 `isPathInside()` 做边界检查，防止写出缓存目录。
- `scripts/verify-real-install-readiness.js` 已用本地 fixture 验证缓存写入、sha256 成功、sha256 mismatch 失败。
- `scripts/verify-sidecar.js` 已验证 sidecar 导出的离线缓存+校验原语可用。

本轮结论：

```text
离线缓存落盘和 hash 校验原语已经有了；
受控 HTTP 下载、重定向和 sha256 校验已可用；失败重试、断点续传、代理处理仍未实现；
真实安装器执行、npm install、PATH 修复仍未实现。
```

### 2026-06-07：真实安装 workOrder 工作单层

本轮目标：

- 继续把真实一键安装的执行前结构补齐，但仍保持真实执行关闭。
- 让后续真实 runner 可以直接消费统一工作单，而不是重新拼下载、命令、校验信息。

完成内容：

- `sidecar-src/dev-sidecar.js` 新增 `buildRealInstallWorkOrder()`，把真实安装树形计划压平成 `workOrder.items`。
- 每个 work item 都包含环境项、源优先级、缓存路径、下载 URL、checksum、安装命令计划、安装后验证计划、阶段列表和阻断原因。
- `/api/env/install/plan` 现在同时返回 `steps` 和 `workOrder`；`workOrder.items` 仍全部 `canExecute: false` / `willExecute: false`。
- `scripts/verify-real-install-readiness.js` 和 `scripts/verify-sidecar.js` 已验证 workOrder 存在、国内源为 primary、国外源为 fallback、所有工作单被 `real-executor-not-implemented` 阻断。

本轮结论：

```text
真实执行前的“工作单”结构已经有了；
下一步真实 runner 应消费 workOrder.items；
当前仍不会真实下载、安装、执行 npm install 或修改系统环境。
```

### 2026-06-07：真实安装执行器安全骨架和文档边界收紧

本轮目标：

- 继续推进 P0“一键安装”，但不真实下载、不安装、不改系统环境。
- 把真实安装计划从粗略 commandPlan 升级为可审计的阶段计划。
- 防止后续 AI 或开发者误以为当前已经完成真实下载安装到电脑。

完成内容：

- `sidecar-src/dev-sidecar.js` 新增 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false` 和 `real-executor-not-implemented` 硬闸门。
- `/api/env/install/plan` 返回的真实安装计划新增 `executor` 状态和每个安装源的 `stagePlan`。
- `stagePlan` 会按类型展示 `download / checksum / install / verify` 或 `npm-install / verify`，但所有阶段仍明确 `willExecute: false`。
- 即使传入用户授权或执行器开关，真实安装执行 gate 仍会因为执行器未实现而失败关闭。
- 显式真实安装请求仍返回 403，不创建真实安装任务。
- 文档已收紧“当前闭环/验收标准/Web UI”表述，明确当前只完成 dry-run / preflight / real-install-plan，不代表真实安装完成。

本轮结论：

```text
一键安装流程、队列、进度、源切换展示和校验展示已经通；
真实下载、hash 校验接入、静默安装执行、PATH 修复、发布版 env-sidecar.exe 仍未完成；
当前安全状态是：能规划、能 dry-run、能验证阻断，不能真实动电脑。
```

验证：

- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-environment-gate.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-desktop-toolchain.js`
- `node scripts\write-desktop-readiness-report.js`

### 2026-06-07：替换旧主线，确立桌面端技术路线

本轮目标：

- 把旧的“API / 启动器优先”主线替换掉。
- 明确环境检测和一键安装是软件精髓。
- 明确桌面端不是后续可选项，而是当前 P0。
- 明确优先技术路线为 Wails / WebView2 + sidecar。
- 让后续 AI 第一时间看到新路线，避免继续按旧路线开发。

完成内容：

- 新增 `docs/desktop-development-plan.md`。
- 新增 `docs/desktop-development-plan.txt`。
- 重写 `AGENTS.md` 和 `AGENTS.txt`，把新路线放到入口最前面。
- 重写 `README.md` 和 `README.txt`，删除旧主线表达。
- 重写 `docs/ai-development-map.md` 和 `.txt`，改为桌面端路线地图。
- 重写 `docs/project-strategy-notes.md` 和 `.txt`，明确旧定位已废弃为主路线。
- 保留 `docs/modules/env-checker.md` 作为 P0 环境检测模块文档。

本轮结论：

```text
后续开发必须先做：
1. Wails / WebView2 桌面端壳
2. 第一屏环境检测
3. env/manifest.json
4. env-sidecar 开发版接口
5. 真实环境检测
6. 一键安装任务队列
7. 日志、缓存、诊断报告
```

不能再优先做：

```text
API 线路页
启动工具页
余额用量页
配置写入
通用 Workbench
软件库
工作流画布
```

修改文件：

- `AGENTS.md`
- `AGENTS.txt`
- `README.md`
- `README.txt`
- `docs/desktop-development-plan.md`
- `docs/desktop-development-plan.txt`
- `docs/ai-development-map.md`
- `docs/ai-development-map.txt`
- `docs/project-strategy-notes.md`
- `docs/project-strategy-notes.txt`
- `docs/development-progress.md`

验证：

- 文档级更新，未改业务代码。
- 后续需要通过 `rg` 检查入口文档是否仍有误导性旧路线表达。

## 4. 当前待开发任务

### P0：桌面端壳 desktop-shell

- 维护已创建的 Wails / WebView2 桌面工程：`go.mod`、`main.go`、`app.go`、`wails.json`。
- 继续保持 `frontend/dist` 嵌入和启动后默认进入环境检测页面。
- 运行 `scripts/verify-desktop-toolchain.js` 明确当前机器是否具备 Go / gofmt / Wails CLI；缺失时只记录 INFO，不自动安装。
- 运行 `scripts/write-desktop-readiness-report.js` 生成本机桌面运行准备报告，方便接手者直接查看阻塞项。
- 真实安装或配置 Go / Wails CLI 后，运行 Wails 桌面开发版窗口。
- 验证桌面壳启动 sidecar，并且只有 `/health` 返回 `ok: true` 与 `manifestReady: true` 后才注入 `baseUrl/token/runtimeDir`。
- 后续规划 Windows 安装器输出。

### P0：环境检测 env-checker

- 维护现有 `env/manifest.json`，继续保证 7 个 P0 环境项同源：WebView2、Git、Python、Node.js、npm、Claude Code、Codex。
- 继续完善真实检测和版本判断，避免命令存在但版本过低时误判通过。
- 前端继续显示已安装 / 未安装 / 需修复 / 检测中 / 安装中 / 安装完成 / 安装失败，并在一键安装面板里按环境项展示状态、安装源和校验结果；失败或未完成任务会同步展示可继续修复项。
- 环境检测通过必须来自 sidecar summary 和桌面壳门禁，不能来自前端 fallback 模拟。

### P0：一键安装任务队列

- 维护现有 dry-run job 队列：已安装项跳过，缺失项按顺序处理。
- 继续保持默认国内源、失败或超时后自动切换国外源。
- 继续保持每项完成后立即校验，并把 `verifyResult` 展示到环境页和日志。
- 将 dry-run 队列升级为真实下载、hash 校验、静默安装、安装后复检。
- 失败项记录原因，允许继续修复。
- 全部完成后自动重新检测，环境通过后进入登录。

### P0：sidecar 本地能力服务

- 维护 canonical 开发版 sidecar：`sidecar-src/dev-sidecar.js`，不要再回到 `server.js` 承载新环境能力。
- 只监听 `127.0.0.1`。
- 通过本地 token 保护安装类接口。
- 提供并维护 `/health`、`/api/env/manifest`、`/api/env/check`、`/api/env/install`、`/api/env/jobs/:id`、`/api/env/jobs/latest`、`/api/env/jobs/:id/resume`、`/api/logs/latest`、`/api/diagnostics/export`。
- 提供并维护 `/api/env/install/preflight`，用于一键安装前返回依赖展开、源尝试、跳过/安装项和真实安装缺失字段，不创建 job；前端一键安装必须先调用该接口，再创建 dry-run job。
- `/health` 必须验证 manifest 可读，并返回 `ok: true` 与 `manifestReady: true` 后才算可用。
- `scripts/verify-real-install-readiness.js` 必须保持通过；它证明真实安装仍被安全字段和 `realInstallEnabled: false` 阻止。
- 后续编译为 `sidecars/env-sidecar.exe`。

### P1：日志、缓存、诊断报告

- 写入 `%APPDATA%/AI工具箱/app.log`。
- 建立 `%APPDATA%/AI工具箱/data.db`。
- 保存每次检测和安装记录。
- 下载文件进入 cache。
- 支持导出诊断报告。

### P1：环境通过后的配套页面

- 登录账号。
- 启动 Claude / Codex。
- API 线路设置。
- 余额和用量。
- 设置恢复。

## 5. 验收标准

必须通过：

```text
干净 Windows 电脑
→ 打开软件
→ 第一屏显示环境检测
→ Node.js / npm / Git / Python / Claude Code / Codex 缺失项显示未安装
→ 点击一键安装
→ 软件按顺序安装
→ 每项安装后校验
→ 全部通过后自动进入登录
```

还要通过：

```text
电脑已有部分环境
→ 已安装项跳过
→ 缺失项自动安装
```

```text
国内源失败
→ 后台自动切换国外源
→ 用户不需要选择
```

```text
安装失败或中断
→ 下次打开可继续修复
→ 已成功项不重复安装
→ 可查看详情和导出诊断报告
```

## 6. 风险和处理

| 风险 | 影响 | 处理 |
|---|---|---|
| WebView2 缺失 | 桌面 UI 无法显示 | 检测并在安装器或首次启动时处理 |
| 安装权限不足 | Git/Python/Node 安装失败 | 优先用户级安装，必要时统一提示管理员权限 |
| 国内源不可用 | 下载失败 | 自动切国外源，设置超时 |
| npm 全局路径异常 | Claude/Codex 命令不可用 | 检测 npm prefix 和 PATH，必要时修复用户级 PATH |
| 旧文档误导 | 后续 AI 跑回旧路线 | 入口文档已重写，继续用 rg 检查 |

## 7. 每轮结束必须补充

每次完成后记录：

```text
本轮目标
完成内容
修改文件
验证结果
未验证项和原因
风险
下一步
是否更新 desktop-development-plan / env-checker / ai-development-map
```

### 2026-06-07：Stage 1 桌面壳开发版基础落地

本轮目标：
- 先完成可运行桌面端开发版基础，不做真实安装。
- 用 Wails / WebView2 作为桌面壳方向，接入现有网页 UI。
- 默认进入环境检测页，并为 env-sidecar 接口预留位置。

完成内容：
- 新增 Wails 基础文件：`go.mod`、`main.go`、`app.go`、`wails.json`。
- 新增 `frontend/dist/`，把现有 Web UI 迁入桌面端可嵌入目录。
- 新增 `src/app/desktop-bridge.js` 和 `frontend/dist/src/app/desktop-bridge.js`，预留 Wails 绑定调用：`GetDesktopBootstrap`、`GetDefaultView`、`GetSidecarConfig`。
- 根目录 Web 预览和 `frontend/dist` 桌面副本都同步为环境检测优先入口。
- 环境检测 UI 补齐 Node.js、npm、Git、Python、Claude Code、Codex、WebView2。
- 将主按钮从“自动修复”改为“一键安装”，Stage 1 只做开发版模拟，不执行真实系统安装。
- 环境未通过前，登录、API 线路、账户、启动器等后续页面会被前端拦回环境检测页。
- 新增 `env/manifest.json`，定义 7 个环境项、安装顺序、国内源优先、国外源兜底，并明确 `realInstallEnabled: false`。
- 给 `server.js` 的 `/api/env/repair` 加保护：默认 dry-run，不再执行真实 `npm install -g`。只有显式设置 `AI_TOOLBOX_REAL_REPAIR=1` 才允许原型修复命令。

修改文件：
- `go.mod`
- `main.go`
- `app.go`
- `wails.json`
- `index.html`
- `src/app/app.js`
- `src/app/desktop-bridge.js`
- `frontend/dist/index.html`
- `frontend/dist/src/app/app.js`
- `frontend/dist/src/app/desktop-bridge.js`
- `frontend/dist/src/styles/app.css`
- `frontend/dist/src/assets/icons/*`
- `env/manifest.json`
- `server.js`
- `docs/development-progress.md`
- `docs/ai-development-map.md`

验证结果：
- `node --check src/app/app.js`
- `node --check src/app/desktop-bridge.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check frontend/dist/src/app/desktop-bridge.js`
- `node --check server.js`
- `env/manifest.json` 可解析，环境项顺序为 `webview2,git,python,node,npm,claude,codex`，`realInstallEnabled` 为 `false`。
- 使用一次性本地服务验证 `http://127.0.0.1:18778/frontend/dist/index.html` 返回 200。
- 使用一次性本地服务验证 `/api/env/check` 返回 7 个环境项。
- 使用一次性本地服务验证 `/api/env/repair` 返回结果，默认不执行真实安装。

未验证项和原因：
- 未运行 `go build` / `wails dev`，因为当前机器 `go` 和 `wails` 不在 PATH 中。
- 未用内置浏览器完成视觉点击验收，因为企业策略阻止访问 `127.0.0.1:18777`。已用 HTTP 和静态检查替代。
- 未接入真实 env-sidecar.exe，本轮只预留接口和 dry-run 流程。

风险：
- 当前仍有 API、账户、余额等旧页面，但环境未通过前已被前端拦截。后续 UI 适配阶段还需要进一步降权和改文案。
- `server.js` 仍是过渡原型，最终要迁到 env-sidecar 或 Wails 后端能力。
- Go/Wails 工具链未安装前，桌面壳代码只能做结构级验证，不能产出 exe。

下一步：
1. 安装或配置 Go 与 Wails CLI 后运行 `wails dev`。
2. 将 `env/manifest.json` 接入真实检测逻辑。
3. 设计 env-sidecar 开发版 API：`/health`、`/env/manifest`、`/env/check`、`/env/install`、`/env/jobs/:id`、`/logs/latest`。
4. UI 适配阶段继续降级 API / 登录 / 余额入口，让它们只在环境通过后出现。

是否更新 desktop-development-plan / env-checker / ai-development-map：
- 本轮已更新 `docs/development-progress.md`。
- 本轮已更新 `docs/ai-development-map.md`，标记 Stage 1 基础骨架已创建。
- 本轮未修改 `docs/desktop-development-plan.md` 和 `docs/modules/env-checker.md` 的路线，因为现有路线仍然正确。

### 2026-06-07：Stage 3 原型 - manifest 驱动检测和 dry-run 安装队列

本轮目标：
- 让过渡后端原型从硬编码检测项改成读取 `env/manifest.json`。
- 建立 env-sidecar 形状的开发版 API。
- 前端展示一键安装的任务队列、当前安装项、进度和日志。
- 继续禁止真实下载安装。

完成内容：
- 重写 `server.js` 为 manifest 驱动的 sidecar 原型。
- 新增/兼容开发版接口：
  - `GET /health`
  - `GET /api/env/manifest`
  - `GET|POST /api/env/check`
  - `POST /api/env/install`
  - `GET /api/env/jobs/:jobId`
  - `GET /api/logs/latest`
  - `POST /api/diagnostics/export`
- `/api/env/install` 会创建安装任务 job，按 manifest 顺序处理缺失项。
- dry-run 队列包含状态：`queued`、`downloading`、`installing`、`verifying`、`installed_verified`、`skipped`、`failed`。
- 已安装项会显示 `skipped`，缺失项会走 dry-run 安装和校验。
- 国内源优先、国外源兜底逻辑已进入安装计划生成函数，但当前只记录计划，不真实下载。
- 环境页新增安装进度面板：
  - 当前任务标题
  - 百分比
  - 进度条
  - 最近安装日志
- 前端一键安装从直接拿结果，改为创建 job 并轮询 `/api/env/jobs/:jobId`。

修改文件：
- `server.js`
- `index.html`
- `frontend/dist/index.html`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `src/styles/app.css`
- `frontend/dist/src/styles/app.css`
- `docs/development-progress.md`
- `docs/ai-development-map.md`

验证结果：
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- 临时服务验证 `/health` 返回正常。
- 临时服务验证 `/api/env/manifest` 返回 7 个 manifest 环境项。
- 临时服务验证 `/api/env/check` 返回 7 个检测结果。
- 临时服务验证 `/api/env/install` 创建 job。
- 临时服务轮询 `/api/env/jobs/:jobId` 到 `completed`，进度为 `100`。
- 验证 job 返回 7 项状态，其中已安装项为 `skipped`，缺失项为 `installed_verified`。
- 验证 `realInstallEnabled` 仍为 `false`，没有真实下载安装。

未验证项和原因：
- 未运行真实 Wails 窗口，因为本机仍未检测到 Go / Wails CLI。
- 未做真实下载安装，因为用户尚未明确授权，且当前阶段要求 dry-run。
- 未验证浏览器点击交互，因为内置浏览器策略阻止访问本地 `127.0.0.1` 页面。

风险：
- `server.js` 仍然只是开发期 sidecar 原型，后续需要迁移为 `env-sidecar.exe` 或 Wails 后端能力。
- 当前 WebView2 检测仍是开发版注册表查询思路，后续需要在真实 Windows 环境里加更稳的检测方法。
- dry-run 会把缺失项显示为安装完成，用于验证流程；真实安装阶段必须改为实际下载、执行、校验和失败恢复。

下一步：
1. 安装/配置 Go 与 Wails CLI，跑通桌面窗口。
2. 把 `server.js` 的 sidecar 原型迁成真正 `env-sidecar.exe` 或 Wails 后端模块。
3. 为每个 manifest 项补齐真实下载地址、hash、安装参数、校验命令和失败恢复策略。
4. UI 继续降级登录/API/余额页面，直到环境完成后才自然出现。

### 2026-06-07：sidecar 原型模块化

本轮目标：
- 不继续把环境能力堆在 `server.js` 里。
- 把 manifest 检测、dry-run 安装队列、job 状态、日志和 API 路由抽成 `sidecar-src` 模块。
- 保留 `server.js` 作为开发期启动包装。
- 增加可复用验证脚本，方便后续 AI 快速确认 sidecar 原型没有退化。

完成内容：
- 新增 `sidecar-src/dev-sidecar.js`。
- `server.js` 改为薄启动器，只负责创建并启动 dev sidecar。
- 新增 `scripts/verify-sidecar.js`，自动验证：
  - `/health`
  - `/api/env/manifest`
  - `/api/env/check`
  - `/api/env/install`
  - `/api/env/jobs/:jobId`
  - `/api/logs/latest`
- 修正 Windows 命令执行方式：
  - 优先解析 `.exe`、`.cmd`、`.bat`。
  - `.cmd/.bat` 通过显式 `cmd.exe /d /s /c` 调用。
  - 不再使用宽泛 `shell: true`，避免 Node 安全警告。
- 继续保持 `realInstallEnabled: false`，不执行真实下载安装。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `server.js`
- `scripts/verify-sidecar.js`
- `docs/development-progress.md`
- `docs/ai-development-map.md`
- `README.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check server.js`
- `node --check scripts/verify-sidecar.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`
- 重新验证后没有 `shell: true` 安全警告。

未验证项和原因：
- 尚未打包为 `env-sidecar.exe`，因为当前阶段仍是 Node 开发原型。
- 尚未运行 Wails 桌面窗口，因为本机仍未检测到 Go / Wails CLI。
- 尚未执行真实安装，仍需用户明确授权并进入 Stage 4 后再做。

下一步：
1. 设计 `sidecar-src` 打包路线，例如 Bun compile 或 Go sidecar。
2. 为 manifest 增加 hash、安装参数、超时、失败恢复和断点续装字段。
3. Wails 主程序接管 sidecar 生命周期，启动后注入端口和 token 给前端。

### 2026-06-07：sidecar token 与前端注入契约

本轮目标：
- 给 sidecar 原型加本地 token 校验能力。
- 让前端请求从写死 `/api/...` 改为通过桌面桥接拿 `sidecar.baseUrl` 和 `sidecar.token`。
- 扩展 Wails `GetSidecarConfig` 返回结构，为后续桌面主程序启动 sidecar 做准备。
- 不真实启动 sidecar 进程，不真实安装环境。

完成内容：
- `sidecar-src/dev-sidecar.js` 支持可选 token：
  - 启动时传入 `token` 或环境变量 `AI_TOOLBOX_SIDECAR_TOKEN`。
  - 写入/私有接口校验 `X-AI-Toolbox-Token` 或 `Authorization: Bearer ...`。
  - `/health` 返回 `tokenRequired`。
- `scripts/verify-sidecar.js` 增加 token 验证：
  - 无 token 调用 `/api/env/install` 会返回 `401`。
  - 带 token 后安装 job 能 dry-run 到 `completed`。
- 前端新增统一请求层：
  - `getSidecarBaseUrl`
  - `sidecarPath`
  - `sidecarFetch`
- 前端环境检测、一键安装、job 轮询都改为 `sidecarFetch`。
- `desktop-bridge.js` fallback sidecar 配置新增 `baseUrl`。
- `app.go` 的 `SidecarConfig` 新增：
  - `managedByShell`
  - `baseUrl`
  - `tokenRequired`
  - `mode`

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `src/app/desktop-bridge.js`
- `frontend/dist/src/app/desktop-bridge.js`
- `app.go`
- `docs/development-progress.md`
- `docs/ai-development-map.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check src/app/desktop-bridge.js`
- `node --check frontend/dist/src/app/desktop-bridge.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

未验证项和原因：
- 未编译 Wails Go 代码，因为本机仍没有 `go` 命令。
- 未真实启动 `env-sidecar.exe`，当前仍是 Node 开发原型。
- 未做真实安装，继续保持 `realInstallEnabled: false`。

下一步：
1. 安装 Go / Wails 后验证 `app.go` 的绑定结构。
2. Wails 主程序实际启动 sidecar，并把 `baseUrl`、`port`、`token` 注入给前端。
3. sidecar 后续打包成独立 `env-sidecar.exe`。

### 2026-06-07：Wails 主程序 sidecar 生命周期预留

本轮目标：
- 在 Wails 主程序中预留 `env-sidecar.exe` 生命周期管理。
- 让桌面壳未来能启动 sidecar，并把端口、baseUrl、token 注入前端。
- 没有真实 sidecar exe 时安全降级，不影响当前 Web/Node 原型预览。

完成内容：
- `app.go` 新增 sidecar 生命周期预留：
  - 启动时查找 `sidecars/env-sidecar.exe`。
  - 自动选择本地随机端口。
  - 启动 sidecar 时注入 `HOST`、`PORT`、`AI_TOOLBOX_SIDECAR_TOKEN`。
  - 启动成功后返回 `baseUrl`、`port`、`token`、`managedByShell: true`。
  - 关闭桌面壳时 kill sidecar 进程。
- 新增平台文件：
  - `sidecar_windows.go`：Windows 下隐藏 sidecar 命令行窗口。
  - `sidecar_other.go`：非 Windows 平台保持空实现。
- 新增 `sidecars/README.md`，记录发布版 `env-sidecar.exe` 放置位置和环境变量契约。
- 没有 `sidecars/env-sidecar.exe` 时，`GetSidecarConfig` 继续返回 reserved/dev 模式，不会报错。

修改文件：
- `app.go`
- `sidecar_windows.go`
- `sidecar_other.go`
- `sidecars/README.md`
- `docs/development-progress.md`
- `docs/ai-development-map.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`
- 文本检查确认 `app.go` 已包含 `startSidecarIfAvailable`、`AI_TOOLBOX_SIDECAR_TOKEN`、`BaseURL`、`ManagedByShell`。

未验证项和原因：
- 未运行 `go build` / `wails dev`，因为当前机器仍没有 `go` 命令。
- 未真实启动 `sidecars/env-sidecar.exe`，因为该发布版 exe 尚未生成。
- 未执行真实安装，仍保持 dry-run 和 `realInstallEnabled: false`。

下一步：
1. 配置 Go / Wails 工具链，编译验证 Wails 主程序。
2. 选择 sidecar 打包路线，把 `sidecar-src/dev-sidecar.js` 打成 `sidecars/env-sidecar.exe`，或迁移成 Go sidecar。
3. 真实验证 Wails 启动 sidecar、前端拿到 `baseUrl/token` 并完成 dry-run 队列。

### 2026-06-07：sidecar 本地日志和诊断报告

本轮目标：
- 给开发版 sidecar 增加本地日志文件。
- 让 `/api/diagnostics/export` 生成实际诊断报告文件。
- 为后续真实安装失败、断点恢复和客服排障打基础。

完成内容：
- 新增 `.gitignore`，忽略：
  - `runtime/`
  - `env/cache/`
  - `env/logs/`
  - `sidecars/*.exe`
  - `*.log`
- `sidecar-src/dev-sidecar.js` 新增 runtime 路径：
  - 默认 `runtime/`
  - 日志文件 `runtime/app.log`
  - 诊断目录 `runtime/diagnostics/`
- sidecar 每次 `rememberLog` 会写入内存日志，也会追加 JSON 行到 `runtime/app.log`。
- `/api/diagnostics/export` 会生成：
  - `runtime/diagnostics/diagnostics-*.json`
  - 返回 `fileName` 和 `filePath`
  - 报告包含最近日志、job 状态、runtime 路径和生成时间。
- `scripts/verify-sidecar.js` 已覆盖：
  - 带 token 导出诊断报告。
  - 验证诊断文件存在。
  - 验证 `app.log` 存在。
  - 验证结束后清理 `runtime/verify-sidecar`。

修改文件：
- `.gitignore`
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `docs/development-progress.md`
- `docs/ai-development-map.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`
- 验证脚本结束后 `runtime/verify-sidecar` 已清理。

未验证项和原因：
- 真实 `%APPDATA%/AI工具箱/app.log` 路径尚未接入，当前使用项目内 `runtime/` 方便开发验证。
- 尚未实现真实安装失败恢复，只是为失败恢复提供日志和诊断报告基础。

下一步：
1. 将 runtime 目录从开发路径切换为发布路径 `%APPDATA%/AI工具箱/`。
2. 给 install job 增加 runId、resume 状态和失败恢复字段。
3. 让前端提供“查看详情 / 导出诊断报告”入口。

### 2026-06-07：AppData runtime、安装后复检与诊断入口

本轮目标：
- 把 sidecar 默认运行目录从项目内 `runtime/` 调整为发布版更合理的用户配置目录。
- Wails 主程序启动 sidecar 时注入 runtime 目录，避免日志和诊断文件长期散落在项目根目录。
- 一键安装 job 完成后必须自动重新检测，不能只凭 job 终态放行登录。
- 给环境页增加“导出诊断报告”入口。
- 更新文档，明确当前是 dry-run 原型，不是真实安装验收完成。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增默认 runtime 路径策略。
  - Windows 下优先使用 `%APPDATA%/AI工具箱`，没有时使用 `%LOCALAPPDATA%/AI工具箱`。
  - 非 Windows 下使用 `~/.ai-toolbox`。
  - `options.runtimeDir` 和 `AI_TOOLBOX_RUNTIME_DIR` 仍然优先，便于测试和开发覆盖。
- `app.go`：
  - `SidecarConfig` 新增 `runtimeDir` 字段。
  - Wails 启动 `env-sidecar.exe` 时注入 `AI_TOOLBOX_RUNTIME_DIR`。
  - 目录来自 `os.UserConfigDir()/AI工具箱`，失败时降级到临时目录。
- 前端环境流程：
  - 一键安装请求优先走 sidecar；当前已升级为先调用 `/api/env/install/preflight` 展示自动计划，再调用 `/api/env/install` 创建安装 job。
  - 只有纯静态预览且 sidecar 不可用时，才使用本地模拟兜底。
  - 安装 job 完成后自动调用 `/api/env/check` 重新检测。
  - 复检仍有缺失项时，不进入登录，保留在环境页并提示可重试或导出诊断。
  - 复检通过后才调用 `finishEnvironmentReady()` 进入登录。
  - 准备度百分比现在会把 `passed`、`installed_verified`、`skipped` 都算作完成态。
- UI：
  - 环境安装进度面板新增“导出诊断报告”按钮。
  - 调用 `/api/diagnostics/export` 后显示返回的 `filePath` 或 `fileName`。
- 文档：
  - `README.md` 更新当前项目状态和下一步，避免后续 AI 重复“新建 sidecar 开发版接口”。
  - `docs/desktop-development-plan.md` 明确当前 canonical API 是 `/api/...`，旧 `/env/...` 只是兼容别名。
  - `docs/ai-development-map.md` 更新 Stage 1 当前落地状态和验收边界。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `app.go`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `index.html`
- `frontend/dist/index.html`
- `src/styles/app.css`
- `frontend/dist/src/styles/app.css`
- `README.md`
- `docs/desktop-development-plan.md`
- `docs/ai-development-map.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 上面的验证只证明开发版 sidecar dry-run、token、job、日志和诊断导出可用。
- 它不证明真实安装 P0 已完成。
- 真实 P0 验收仍必须覆盖：Wails 桌面窗口、发布版 `sidecars/env-sidecar.exe`、真实下载、hash 校验、逐项安装、安装后复检、失败恢复。

未验证项和原因：
- 未运行 `go build` / `wails dev`，因为当前机器仍没有 `go` / `wails` 命令。
- 未真实启动 `sidecars/env-sidecar.exe`，因为发布版 exe 尚未生成。
- 未执行真实下载安装，继续保持 `realInstallEnabled: false`，真实安装必须等用户明确授权后再做。

下一步：
1. 配置 Go / Wails 工具链，编译并运行 Wails 桌面窗口。
2. 选择 sidecar 打包路线，把开发版 sidecar 打包为 `sidecars/env-sidecar.exe`，或迁移成 Go sidecar。
3. 扩展 `env/manifest.json` 的真实安装字段：固定版本、下载 URL、hash、安装参数、超时、架构、用户级/系统级安装策略、失败恢复。
4. 在用户明确授权后进入真实安装 Stage 4。

### 2026-06-07：manifest 真实安装字段骨架与 dry-run 安全提示

本轮目标：
- 把 `env/manifest.json` 从基础 dry-run 清单升级为后续真实安装可用的清单骨架。
- 继续保持 `realInstallEnabled: false`，不执行真实下载安装。
- 让 sidecar dry-run 能读到安装策略、版本、hash、安装参数、恢复策略等字段，并明确提示真实安装前缺什么。
- 加强验证脚本，防止后续误删真实安装前置字段或误开真实安装。

完成内容：
- `env/manifest.json` 升级到 `0.2.0-stage3`：
  - 新增 `schemaVersion`。
  - 新增全局 `installPolicy`：
    - 国内源优先，国外源兜底。
    - 小白用户不选择源。
    - 默认用户级安装优先。
    - 真实安装前要求 directUrl 和 checksum。
    - 支持恢复未完成安装任务的策略字段。
  - 新增全局 `defaults`：
    - 检测超时。
    - 下载超时。
    - 安装超时。
    - 校验超时。
    - cache/log 目录。
  - 每个环境项新增或补齐：
    - `minimumVersion`
    - `targetVersion`
    - `targetVersionRequiredBeforeRealInstall`
    - `architecture`
    - `installScope`
    - `requiresAdmin`
    - `dependsOn`
    - `detect.timeoutMs`
    - `install.domestic/global`
    - `checksum`
    - `installer`
    - `verify.timeoutMs`
    - `recovery`
- 对 Git / Python / Node / WebView2：
  - 先保留镜像首页或发布索引。
  - `directUrl` 和 `sha256` 留空，并标记真实安装前必须补齐。
  - 不填假 hash，不填未确认的下载直链。
- 对 Claude Code / Codex：
  - 保留国内 npm registry 优先，官方 npm registry 兜底。
  - `packageVersion` 留空，并标记真实安装前必须锁定版本。
  - `integrity` 留空，并标记真实安装前需要包完整性信息。
- `sidecar-src/dev-sidecar.js`：
  - `installPlanForItem` 现在会读取 manifest 的安装策略、超时、recovery 和真实安装前置校验。
  - 新增 `installValidationForItem`，输出 `readyForRealInstall` 和 `missingBeforeRealInstall`。
  - dry-run job 事件会记录缺失的真实安装字段，例如 directUrl、checksum、targetVersion、packageVersion、package integrity。
  - job item 会带上 `minimumVersion`、`targetVersion`、`installScope`、`requiresAdmin`、`recovery`。
- `scripts/verify-sidecar.js`：
  - 验证 manifest 有 `schemaVersion`。
  - 验证 `realInstallEnabled` 仍为 `false`。
  - 验证国内源仍是第一顺位。
  - 验证每个环境项都有 install、verify、recovery、minimumVersion。
  - 验证 job item 暴露 recovery。
  - 验证 job event 暴露 `missingBeforeRealInstall`。
- 文档：
  - `README.md` 和 `docs/ai-development-map.md` 更新当前状态。

修改文件：
- `env/manifest.json`
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `README.md`
- `docs/ai-development-map.md`
- `docs/development-progress.md`

验证结果：
- `node -e "const fs=require('fs'); const m=JSON.parse(fs.readFileSync('env/manifest.json','utf8')); console.log(m.version, m.items.length, m.realInstallEnabled);"`
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 这轮只是让真实安装所需的“字段结构”和“安全门槛”先落地。
- 真实安装仍然没有开启。
- 缺直链、sha256、固定版本、最终静默安装参数、npm 包完整性时，不能进入真实安装。

下一步：
1. 配置 Go / Wails 工具链，验证桌面窗口和 Wails 绑定。
2. 选择 sidecar 打包路线，生成 `sidecars/env-sidecar.exe`。
3. 在不执行真实安装的前提下，为 manifest 补真实可校验数据：固定版本、直链、sha256、静默安装参数、npm 包完整性。
4. 等用户明确授权后，再进入真实下载安装到校验闭环。

### 2026-06-07：manifest 真实安装前安全校验接口

本轮目标：
- 增加一个明确的 manifest 校验入口，防止后续 AI 或桌面端误以为字段存在就能开启真实安装。
- 校验当前清单是否满足真实安装前置条件。
- 继续保持真实安装关闭。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `validateManifestForRealInstall`。
  - 复用 `installValidationForItem`，避免校验逻辑和安装计划不一致。
  - 校验结果包含：
    - `manifestVersion`
    - `schemaVersion`
    - `realInstallEnabled`
    - `readyForRealInstall`
    - `defaultSource`
    - `fallbackSource`
    - `blockingCount`
    - `blockingItems`
    - `items`
    - `message`
  - 新增接口：
    - `GET /api/env/manifest/validate`
    - `GET /env/manifest/validate`
  - 当前项目会返回 `readyForRealInstall: false`，因为真实安装仍未开启，且清单还缺直链、checksum、固定版本或 npm 包完整性。
- `scripts/verify-sidecar.js`：
  - 直接调用 `validateManifestForRealInstall` 做本地校验。
  - 调用 `/api/env/manifest/validate` 做 API 校验。
  - 验证 `realInstallEnabled === false`。
  - 验证 `readyForRealInstall === false`。
  - 验证 `blockingCount > 0`。
  - 验证返回缺失的真实安装安全字段。
- 文档：
  - `README.md` 增加 manifest validate 当前状态。
  - `docs/ai-development-map.md` 增加该接口作为真实安装前安全闸门。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `README.md`
- `docs/ai-development-map.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 已有真实安装前的清单校验接口。
- 它现在的正确结果就是“不允许真实安装”。
- 真实安装仍需要用户授权，并且需要补齐固定版本、下载直链、sha256、静默安装参数和 npm 包完整性。

### 2026-06-07：安装任务 runId 与恢复快照地基

本轮目标：
- 为一键安装任务增加 `runId`。
- 把 dry-run 安装任务快照写入 runtime 目录。
- 提供读取最近安装任务的接口，为后续失败恢复和断点续装打地基。
- 让诊断报告包含安装任务快照。
- 不执行真实安装，继续保持 `realInstallEnabled: false`。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - runtime 下新增 `install-runs/` 任务快照目录。
  - 每次 `/api/env/install` 创建 job 时生成独立 `runId`。
  - job snapshot 新增：
    - `runId`
    - `resumeState`
    - `resumeFromRunId`
    - `snapshotPath`
  - job 状态变化时会 best-effort 写入 `install-runs/<runId>.json`。
  - 成功完成时 `resumeState` 为 `completed`。
  - 失败时 `resumeState` 为 `retryable`。
  - 新增 `latestInstallRuns` 读取最近任务快照。
  - 新增 `GET /api/env/jobs/latest` / `GET /env/jobs/latest`。
  - `/api/diagnostics/export` 增加：
    - `installRunsDir`
    - `installRuns`
- `scripts/verify-sidecar.js`：
  - 验证安装接口返回 `runId`。
  - 验证完成 job 保留相同 `runId`。
  - 验证 `resumeState` 为 `completed`。
  - 验证 `snapshotPath` 存在且是文件。
  - 验证 `/api/env/jobs/latest` 能返回当前 run。
  - 验证诊断报告包含 `installRunsDir` 和当前 run。
- 文档：
  - `README.md` 增加 dry-run 任务快照说明。
  - `docs/ai-development-map.md` 增加当前恢复地基状态和未完成边界。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `README.md`
- `docs/ai-development-map.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 当前只是“恢复地基”：runId、快照文件、最近任务接口、诊断报告带快照。
- 尚未实现真正断点续装逻辑，也没有真实安装失败后的自动恢复。
- 真实安装仍未开启。

下一步：
1. 在前端环境页展示最近失败/未完成的 install run，并提供“继续修复”入口。
2. sidecar 增加 resume install API，按快照只重试失败或未完成项。
3. 等真实安装数据和用户授权齐备后，再把恢复逻辑接到真实安装流程。

### 2026-06-07：dry-run 继续修复接口和前端入口

本轮目标：
- 基于 `install-runs/<runId>.json` 快照，实现 dry-run 继续修复接口。
- 在环境页展示最近安装任务，并在存在失败/未完成项时提供“继续修复”按钮。
- 验证继续修复只选择失败或未完成项，不重跑已跳过/已完成项。
- 继续保持真实安装关闭。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `readInstallRun`，按 `runId` 读取快照。
  - 新增 `resumableIdsFromRun`，只挑选以下状态：
    - `failed`
    - `install`
    - `repair`
    - `manual`
    - `queued`
    - `downloading`
    - `installing`
    - `verifying`
  - 新增 `POST /api/env/jobs/:runId/resume` 和兼容别名 `POST /env/jobs/:runId/resume`。
  - resume 会创建新的 dry-run job，并设置 `resumeFromRunId`。
  - 如果旧任务没有失败或未完成项，会返回 completed job，不重复修复。
- 前端：
  - 环境安装面板新增 `resumePanel`。
  - 显示上次安装任务时间、状态和可继续修复项数量。
  - 有可修复项时显示“继续修复”按钮。
  - 点击后调用 `/api/env/jobs/:runId/resume`，再走现有 job 轮询和安装后复检流程。
  - `src` 和 `frontend/dist` 两份 UI/JS/CSS 已同步。
- `scripts/verify-sidecar.js`：
  - 在测试 runtime 写入一个模拟失败快照。
  - 调用 `/api/env/jobs/:runId/resume`。
  - 验证只选择失败的 `codex` 项。
  - 验证 resume job 带 `resumeFromRunId` 并 dry-run 到 completed。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `index.html`
- `frontend/dist/index.html`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `src/styles/app.css`
- `frontend/dist/src/styles/app.css`
- `README.md`
- `docs/ai-development-map.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 继续修复目前仍是 dry-run。
- 它验证的是“读取快照、挑选失败/未完成项、创建新 job、轮询完成”这条恢复流程。
- 真实安装失败后的断点续装还没开启，必须等真实下载、hash、安装参数和用户授权齐备后再接。

下一步：
1. 在 UI 上补更清楚的失败项明细，例如显示哪些环境项将被继续修复。
2. 为真实安装阶段设计 resume 策略：跳过已校验项，只重试失败项，失败后保留安装包和日志。
3. 配置 Go / Wails 工具链，验证桌面窗口内的 resume 入口。

### 2026-06-07：继续修复项明细展示

本轮目标：
- 让小白用户在点击“继续修复”前，能看清楚软件准备继续处理哪些环境项。
- 保持 UI 轻量，不把继续修复做成新的复杂页面。
- 同步 `src` 和 `frontend/dist`。

完成内容：
- 环境页 `resumePanel` 新增 `resumeItems` 容器。
- `renderLatestInstallRun` 现在会把可继续修复项渲染成小标签：
  - 环境名称。
  - 当前状态中文，例如“安装失败”“安装中”“需安装”。
- 没有可继续修复项时，明细区域隐藏。
- 使用 DOM API 创建标签，不使用字符串拼接 `innerHTML`。
- CSS 新增 `.resume-items` 和 `.resume-items span`，让明细像轻量状态标签。

修改文件：
- `index.html`
- `frontend/dist/index.html`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `src/styles/app.css`
- `frontend/dist/src/styles/app.css`
- `docs/ai-development-map.md`
- `docs/development-progress.md`

验证结果：
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 浏览器插件仍受策略限制，无法访问本地 `127.0.0.1` 页面做视觉截图验证。
- 继续修复仍是 dry-run，不执行真实安装。

下一步：
1. 配置 Go / Wails 工具链，验证桌面窗口中的环境页、继续修复入口和 sidecar 桥接。
2. 如果本地浏览器策略解除，再做环境页视觉和交互验证。

### 2026-06-07：最低版本检测和升级提示

本轮目标：
- 环境检测不能只判断命令是否存在，还要判断版本是否满足 `env/manifest.json` 的 `minimumVersion`。
- 低版本环境不能显示“已通过”，必须提示需要升级/修复。
- 不执行真实升级安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `parseVersion`。
  - 新增 `compareVersions`。
  - 新增 `versionRequirementStatus`。
  - `checkOne` 在命令检测成功后，会比较检测到的版本和 `minimumVersion`。
  - 如果版本低于最低要求，返回：
    - `state: "repair"`
    - `version`
    - `minimumVersion`
    - `versionStatus: "version-too-low"`
    - 可读提示：当前版本低于最低要求，需要升级。
  - 如果命令存在但没有识别出版本号，返回：
    - `state: "repair"`
    - `versionStatus: "version-not-detected"`
    - 提示需要重新检测或修复。
  - 如果版本满足要求，详情会显示“满足最低要求”。
- `scripts/verify-sidecar.js`：
  - 验证 `parseVersion("v20.11.1")`。
  - 验证版本相等、较高、较低三种比较结果。
  - 验证低版本会触发 `version-too-low`。
  - 验证最低版本刚好满足时通过。
  - 验证无法识别版本时触发 `version-not-detected`。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `docs/ai-development-map.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check server.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 已实现检测侧最低版本判断。
- 尚未实现真实升级安装。
- `minimumVersion` 具体数值后续需要随真实安装数据一起确认。

### 2026-06-07：环境前置门禁加固和 UI 验收脚本

本轮目标：
- 防止环境未通过时，通过登录弹窗、保存账号、测试账号、API 设置或历史 session 绕到后续页面。
- 把“第一屏环境检测、一键安装优先”从口头规则固化成脚本验证。
- 同步 `src` 和 `frontend/dist`，避免 Wails 加载的桌面资源落后。

完成内容：
- `src/app/app.js` 和 `frontend/dist/src/app/app.js`：
  - 新增 `ensureEnvironmentReady` 统一门禁。
  - `openApiSettings` 在环境未通过时直接回到环境页，不再只依赖 `setView` 兜底。
  - `requireLogin`、`openLogin`、`finishLogin`、`submitLogin`、`submitRegister`、`demoLogin` 都接入环境门禁。
  - 登录和注册的异步回调里再次校验环境状态，防止等待期间状态变化导致绕过。
  - `restoreSession` 在环境未通过时拒绝恢复历史登录态，避免余额/用量/账户状态提前出现。
- 新增 `scripts/verify-environment-gate.js`：
  - 验证源码和桌面 dist 中都有统一门禁。
  - 验证登录完成、注册、测试账号、保存账号、API 设置、历史 session 恢复都不能绕过环境检测。
- 重写 `scripts/verify-ui.js`：
  - 不再按旧的 `/api/env/repair` 和“自动修复”口径验收。
  - 改为验证第一屏环境检测、一键安装、7 个环境项、安装进度、诊断报告、继续修复入口。
  - 当前验证已升级为：前端先调用 `/api/env/install/preflight`，再进入 `/api/env/install` job 流程，且 `src` 与 `frontend/dist` 都满足。
- 更新 `README.md`、`AGENTS.md`、`docs/ai-development-map.md`、`docs/desktop-development-plan.md`，把新的 UI 门禁验证脚本写进入口文档。
- 已让子智能体做只读审查，结论是当前正常前端交互路径下，`state.checked=false` 时不能进入登录成功、API 页、账户页、启动器或余额/用量等后续功能。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-environment-gate.js`
- `scripts/verify-ui.js`
- `README.md`
- `AGENTS.md`
- `docs/ai-development-map.md`
- `docs/desktop-development-plan.md`
- `docs/development-progress.md`

验证结果：
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check sidecar-src/dev-sidecar.js`
- `node --check server.js`
- `node --check scripts/verify-sidecar.js`
- `node --check scripts/verify-ui.js`
- `node --check scripts/verify-environment-gate.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- `node scripts/verify-sidecar.js`
- 验证结果：
  - `PASS environment-first UI gate verified`
  - `PASS sidecar dev API dry-run verified`

当前验收边界：
- 已加固前端环境前置门禁，后续页面不会在环境未通过前作为主路径进入。
- 已有静态 UI 验收脚本，但浏览器插件仍受策略限制，无法访问本地 `127.0.0.1` 做截图和真实点击验证。
- 当前机器仍未检测到 `go` 和 `wails`，尚未运行 Wails 桌面窗口。
- 真实安装仍未开启；`realInstallEnabled` 继续保持 `false`。

下一步：
1. 配置 Go / Wails 工具链，运行真实 Wails 桌面窗口。
2. 在桌面窗口里验证环境页、登录门禁、sidecar baseUrl/token 注入和安装 job 轮询。
3. 补齐真实安装数据和 hash 后，再在用户明确授权下进入 Stage 4 真实下载安装。

### 2026-06-07：dry-run 安装源尝试记录和前端源标签

本轮目标：
- 让一键安装队列更接近真实产品流程：默认国内源，国内源不可用或未就绪时自动切国外源。
- 即使当前仍是 dry-run，也要在 job 快照和安装日志里留下清楚证据，方便后续真实安装接入。
- 不执行真实下载或安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `installActionForSource`，统一生成 download / npm / bundled-with-node 的安装动作描述。
  - 新增 `sourceReadinessIssues`，按源判断真实安装前缺少的字段，例如直链、checksum、安装参数、npm 固定版本、包完整性。
  - 新增 `buildSourceAttempts`，为每个需要安装的环境项生成源尝试列表：
    - 第 1 个永远是 `domestic`。
    - 国内源未就绪或真实安装未开启时，记录 `global` 兜底尝试。
  - `installPlanForItem` 现在返回 `sourceAttempts` 和 `fallbackAction`。
  - `updateJobItem` 支持追加结构化字段，并给每个 item 保留 `sourceAttempts` 数组。
  - dry-run 队列在 `queued / downloading / installing / verifying / installed_verified` 阶段都会保留当前源、兜底源、源尝试、校验信息和真实安装缺失字段。
  - job events 会记录“国内源未就绪，dry-run 自动切换国外源”。
- 前端：
  - `src/app/app.js` 和 `frontend/dist/src/app/app.js` 新增 `sourceLabel`。
  - 安装日志不再用 `innerHTML` 拼字符串，改为 DOM API 渲染。
  - 带 `source` 的事件会显示为“国内源 · ...”或“国外源 · ...”，用户能看到源切换。
- 验证脚本：
  - `scripts/verify-sidecar.js` 现在验证安装项有 `sourceAttempts`，国内源排第一，并且存在国外源兜底事件。
  - `scripts/verify-ui.js` 现在验证前端有国内源/国外源日志标签渲染。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-ui.js`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `README.md`
- `docs/ai-development-map.md`
- `docs/desktop-development-plan.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- 验证结果：
  - `PASS sidecar dev API dry-run verified`
  - `PASS environment-first UI gate verified`

当前验收边界：
- 已经有 dry-run 层面的国内源优先、国外源兜底记录。
- 尚未执行真实网络下载、hash 校验、真实安装命令或真实源失败重试。
- 真实安装仍然必须等待 manifest 补齐固定版本、直链、sha256、静默安装参数和用户明确授权。

下一步：
1. 把 `sourceAttempts` 设计迁移到真实安装执行器：下载失败、超时、hash 失败时都记录源尝试和失败原因。
2. 补齐 manifest 的真实安装数据。
3. 配置 Go / Wails 后，在桌面窗口里验证安装日志的国内源/国外源展示。

### 2026-06-07：桌面壳契约静态验证

本轮目标：
- 在当前机器没有 Go / Wails CLI 的情况下，先把 Wails / WebView2 桌面壳关键契约固化成脚本验证。
- 防止后续改动破坏“打开桌面软件默认进入环境检测页”和 sidecar 注入链路。
- 不启动真实桌面窗口，不执行真实安装。

完成内容：
- 新增 `scripts/verify-desktop-shell.js`：
  - 验证 `go.mod` 依赖 Wails v2。
  - 验证 `main.go` 嵌入 `frontend/dist`，使用 `AssetServer`，绑定 `app`，并接入 `OnStartup` / `OnShutdown`。
  - 验证桌面窗口有稳定尺寸配置。
  - 验证 `wails.json` 的开发服务地址指向 `frontend/dist/index.html`。
  - 验证 `GetDesktopBootstrap` 默认 `DefaultView: "env"`、`EnvironmentFirst: true`、`RealInstallEnabled: false`。
  - 验证 `GetSidecarConfig`、`GetDefaultView` 暴露给前端。
  - 验证 Wails 主程序会查找 `sidecars/env-sidecar.exe`，选择本地随机端口，注入 `HOST`、`PORT`、`AI_TOOLBOX_SIDECAR_TOKEN`、`AI_TOOLBOX_RUNTIME_DIR`。
  - 验证 sidecar 只走 `127.0.0.1`，有 `baseUrl`、`tokenRequired`、`healthPath`。
  - 验证 Windows 下隐藏 sidecar 命令行窗口，关闭桌面壳时 kill sidecar 进程。
  - 验证 `src/app/desktop-bridge.js` 和 `frontend/dist/src/app/desktop-bridge.js` 都预留 `GetDesktopBootstrap` / `GetDefaultView` / `GetSidecarConfig`。
- 更新 `sidecars/README.md`：
  - 增加 `AI_TOOLBOX_RUNTIME_DIR` 环境变量说明。
- 更新 `README.md`、`AGENTS.md`、`docs/ai-development-map.md`、`docs/desktop-development-plan.md`：
  - 把 `node scripts/verify-desktop-shell.js` 加入必跑验证。

修改文件：
- `scripts/verify-desktop-shell.js`
- `sidecars/README.md`
- `README.md`
- `AGENTS.md`
- `docs/ai-development-map.md`
- `docs/desktop-development-plan.md`
- `docs/development-progress.md`

验证结果：
- `node scripts/verify-desktop-shell.js`
- 验证结果：`PASS desktop shell contract verified`

当前验收边界：
- 该脚本只证明桌面壳代码契约没有退化。
- 当前机器仍找不到 `go` 和 `wails`，尚未运行真实 Wails 桌面窗口。
- 尚未生成发布版 `sidecars/env-sidecar.exe`。

下一步：
1. 配置 Go / Wails CLI。
2. 运行 `wails dev`，验证真实窗口第一屏进入环境检测。
3. 生成或接入 `sidecars/env-sidecar.exe`，验证桌面壳实际启动 sidecar 并向前端注入 `baseUrl`、`token`、`runtimeDir`。

### 2026-06-07：安装队列按 dependsOn 自动展开依赖

本轮目标：
- 用户只点“一键安装”或单项修复，不需要理解 Node/npm/Claude/Codex 之间的依赖。
- 当用户只修复 `codex` 或 `claude` 这类上层工具时，sidecar 自动把依赖项按 manifest 顺序加入队列。
- 保持真实安装关闭。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `expandTargetIdsWithDependencies(manifest, targetIds)`。
  - 空目标表示全量安装队列，返回所有 manifest items。
  - 指定目标时递归读取 `dependsOn`，自动加入前置依赖。
  - 返回结果继续按 manifest `order` 排序。
  - dry-run job 新增：
    - `requestedTargetIds`
    - `expandedTargetIds`
    - `dependencyTargetIds`
  - 当依赖被自动加入时，job events 会记录“已按依赖关系自动加入前置环境项”。
  - resume 任务也走同一套依赖展开逻辑。
- `scripts/verify-sidecar.js`：
  - 验证 `codex` 会展开为 `node -> npm -> codex`。
  - 验证全量安装的 `expandedTargetIds` 覆盖全部 7 个环境项。
  - 验证从失败快照继续修复 `codex` 时，`requestedTargetIds` 仍是 `codex`，但 `expandedTargetIds` 会包含 `node`、`npm`、`codex`，`dependencyTargetIds` 为 `node`、`npm`。
- `scripts/verify-ui.js`：
  - 增加 sidecar 依赖展开能力的静态检查。
- 更新 `README.md`、`docs/ai-development-map.md`、`docs/desktop-development-plan.md`，明确小白用户不需要理解依赖关系。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-ui.js`
- `README.md`
- `docs/ai-development-map.md`
- `docs/desktop-development-plan.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 已实现 dry-run 队列的依赖自动展开和元数据记录。
- 真实安装执行器还没接入，后续真实下载、安装、校验时也必须复用同一套依赖展开逻辑。

下一步：
1. 将依赖展开、源尝试、失败恢复三块合成真实安装执行器的任务模型。
2. 配置 Go / Wails 后，在桌面窗口里验证单项修复 Codex/Claude 时用户看到的是自动排队，不需要手动处理 Node/npm。

### 2026-06-07：manifest 依赖完整性校验

本轮目标：
- `env/manifest.json` 不只是列出软件，还要能证明依赖关系可靠。
- 防止真实安装阶段因为清单写错，导致安装顺序跑乱。
- 不执行真实安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `validateManifestDependencies(manifest)`。
  - 校验每个 `dependsOn` 必须是数组。
  - 校验依赖项必须存在。
  - 校验依赖项的 `order` 必须小于被依赖项。
  - 校验不能出现循环依赖。
  - `validateManifestForRealInstall` 现在会返回 `dependencyValidation`。
  - 真实安装就绪条件现在还要求 `dependencyValidation.ok === true`。
- `scripts/verify-sidecar.js`：
  - 验证当前 manifest 依赖关系有效。
  - 构造缺失依赖的坏 manifest，确认能识别 `missing-dependency`。
  - 构造顺序错误的坏 manifest，确认能识别 `dependency-order` 或 `dependency-cycle`。
  - 验证 `/api/env/manifest/validate` 返回 `dependencyValidation`。
- `scripts/verify-ui.js`：
  - 增加 sidecar manifest 依赖校验能力的静态检查。
- 更新 `README.md`、`docs/ai-development-map.md`、`docs/desktop-development-plan.md`。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-ui.js`
- `README.md`
- `docs/ai-development-map.md`
- `docs/desktop-development-plan.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check scripts/verify-ui.js`
- `node scripts/verify-sidecar.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 已完成 manifest 依赖完整性校验。
- 真实安装执行器尚未接入；后续真实安装前必须继续通过该校验。

下一步：
1. 在真实安装执行器里复用 `validateManifestDependencies` 和 `expandTargetIdsWithDependencies`。
2. 补齐真实安装数据后，让 `/api/env/manifest/validate` 成为开启真实安装前的硬闸门。

### 2026-06-07：安装面板显示当前环境项名称

本轮目标：
- 用户能看懂当前正在安装哪一项，不要只看到 `codex`、`node` 这类内部 id。
- 保持 `src` 和 `frontend/dist` 同步。
- 不执行真实安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - job snapshot 新增 `currentItemName`。
  - `updateJobItem` 设置 `job.currentItemName = item.name || item.id`。
  - job 完成时清空 `currentItemName`。
- `src/app/app.js` 和 `frontend/dist/src/app/app.js`：
  - 安装标题优先显示 `job.currentItemName`。
  - 没有名称时再回退到 `job.currentItem`。
- `scripts/verify-sidecar.js`：
  - 验证 job 返回 `currentItemName` 字段。
- `scripts/verify-ui.js`：
  - 验证前端安装标题优先使用 `job.currentItemName || job.currentItem`。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-ui.js`
- `docs/ai-development-map.md`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check scripts/verify-ui.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- `node scripts/verify-ui.js`
- 验证结果：`PASS sidecar dev API dry-run verified`

当前验收边界：
- 已完成 dry-run 安装面板当前项名称展示。
- 尚未在真实 Wails 窗口里做视觉截图验证，因为本机仍未检测到 Go / Wails。

### 2026-06-07：dry-run 安装失败模拟与继续修复验证

本轮目标：
- 把“一键安装失败后可以恢复/重试”从手写假快照，推进到真实 dry-run job 流程验证。
- 验证失败项会写入安装快照，下一次可以按失败项继续修复。
- 继续保持 `realInstallEnabled: false`，不执行真实下载或安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - `/api/env/install` 支持测试专用的 `simulateFailureIds`。
  - dry-run 安装队列遇到模拟失败项时，会进入 `failed` 状态。
  - 失败 job 会设置 `resumeState: "retryable"`，保留 `runId`、`snapshotPath`、失败环境项、国内/国外源尝试记录和恢复信息。
  - 即使某个模拟失败项在当前电脑已安装，也会强制进入安装队列，避免测试结果受开发机环境影响。
  - resume 任务不继承 `simulateFailureIds`，所以恢复时会正常完成。
- `scripts/verify-sidecar.js`：
  - 不再依赖手写假的失败快照。
  - 先创建一个 `codex` dry-run 安装 job，并通过 `simulateFailureIds: ["codex"]` 让它真实进入失败状态。
  - 验证失败快照已落盘。
  - 再调用 `/api/env/jobs/:runId/resume`，确认只恢复失败的 `codex`。
  - 验证恢复时仍会自动展开 `node -> npm -> codex` 依赖，但用户不需要手动选择这些依赖。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check scripts/verify-ui.js`
- `node --check scripts/verify-environment-gate.js`
- `node --check scripts/verify-desktop-shell.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node scripts/verify-sidecar.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- `node scripts/verify-desktop-shell.js`
- 验证结果：
  - `PASS sidecar dev API dry-run verified`
  - `PASS environment-first UI gate verified`
  - `PASS desktop shell contract verified`

子智能体只读审查结论：
- README、AGENTS、模块文档、前端 gate 和桌面壳默认入口都已对齐“环境检测 + 一键自动安装”为 P0。
- 风险仍在真实安装阶段：发布版不能依赖本地 fallback 模拟通过；启动工具、API 写入、配置恢复后续也要在 sidecar/后端层再校验环境状态。

当前验收边界：
- 已完成 dry-run 层面的失败、落盘、继续修复和依赖自动展开验证。
- 真实下载、hash 校验、真实安装命令、真实源失败切换仍未开启。
- 当前必须继续保持 `realInstallEnabled: false`，除非用户明确授权进入真实安装阶段。

### 2026-06-07：发布桌面壳禁止 fallback 模拟通过

本轮目标：
- 收紧环境通过规则，避免发布版桌面壳缺少 sidecar 时仍靠前端模拟结果进入登录/API/启动器。
- 保留浏览器预览原型的开发期模拟能力，方便继续看 UI 和流程。
- 不执行真实下载或安装。

完成内容：
- `src/app/desktop-bridge.js` 和 `frontend/dist/src/app/desktop-bridge.js`：
  - 给浏览器预览 fallback 明确增加 `devFallbackAllowed: true`。
  - 该标记只代表开发预览允许模拟环境流程。
- `app.go`：
  - Wails / WebView2 桌面 bootstrap 增加 `DevFallbackAllowed: false`。
  - reserved sidecar 配置也增加 `DevFallbackAllowed: false`。
  - 真实桌面壳没有 `sidecar.baseUrl` 时，不能把前端 fallback 当作环境通过证据。
- `src/app/app.js` 和 `frontend/dist/src/app/app.js`：
  - `canUseLocalInstallFallback()` 只在 `devFallbackAllowed` 明确为 true 时允许本地模拟。
  - 新增 `canFinalizeEnvironmentReady()`，Wails 桌面壳必须有 sidecar baseUrl 才能最终放行环境通过。
  - `finishEnvironmentReady()` 在 sidecar 缺失时会保持 `state.checked = false`，隐藏登录入口，并提示“桌面环境服务未启动”。
- 验证脚本：
  - `scripts/verify-ui.js` 检查 fallback 必须显式 dev-only。
  - `scripts/verify-environment-gate.js` 检查桌面 sidecar 缺失不能完成环境通过。
  - `scripts/verify-desktop-shell.js` 检查桌面 bootstrap 默认禁止开发 fallback 放行。
- 文档：
  - `README.md`、`AGENTS.md`、`docs/desktop-development-plan.md` 增加发布版不能靠 fallback 模拟通过的规则。

修改文件：
- `app.go`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `src/app/desktop-bridge.js`
- `frontend/dist/src/app/desktop-bridge.js`
- `scripts/verify-ui.js`
- `scripts/verify-environment-gate.js`
- `scripts/verify-desktop-shell.js`
- `README.md`
- `AGENTS.md`
- `docs/desktop-development-plan.md`
- `docs/development-progress.md`

验证结果：
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check src/app/desktop-bridge.js`
- `node --check frontend/dist/src/app/desktop-bridge.js`
- `node --check scripts/verify-ui.js`
- `node --check scripts/verify-environment-gate.js`
- `node --check scripts/verify-desktop-shell.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- `node scripts/verify-desktop-shell.js`
- `node scripts/verify-sidecar.js`
- 验证结果：
  - `PASS environment-first UI gate verified`
  - `PASS desktop shell contract verified`
  - `PASS sidecar dev API dry-run verified`

当前验收边界：
- 已完成发布版桌面壳“没有 sidecar 不能放行”的前端和静态契约约束。
- 仍未真实运行 Wails 窗口，因为本机找不到 Go / Wails CLI。
- 仍未生成发布版 `sidecars/env-sidecar.exe`。
- 真实下载安装仍关闭，继续保持 `realInstallEnabled: false`。

### 2026-06-07：桌面壳等待 sidecar health 后再注入 baseUrl

本轮目标：
- 防止 Wails 主程序只启动了 `env-sidecar.exe` 进程，但服务端口还没监听时就把 `baseUrl` 暴露给前端。
- 让前端拿到 `sidecar.baseUrl` 这件事更可信，后续环境检测和一键安装才能稳定调用 sidecar。
- 不执行真实下载或安装。

完成内容：
- `app.go`：
  - 新增 `waitForSidecarHealth(baseURL, healthPath, token)`。
  - 启动 sidecar 进程后，先轮询 `baseUrl + /health`。
  - health 请求会带 `X-AI-Toolbox-Token`。
  - health 通过后才设置 `config.Enabled = true`、`config.BaseURL = baseURL`、`Mode = "managed-env-sidecar"`。
  - health 超时或失败时，会 kill sidecar 进程，回到 reserved sidecar 配置，不向前端暴露不可用的 `baseUrl`。
- `scripts/verify-desktop-shell.js`：
  - 增加静态验证：桌面壳必须使用 HTTP health 检查。
  - 验证 health 请求带 token。
  - 验证 health 失败会 kill sidecar。
  - 验证 `baseUrl` 只能在 health 通过后注入。
- 文档：
  - `README.md`、`docs/desktop-development-plan.md`、`sidecars/README.md` 说明发布桌面壳必须等 `/health` 返回 `ok: true` 与 `manifestReady: true` 后才暴露 `sidecar.baseUrl`。

修改文件：
- `app.go`
- `scripts/verify-desktop-shell.js`
- `README.md`
- `docs/desktop-development-plan.md`
- `docs/development-progress.md`
- `sidecars/README.md`

验证结果：
- `node --check scripts/verify-desktop-shell.js`
- `node scripts/verify-desktop-shell.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- `node scripts/verify-sidecar.js`
- 验证结果：
  - `PASS desktop shell contract verified`
  - `PASS environment-first UI gate verified`
  - `PASS sidecar dev API dry-run verified`

当前验收边界：
- 已完成桌面壳 sidecar health 就绪等待的静态契约。
- 因本机仍无 Go / Wails CLI，尚未运行真实 Wails 窗口验证该 health 等待逻辑。
- 尚未生成发布版 `sidecars/env-sidecar.exe`。
- 真实下载安装仍关闭，继续保持 `realInstallEnabled: false`。

### 2026-06-07：环境检测增加整体 ready summary

本轮目标：
- 环境检测不能只返回 7 行状态，还要返回一个明确的整体结论，告诉前端“环境是否真正通过”。
- 前端放行登录/API/启动器时，优先使用 sidecar 的整体 `summary.ready`，而不是只靠 DOM 行状态推断。
- 继续保持 dry-run，不执行真实下载安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `summarizeCheckResults(results)`。
  - `/api/env/check` 返回 `summary`：
    - `total`
    - `passedCount`
    - `missingCount`
    - `repairCount`
    - `manualCount`
    - `failedCount`
    - `ready`
    - `blockingIds`
    - `blockingItems`
  - `summary.ready` 只有在所有环境项都通过且没有阻塞项时才为 `true`。
  - 环境检测日志会记录 `ready` 和 `failedCount`。
- `src/app/app.js` 和 `frontend/dist/src/app/app.js`：
  - 新增 `summarizeEnvRows()`，给浏览器开发 fallback 生成同形状 summary。
  - 新增 `isEnvSummaryReady()`。
  - 首次检测和安装后复检都优先根据 `payload.summary.ready` 决定是否放行登录。
  - 安装后复检 summary 未通过时，仍显示“安装后复检仍有缺失”，允许继续一键安装或导出诊断。
- 验证脚本：
  - `scripts/verify-sidecar.js` 验证 summary 函数和 `/api/env/check` 的 summary 字段。
  - `scripts/verify-ui.js` 验证前端放行判断使用 sidecar summary。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-ui.js`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check scripts/verify-sidecar.js`
- `node --check scripts/verify-ui.js`
- `node scripts/verify-sidecar.js`
- `node scripts/verify-ui.js`
- 验证结果：
  - `PASS sidecar dev API dry-run verified`
  - `PASS environment-first UI gate verified`

当前验收边界：
- 已完成 dry-run 环境检测整体 ready summary。
- 后续真实启动 Claude/Codex、API 写入、配置恢复也应该复用 sidecar/后端的环境 ready 结论，不能只信前端状态。
- 真实下载安装仍关闭，继续保持 `realInstallEnabled: false`。

### 2026-06-07：安装 job 写入安装后复检快照

本轮目标：
- “一键安装完成后自动重新检测”不能只发生在前端，还要在 sidecar job 快照里留下结构化证据。
- 后续诊断报告、失败恢复和真实安装阶段，可以直接看到某次安装后的复检结果。
- 继续保持 dry-run，不执行真实下载安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - job snapshot 新增 `completionCheck`。
  - dry-run 安装队列完成后会再次调用 `checkAll()`。
  - `completionCheck` 记录：
    - `checkedAt`
    - `manifestVersion`
    - `summary`
    - `results`
  - job event 新增 `completion-check` 事件，记录安装后复检是否 ready 以及阻塞项。
  - 修正完成竞态：只有复检快照写入后，job 才会进入 `completed`，避免前端轮询到 completed 但还看不到复检结果。
  - 没有缺失项、直接完成的 job 也会写入 `completionCheck`。
- `src/app/app.js` 和 `frontend/dist/src/app/app.js`：
  - `trackInstallJob()` 会先读取 `job.completionCheck.results` 更新环境行。
  - 前端仍会再调用 `/api/env/check` 做一次当前状态复检，保持界面和真实 sidecar 最新状态一致。
- 验证脚本：
  - `scripts/verify-sidecar.js` 验证 completed job 有 `completionCheck`、summary、results 和 `completion-check` 事件。
  - `scripts/verify-ui.js` 验证前端读取 `job.completionCheck?.results`。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-ui.js`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check scripts/verify-sidecar.js`
- `node --check scripts/verify-ui.js`
- `node scripts/verify-sidecar.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- `node scripts/verify-desktop-shell.js`
- 验证结果：
  - `PASS sidecar dev API dry-run verified`
  - `PASS environment-first UI gate verified`
  - `PASS desktop shell contract verified`

当前验收边界：
- 已完成 dry-run 安装 job 的安装后复检快照。
- 因 dry-run 不会真实改变电脑环境，`completionCheck.summary.ready` 可能仍为 false，这是当前阶段预期行为。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：新增一键安装 preflight 计划接口

本轮目标：
- 在创建安装 job 前，先让 sidecar 返回“将处理哪些环境项、依赖如何展开、国内/国外源是否就绪、真实安装还缺什么字段”。
- 给后续桌面 UI 的一键安装前确认、日志展示和真实执行器打基础。
- 保持 dry-run，不执行任何真实下载或安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildInstallPreflight()`。
  - 新增 `GET|POST /api/env/install/preflight` 和兼容路径 `/env/install/preflight`。
  - `GET` 默认预检全部环境项。
  - `POST` 支持传入 `ids`；例如只传 `codex` 时，会自动展开为 `node`、`npm`、`codex`。
  - 返回 `requestedTargetIds`、`expandedTargetIds`、`dependencyTargetIds`、`items`、`sourceAttempts`、`missingBeforeRealInstall`、`readiness` 和 summary。
- `scripts/verify-sidecar.js`：
  - 验证本地 `buildInstallPreflight()`。
  - 验证 `/api/env/install/preflight` 的 POST 和 GET。
  - 验证 codex 预检会自动加入 node/npm 依赖。
  - 验证国内源仍排第一，真实安装仍被缺失字段阻止。
- 文档：
  - `README.md`、`AGENTS.md`、`docs/ai-development-map.md`、`docs/desktop-development-plan.md` / `.txt` 记录 preflight 接口。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `README.md`
- `AGENTS.md`
- `docs/ai-development-map.md`
- `docs/ai-development-map.txt`
- `docs/desktop-development-plan.md`
- `docs/desktop-development-plan.txt`
- `docs/development-progress.md`

当前验收边界：
- 已完成一键安装前 dry-run 计划预检。
- 该接口不创建 job，不下载，不安装，不修改系统。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：新增真实安装 readiness gate 验证脚本

本轮目标：
- 在不执行任何真实下载或安装的前提下，把“真实安装仍未就绪”变成本地可验证的硬闸门。
- 防止后续 AI 或打包阶段误把 dry-run manifest 当成可发布真实安装清单。
- 让后续接手者一眼看到：当前必须继续阻止真实安装，直到 manifest 补齐安全字段且用户明确授权。

完成内容：
- 新增 `scripts/verify-real-install-readiness.js`：
  - 读取 `env/manifest.json`。
  - 调用 `validateManifestForRealInstall()`。
  - 验证 `realInstallEnabled === false`。
  - 验证 `readyForRealInstall === false`。
  - 验证依赖关系仍然有效。
  - 验证阻塞项包含缺失 `directUrl`、`checksum`、固定版本，以及 Claude Code / Codex 的 npm 包版本和完整性。
- 文档同步：
  - `README.md` / `README.txt` 加入该脚本。
  - `AGENTS.md` / `AGENTS.txt` 加入禁止规则和必跑验证说明。
  - `docs/ai-development-map.md` / `.txt`、`docs/desktop-development-plan.md` / `.txt` 加入该脚本作为真实安装前安全闸门。

修改文件：
- `scripts/verify-real-install-readiness.js`
- `README.md`
- `README.txt`
- `AGENTS.md`
- `AGENTS.txt`
- `docs/ai-development-map.md`
- `docs/ai-development-map.txt`
- `docs/desktop-development-plan.md`
- `docs/desktop-development-plan.txt`
- `docs/development-progress.md`

当前验收边界：
- 已完成真实安装 readiness gate 验证。
- 该脚本通过代表“真实安装仍被正确阻止”，不代表真实安装数据已补齐。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：首次进入环境页自动开始检测

本轮目标：
- 符合“用户双击打开软件后自动进入环境检测并扫描电脑”的产品流程。
- 不要求小白用户先点击“开始检测”才知道缺什么。
- 保留检测按钮作为后续重新检测入口。

完成内容：
- `src/app/app.js` 和 `frontend/dist/src/app/app.js`：
  - state 新增 `envAutoCheckStarted`，避免重复自动检测。
  - 新增 `scheduleInitialEnvironmentCheck()`。
  - 初始化进入环境页后延迟触发 `runCheck()`。
  - 只有当前仍停留在环境页且环境未通过时才自动检测。
- 验证脚本：
  - `scripts/verify-ui.js` 验证第一屏环境页会自动触发检测。
  - `scripts/verify-environment-gate.js` 验证自动检测逻辑存在，且仍遵守环境门禁。
- 文档：
  - `README.md`、`docs/desktop-development-plan.md` 明确第一屏进入后会自动开始第一次环境检测。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `scripts/verify-environment-gate.js`
- `README.md`
- `docs/desktop-development-plan.md`
- `docs/development-progress.md`

验证结果：
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check scripts/verify-ui.js`
- `node --check scripts/verify-environment-gate.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- `node scripts/verify-sidecar.js`
- `node scripts/verify-desktop-shell.js`
- 验证结果：
  - `PASS environment-first UI gate verified`
  - `PASS sidecar dev API dry-run verified`
  - `PASS desktop shell contract verified`

当前验收边界：
- 已完成前端层面的首次自动检测触发。
- 尚未在真实 Wails 窗口中做可视化验证，因为本机仍无 Go / Wails CLI。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：环境检测和一键安装前端防重入

本轮目标：
- 防止自动检测、重新检测、单项安装、一键安装被快速重复触发。
- 避免同一时间发出多个 `/api/env/check` 或多个 `/api/env/install` job。
- 保持小白用户的一键流程按顺序执行。

完成内容：
- `src/app/app.js` 和 `frontend/dist/src/app/app.js`：
  - state 新增 `envCheckRunning`。
  - state 新增 `envInstallRunning`。
  - `runCheck()` 开始时如果检测或安装正在运行，直接返回。
  - `repairEnvironment()` 开始时如果检测或安装正在运行，直接返回。
  - 检测期间禁用检测按钮。
  - 安装期间禁用一键安装按钮和重新检测按钮。
  - 使用 `finally` 统一恢复按钮状态，避免异常后按钮一直禁用。
- 验证脚本：
  - `scripts/verify-ui.js` 检查检测/安装防重入逻辑。
  - `scripts/verify-environment-gate.js` 检查环境主流程不能并发跑检测和安装。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `scripts/verify-environment-gate.js`
- `docs/development-progress.md`

验证结果：
- `node --check src/app/app.js`
- `node --check frontend/dist/src/app/app.js`
- `node --check scripts/verify-ui.js`
- `node --check scripts/verify-environment-gate.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- `node scripts/verify-sidecar.js`
- `node scripts/verify-desktop-shell.js`
- 验证结果：
  - `PASS environment-first UI gate verified`
  - `PASS sidecar dev API dry-run verified`
  - `PASS desktop shell contract verified`

当前验收边界：
- 已完成前端层面的检测/安装防重入。
- 后续真实安装执行器仍需要在 sidecar 层做 job 级互斥，防止多个真实安装进程同时修改环境。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：sidecar 安装 job 级互斥

本轮目标：
- 把“一键安装按顺序执行”的保护从前端推进到 sidecar。
- 防止重复请求创建多个安装 job。
- 为后续真实安装阶段做准备，避免多个安装进程同时修改用户电脑环境。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `activeInstallJobSnapshot(ctx)`。
  - `/api/env/install` 在已有 `queued` 或 `running` job 时返回 `409`。
  - `/api/env/jobs/:runId/resume` 在已有 `queued` 或 `running` job 时返回 `409`。
  - 409 响应会带上 `activeJob`，前端后续可以提示用户已有安装任务正在运行。
  - 已完成、失败、可恢复的 job 不会阻塞新的安装请求。
- `scripts/verify-sidecar.js`：
  - 验证一个安装 job 正在运行时，第二个安装请求会被拒绝。
  - 验证安装 job 正在运行时，继续修复请求会被拒绝。
  - 验证拒绝响应里包含当前 active job。
- `scripts/verify-ui.js`：
  - 增加 sidecar 安装 job 互斥能力的静态检查。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-ui.js`
- `docs/development-progress.md`

验证结果：
- `node --check sidecar-src/dev-sidecar.js`
- `node --check scripts/verify-sidecar.js`
- `node --check scripts/verify-ui.js`
- `node scripts/verify-sidecar.js`
- `node scripts/verify-ui.js`
- `node scripts/verify-environment-gate.js`
- `node scripts/verify-desktop-shell.js`
- 验证结果：
  - `PASS sidecar dev API dry-run verified`
  - `PASS environment-first UI gate verified`
  - `PASS desktop shell contract verified`

当前验收边界：
- 已完成 sidecar dry-run 安装 job 级互斥。
- 后续接真实安装执行器时，仍需要把互斥范围覆盖到真实下载、执行安装命令、PATH 修复和校验过程。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：前端接管正在运行的安装任务

本轮目标：
- 用户重复点击“一键安装”或“继续修复”时，前端不要把 sidecar 的 409 误报成“安装服务不可用”。
- 如果 sidecar 已经有安装任务在运行，前端直接接管 `activeJob`，继续显示当前安装进度。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - 新增 `readActiveJobConflict(response, fallbackMessage)`。
  - `/api/env/install` 返回 `409 + activeJob` 时，转成可追踪的 `payload.job`。
  - `/api/env/jobs/:runId/resume` 返回 `409 + activeJob` 时，同样转成可追踪的 `payload.job`。
  - `repairEnvironment()` 检测到已有安装任务时，提示“已有安装任务正在运行，继续显示当前安装进度”，然后调用 `trackInstallJob(payload.job)`。
  - `resumeLatestInstall()` 检测到已有安装任务时，也直接继续显示当前进度。
- `scripts/verify-ui.js`：
  - 增加前端识别 `response.status === 409`、`payload.activeJob` 的静态检查。
  - 增加重复安装/继续修复会继续追踪 `trackInstallJob(payload.job)` 的静态检查。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `docs/development-progress.md`

当前验收边界：
- 已完成前端对 sidecar active job 的接管。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：第一屏环境项改为 manifest 同源渲染

本轮目标：
- 让桌面第一屏环境检测列表真正跟 `env/manifest.json` 同源。
- 避免前端 HTML 写死一套环境项、sidecar 检测又读取另一套清单，后续新增或调整环境项时出现两套流程打架。

完成内容：
- `index.html` / `frontend/dist/index.html`：
  - 删除固定写死的 7 个 `data-check` 环境行。
  - 保留 `id="checkPanel"` 容器，环境行由 JS 动态渲染。
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - 新增 `requestEnvManifest()`，启动时请求 `/api/env/manifest`。
  - 新增 `loadEnvironmentManifest()`，先渲染开发 fallback，再用 sidecar manifest 替换成真实清单。
  - 新增 `normalizeEnvItems()`、`renderEnvChecks()`、`createCheckRow()`，按 manifest 的 `items/order/name/purpose` 生成第一屏环境行。
  - `applyEnvResults()` 如果发现检测结果里有新环境项，会自动重渲染环境行后再更新状态。
  - 自动首次检测在 `await loadEnvironmentManifest()` 之后触发，避免空列表检测。
- `scripts/verify-ui.js`：
  - 验证 HTML 只保留动态环境容器，不再硬编码 `data-check` 行。
  - 验证前端调用 `/api/env/manifest` 并用 `renderEnvChecks()` 生成环境行。
- `scripts/verify-environment-gate.js`：
  - 验证 manifest 环境行加载发生在自动首次检测之前。

修改文件：
- `index.html`
- `frontend/dist/index.html`
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `scripts/verify-environment-gate.js`
- `docs/development-progress.md`

当前验收边界：
- 第一屏环境项来源已对齐 manifest。
- 浏览器开发预览仍可用 fallback 先展示流程；Wails/WebView2 桌面壳仍必须依赖 sidecar 才能最终放行环境通过。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：环境状态文案对齐小白用户

本轮目标：
- 环境检测第一屏的状态文案必须符合用户能听懂的产品语言。
- 对齐验收标准：“已安装显示已安装，未安装显示未安装”。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - `passed` 显示为“已安装”。
  - `install` 显示为“未安装”。
  - `repair` 保持“需修复”。
  - `installed_verified` 和 `skipped` 也显示为“已安装”，避免小白看到“已跳过”误以为没处理。
  - `manual` 显示为“需要处理”，不把用户引向命令行或手动配置。
- `scripts/verify-ui.js`：
  - 增加环境状态文案检查。
  - 防止前端回退到“已通过 / 需安装 / 已跳过”等偏工程化文案。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `docs/development-progress.md`

当前验收边界：
- 已完成前端展示文案对齐。
- sidecar 内部状态名仍保留 `passed/install/repair` 等英文状态，避免影响安装队列和恢复逻辑。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：安装失败后立即显示继续修复入口

本轮目标：
- 对齐验收标准“安装失败可以恢复或重试”。
- 用户的一键安装失败后，前端不能只提示失败，还要马上刷新最近安装任务，让“继续修复”入口可见。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - `repairEnvironment()` 的 `installFailed` 分支新增 `await refreshLatestInstallRun()`。
  - 失败后保留“一键安装”按钮。
  - 失败后提示“安装未完成，可点击继续修复或重新检测”。
  - 最近任务面板会读取 sidecar `install-runs/<runId>.json` 快照，展示可继续修复项。
- `scripts/verify-ui.js`：
  - 增加检查：安装失败分支必须刷新最近任务并提示继续修复/重新检测。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `docs/development-progress.md`

当前验收边界：
- 已完成前端失败恢复入口刷新。
- sidecar dry-run 已有失败快照和 resume API；真实安装失败恢复仍需在真实执行器接入后继续验证。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：桌面壳环境清单失败时禁止误用 fallback

本轮目标：
- 发布桌面壳必须依赖 sidecar 读取真实 `env/manifest.json`。
- 浏览器开发预览可以用 fallback 展示流程，但 Wails/WebView2 桌面壳不能在 sidecar/manifest 失败时悄悄走模拟流程。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - state 新增 `envManifestLoadFailed`。
  - `loadEnvironmentManifest()` 只有在 `canUseLocalInstallFallback()` 为 true 时，才允许 fallback 环境清单作为开发预览展示。
  - 桌面壳无法读取 `/api/env/manifest` 时：
    - `state.envManifestLoadFailed = true`
    - `globalStatus` 显示“环境服务未启动”
    - toast 提示“桌面环境服务未启动，无法读取环境清单”
  - `scheduleInitialEnvironmentCheck()` 增加 `!state.envManifestLoadFailed` 条件，避免 sidecar/manifest 失败后继续自动检测。
- `scripts/verify-ui.js`：
  - 验证桌面 manifest 失败时有明确提示。
  - 验证自动检测需要检查 `!state.envManifestLoadFailed`。
- `scripts/verify-environment-gate.js`：
  - 验证 manifest 加载失败会阻止自动检测。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `scripts/verify-environment-gate.js`
- `docs/development-progress.md`

当前验收边界：
- 已完成前端对 sidecar manifest 失败的桌面边界控制。
- 仍需真实 Wails 窗口和发布版 `env-sidecar.exe` 来验证实际启动链路。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：manifest 失败后手动检测/安装也必须拦截

本轮目标：
- 上一轮已经阻止 manifest 加载失败后的自动检测。
- 本轮补齐手动入口：用户点击“开始检测”或“一键安装”时，也不能绕过 sidecar/manifest 失败边界。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - 新增 `ensureEnvironmentManifestLoaded()`。
  - 如果 `state.envManifestLoadFailed` 为 true：
    - `globalStatus` 显示“环境服务未启动”
    - toast 提示“桌面环境服务未启动，无法检测或一键安装”
    - 返回 false
  - `runCheck()` 开头调用 `ensureEnvironmentManifestLoaded()`。
  - `repairEnvironment()` 开头调用 `ensureEnvironmentManifestLoaded()`。
- `scripts/verify-ui.js`：
  - 验证 manifest 失败会阻止手动检测和一键安装。
- `scripts/verify-environment-gate.js`：
  - 验证 `runCheck()` 和 `repairEnvironment()` 的函数体内都有 manifest 加载失败拦截。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `scripts/verify-environment-gate.js`
- `docs/development-progress.md`

当前验收边界：
- 自动检测、手动检测、一键安装入口都不能在桌面 manifest 失败后继续误走流程。
- 浏览器开发预览仍可在 `devFallbackAllowed` 下用 fallback 展示流程。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：WebView2 注册表检测补强

本轮目标：
- WebView2 是桌面壳能否显示 UI 的关键环境项，检测不能只靠宽泛搜索。
- 提前补强 sidecar 对 Windows WebView2 Runtime 的注册表检测路径，为真实桌面首启检测做准备。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `webView2RegistryQueries()`。
  - WebView2 检测现在覆盖固定 Runtime GUID：`{F1E7D36B-991A-4358-88B1-5B6EBEC8A3F1}`。
  - 查询范围覆盖：
    - `HKCU\Software\Microsoft\EdgeUpdate`
    - `HKLM\Software\Microsoft\EdgeUpdate`
    - `HKLM\Software\WOW6432Node\Microsoft\EdgeUpdate`
    - `Clients\<RuntimeGuid>`
    - `ClientState\<RuntimeGuid>`
  - 保留原有按 `WebView2` 关键字搜索的兜底查询。
- `scripts/verify-sidecar.js`：
  - 验证 WebView2 检测计划包含 Runtime GUID。
  - 验证 HKCU/HKLM/WOW6432Node、Clients、ClientState 都被覆盖。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `docs/development-progress.md`

当前验收边界：
- 已增强 WebView2 dry-run/检测规划层的注册表覆盖。
- 尚未在真实 Windows 发布桌面壳中验证 WebView2 检测结果。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：命令型检测支持多命令 fallback

本轮目标：
- 真实 Windows 用户环境里，同一个软件可能有多个可用入口。
- 不能只因为第一条命令不可用，就马上把环境判为未安装。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `commandsForItem(item)`。
  - `checkOne()` 支持读取 `detect.commands` 数组。
  - 命令型检测会按顺序尝试多条命令，任意一条成功就继续做版本识别和最低版本校验。
  - 如果全部失败，再按最后一次失败结果判断 `install` 或 `repair`。
- `env/manifest.json`：
  - Python 检测新增 fallback：
    - `python --version`
    - `py -3 --version`
  - 保留 `detect.command` 作为兼容字段。
- `scripts/verify-sidecar.js`：
  - 验证 `commandsForItem()` 能拆分多命令。
  - 验证 Python manifest 包含 `py -3 --version`。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `env/manifest.json`
- `scripts/verify-sidecar.js`
- `docs/development-progress.md`

当前验收边界：
- 已完成 dry-run sidecar 的多命令检测支持。
- 后续真实 Windows 桌面验证时，需要观察 Python Launcher 场景是否能正确识别。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：Windows `.cmd` shim 检测路径加测试保护

本轮目标：
- npm、Claude Code、Codex 等全局命令在 Windows 上经常是 `.cmd` shim。
- sidecar 检测这些命令时，必须能解析 `.cmd/.bat`，并通过 `cmd.exe /d /s /c` 非交互执行。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 导出 `resolveWindowsCommand()`。
  - 导出 `buildSpawnInvocation()`。
  - 继续保持检测命令使用 `shell: false`，`.cmd/.bat` 由显式 `cmd.exe` 包装。
- `scripts/verify-sidecar.js`：
  - 临时创建 `npm.cmd` shim。
  - 模拟 `process.platform = "win32"`、`PATH`、`PATHEXT`、`ComSpec`。
  - 验证 `resolveWindowsCommand("npm")` 能解析到 `npm.cmd`。
  - 验证 `buildSpawnInvocation("npm", ["--version"])` 会走 `cmd.exe /d /s /c`，并包含 shim 路径和参数。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `docs/development-progress.md`

当前验收边界：
- 已为 Windows `.cmd` 检测路径加测试保护。
- 尚未在真实 Windows 发布桌面壳中验证 npm/Claude/Codex 的实际命令检测。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：检测超时改为 manifest 驱动

本轮目标：
- `env/manifest.json` 已定义全局 `defaults.detectTimeoutMs` 和每个环境项的 `detect.timeoutMs`。
- sidecar 检测应该真正使用这些配置，避免写了清单但执行层仍用固定默认值。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `detectTimeoutForItem(item, defaults)`。
  - 命令检测 `checkOne()` 调用 `runCommand()` 时传入 manifest 检测超时。
  - WebView2 注册表检测 `detectRegistryItem()` 调用 `runCommand()` 时也使用 manifest 检测超时。
  - `checkAll()` 调用 `checkOne(item, manifest.defaults || {})`，让全局默认检测超时参与执行。
  - 超时优先级：
    - `item.detect.timeoutMs`
    - `manifest.defaults.detectTimeoutMs`
    - 安全默认 `12000`
- `scripts/verify-sidecar.js`：
  - 验证 item 级检测超时优先。
  - 验证 manifest 默认检测超时可兜底。
  - 验证非法超时值会回到安全默认值。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `docs/development-progress.md`

当前验收边界：
- 已完成 dry-run sidecar 检测超时清单化。
- 真实 Windows 桌面验证时还需要观察慢命令、卡住命令和注册表查询超时表现。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：环境通过后明确进入账户登录流程

本轮目标：
- 对齐核心流程“环境全部通过后，才允许进入登录页”。
- 环境通过后不只是开放后续页面和弹出登录，还要让主界面进入账户/登录上下文。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - `finishEnvironmentReady()` 在环境通过后设置 `state.pendingView = "account"`。
  - 延迟 650ms 后先 `setView("account")`，再 `openLogin("account")`。
  - 这样用户看到的是账户中心/登录流程，而不是仍停在环境检测页上弹窗。
- `scripts/verify-ui.js`：
  - 验证环境 ready 后必须进入 account login flow。
- `scripts/verify-environment-gate.js`：
  - 验证 `finishEnvironmentReady()` 包含 `state.pendingView = "account"`、`setView("account")`、`openLogin("account")`。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `scripts/verify-ui.js`
- `scripts/verify-environment-gate.js`
- `docs/development-progress.md`

当前验收边界：
- 已完成前端环境通过后的登录流程跳转。
- 登录后 API 线路、启动器、余额用量仍属于 P1 后续功能。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：dry-run 安装项增加结构化校验结果

本轮目标：
- 对齐核心流程“每安装完一项，立即校验是否安装成功”。
- 不只依赖 `verifying / installed_verified` 状态文字，而是在安装任务数据里保存机器可读的校验结果。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `verifyResult` 数据结构。
  - 已安装跳过项记录 `mode: "precheck-skip"`、`ok: true`。
  - dry-run 安装完成项记录 `mode: "dry-run"`、`ok: true`。
  - dry-run 模拟失败项记录 `mode: "dry-run"`、`ok: false`。
  - 校验事件也携带对应 `verifyResult`，方便后续 UI、诊断报告和继续修复读取。
- `scripts/verify-sidecar.js`：
  - 验证 completed job 的每个 item 都有结构化 `verifyResult`。
  - 验证 `installed_verified` 项是 dry-run 校验通过。
  - 验证 `skipped` 项是预检通过后跳过。
  - 验证模拟失败项会保存 dry-run 校验失败结果。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `docs/development-progress.md`

当前验收边界：
- 已完成 dry-run 阶段的逐项校验证据链。
- 真实安装执行器还未接入，发布版需要把 `verifyResult` 从 dry-run 校验替换为真实命令/注册表/文件校验结果。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：环境页展示逐项校验结果

本轮目标：
- 把 sidecar 的 `verifyResult` 接到环境检测 UI。
- 让小白用户在“一键安装”过程中不仅看到“安装中/已安装”，还能看到“预检已确认/校验通过/校验未通过”。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - 环境行新增 `check-verify` 校验说明区域。
  - `setCheckRowState()` 支持传入 `verifyResult`。
  - `mergeJobResults()` 和 `applyEnvResults()` 会把 sidecar 返回的校验结果同步到对应环境行。
  - 安装日志事件如果带有 `verifyResult`，会追加“校验结果：...”说明。
  - `precheck-skip` 显示为“预检已确认：电脑里已经有这一项”。
  - dry-run 通过显示为“开发版校验通过：真实安装前还会再校验一次”。
  - dry-run 失败显示为“开发版校验未通过，可继续修复”或 sidecar 返回的失败说明。
- `src/styles/app.css` / `frontend/dist/src/styles/app.css`：
  - 新增环境行校验说明样式。
  - 新增安装日志校验成功/失败色彩提示。
- `scripts/verify-ui.js`：
  - 验证源码和桌面 dist 都保留校验结果文案、环境行容器、日志渲染和样式。

修改文件：
- `src/app/app.js`
- `frontend/dist/src/app/app.js`
- `src/styles/app.css`
- `frontend/dist/src/styles/app.css`
- `scripts/verify-ui.js`
- `docs/development-progress.md`

当前验收边界：
- 已把 dry-run 逐项校验结果展示到环境页和安装日志。
- 当前浏览器静态预览仍使用开发 fallback；真实桌面壳里的 sidecar 轮询展示还需要后续 Wails/发布包联调。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：开发版 sidecar 增加独立进程启动入口

本轮目标：
- Wails 桌面壳已经会查找并启动 `sidecars/env-sidecar.exe`。
- 当前 Node sidecar 原型也需要具备“作为独立进程启动”的形态，后续才方便打包成发布版 sidecar。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `startDevSidecarFromCli()`。
  - 当文件被 `node sidecar-src/dev-sidecar.js` 直接启动时，会创建本地 HTTP sidecar 服务。
  - 启动时读取 `HOST`、`PORT`、`AI_TOOLBOX_SIDECAR_TOKEN`、`AI_TOOLBOX_RUNTIME_DIR`。
  - 启动后输出一行 JSON，包含 `baseUrl`、`runtimeDir`、`tokenRequired` 和 `realInstallEnabled: false`。
  - 启动和关闭都会写入 runtime 日志。
  - 继续导出 `createDevSidecar()`，不影响测试脚本按模块方式调用。
- `scripts/verify-sidecar.js`：
  - 新增子进程级验证。
  - 真实启动 `node sidecar-src/dev-sidecar.js`。
  - 验证 `/health` 可访问。
  - 验证 token 私有接口可访问。
  - 验证 runtime 目录写入 `app.log`。
- `scripts/verify-desktop-shell.js`：
  - 验证开发版 sidecar 存在 CLI 启动入口。
  - 验证 sidecar README 记录开发期独立启动命令。
- `sidecars/README.md`：
  - 补充开发期独立启动方式。
  - 继续强调当前不是最终发布 exe，真实安装仍关闭。

修改文件：
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-desktop-shell.js`
- `sidecars/README.md`
- `docs/development-progress.md`

当前验收边界：
- 已完成开发版 sidecar 进程化入口。
- 尚未生成真正的 `sidecars/env-sidecar.exe`。
- 尚未用真实 Wails 桌面窗口验证主程序启动 sidecar 并注入 `baseUrl/token/runtimeDir`。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：Wails 桌面壳支持开发期 Node sidecar 联调

本轮目标：
- 缩短“桌面壳 → sidecar → 环境页”的联调距离。
- 在发布版 `sidecars/env-sidecar.exe` 尚未生成前，开发环境也能让 Wails 壳尝试启动 `sidecar-src/dev-sidecar.js`。

完成内容：
- `app.go`：
  - 新增 `SidecarLaunchSpec`。
  - `startSidecarIfAvailable()` 改为先解析 launch spec，再统一启动 sidecar。
  - `resolveSidecarLaunchSpec()` 仍优先使用发布路径 `sidecars/env-sidecar.exe`。
  - 如果没有发布 exe，则查找 `sidecar-src/dev-sidecar.js`。
  - 找到开发脚本后，通过 `exec.LookPath("node")` 查找本机 Node。
  - 开发期 Node sidecar 启动模式标记为 `managed-dev-node-sidecar`。
  - 发布 exe 启动模式仍为 `managed-env-sidecar`。
  - health 检查、token 注入、runtimeDir 注入、失败 kill、成功后才暴露 `baseUrl` 的规则保持不变。
- `scripts/verify-desktop-shell.js`：
  - 验证桌面壳有 `SidecarLaunchSpec`。
  - 验证优先发布 exe。
  - 验证开发期支持 `sidecar-src/dev-sidecar.js` + `node`。
  - 验证发布/开发两种 sidecar mode。
- `sidecars/README.md`：
  - 补充开发期没有 `env-sidecar.exe` 时，Wails 可尝试启动 Node sidecar。
  - 明确这只用于开发联调，不代表发布路线，也不能绕过环境检测门禁。

修改文件：
- `app.go`
- `scripts/verify-desktop-shell.js`
- `sidecars/README.md`
- `docs/development-progress.md`

当前验收边界：
- 已完成桌面壳开发期 Node sidecar 启动契约。
- 本机没有 Go / Wails / gofmt，尚未运行真实 Wails 桌面窗口，也未执行 Go 编译。
- 尚未生成发布版 `sidecars/env-sidecar.exe`。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：入口文档改为 dev-sidecar 优先，降级 server.js

本轮目标：
- 防止后续 AI 看到 README 后继续按旧网页原型 / `server.js` 路线扩展环境能力。
- 明确当前 canonical 开发 sidecar 是 `sidecar-src/dev-sidecar.js`。

完成内容：
- `README.md` / `README.txt`：
  - 本地开发运行方式改为 `node sidecar-src/dev-sidecar.js`。
  - 说明 `server.js` 只保留为旧兼容包装，不再作为主 sidecar 或主架构入口。
  - 补充 Wails 开发期没有 `env-sidecar.exe` 时，可尝试启动 Node sidecar，模式为 `managed-dev-node-sidecar`。
- `docs/desktop-development-plan.md` / `docs/desktop-development-plan.txt`：
  - Sidecar 开发期路线从“Node server.js 思路”改为 `sidecar-src/dev-sidecar.js`。
  - 明确 `server.js` 只是旧兼容预览包装，不再作为 canonical sidecar。
- `scripts/verify-desktop-shell.js`：
  - 验证 README / README.txt 指向 `node sidecar-src/dev-sidecar.js`。
  - 验证 README / README.txt 不再把 `node server.js` 当主启动命令。
  - 验证桌面开发计划把 `server.js` 降级为旧兼容。

修改文件：
- `README.md`
- `README.txt`
- `docs/desktop-development-plan.md`
- `docs/desktop-development-plan.txt`
- `scripts/verify-desktop-shell.js`
- `docs/development-progress.md`

当前验收边界：
- 已收紧入口文档，后续开发应围绕 Wails + sidecar-src/dev-sidecar.js + env/manifest.json。
- `server.js` 仍可作为兼容包装存在，但不应继续承载新环境能力。
- 本机没有 Go / Wails / gofmt，尚未运行真实 Wails 桌面窗口。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：新增桌面发布布局前置检查

本轮目标：
- 防止未来打包 Windows 桌面软件时漏带 `frontend/dist`、`env/manifest.json`、sidecar 目录或 Wails 嵌入配置。
- 在发布版 `sidecars/env-sidecar.exe` 尚未生成时，验证脚本要明确提示缺失，而不是误判发布包完成。

完成内容：
- 新增 `scripts/verify-release-layout.js`：
  - 验证 `main.go`、`app.go`、`wails.json` 存在。
  - 验证 `frontend/dist/index.html`、桌面 JS、desktop bridge、CSS 存在。
  - 验证 `env/manifest.json` 存在且仍是 7 个 P0 环境项。
  - 验证 manifest 仍是 `realInstallEnabled: false`、国内源优先、国外源兜底。
  - 验证 `sidecar-src/dev-sidecar.js` 和 `sidecars/README.md` 存在。
  - 验证 Wails 嵌入 `frontend/dist`，开发 URL 指向 `frontend/dist/index.html`。
  - 验证桌面壳能查找发布版 `sidecars/env-sidecar.exe`，也能开发期查找 `sidecar-src/dev-sidecar.js`。
  - 如果 `sidecars/env-sidecar.exe` 缺失，输出 `INFO release artifact not built yet`。
- `README.md` / `AGENTS.md` / `docs/desktop-development-plan.md` / `.txt`：
  - 将 `node scripts/verify-release-layout.js` 加入必跑验证。
  - 说明该脚本检查发布前置布局，不代表发布包已完成。
- `scripts/verify-desktop-shell.js`：
  - 验证 release layout 脚本存在。
  - 验证桌面开发计划包含 release layout 检查。

修改文件：
- `scripts/verify-release-layout.js`
- `scripts/verify-desktop-shell.js`
- `README.md`
- `AGENTS.md`
- `docs/desktop-development-plan.md`
- `docs/desktop-development-plan.txt`
- `docs/development-progress.md`

当前验收边界：
- 已完成发布前置布局检查。
- 尚未生成发布版 `sidecars/env-sidecar.exe`，脚本会以 INFO 提示。
- 本机没有 Go / Wails / gofmt，尚未运行真实 Wails 桌面窗口或生成安装包。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：桌面壳向 sidecar 显式注入 manifest 路径

本轮目标：
- 减少发布后 sidecar 靠相对路径猜 `env/manifest.json` 的风险。
- 让 Wails 桌面壳和 sidecar 明确共享同一份环境清单路径。

完成内容：
- `app.go`：
  - `SidecarLaunchSpec` 新增 `AppRoot`。
  - 发布版 sidecar 的 `AppRoot` 为应用根目录；如果 sidecar 位于 `sidecars/env-sidecar.exe`，则回到 `sidecars` 的上一级。
  - 开发期 Node sidecar 的 `AppRoot` 为项目根目录。
  - 启动 sidecar 时新增环境变量：
    - `AI_TOOLBOX_APP_ROOT`
    - `AI_TOOLBOX_MANIFEST_PATH`
  - `AI_TOOLBOX_MANIFEST_PATH` 固定指向 `AppRoot/env/manifest.json`。
- `sidecar-src/dev-sidecar.js`：
  - `createDevSidecar()` 优先读取 `AI_TOOLBOX_APP_ROOT` 作为 app root。
  - `createDevSidecar()` 优先读取 `AI_TOOLBOX_MANIFEST_PATH` 作为 manifest 路径。
  - CLI 启动 JSON 和启动日志增加 `manifestPath`。
- `scripts/verify-sidecar.js`：
  - 子进程启动 sidecar 时传入 `AI_TOOLBOX_APP_ROOT` 和 `AI_TOOLBOX_MANIFEST_PATH`。
  - 验证启动输出中的 `manifestPath` 与显式传入路径一致。
  - 验证 CLI sidecar 可以从显式路径读取 7 个 manifest 环境项。
- `scripts/verify-desktop-shell.js` / `scripts/verify-release-layout.js`：
  - 验证 Wails 启动 sidecar 时注入 app root 和 manifest path。
  - 验证 sidecar 文档记录两个新环境变量。
- `README.md` / `sidecars/README.md`：
  - 本地开发启动示例新增 `AI_TOOLBOX_APP_ROOT` 和 `AI_TOOLBOX_MANIFEST_PATH`。

修改文件：
- `app.go`
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-desktop-shell.js`
- `scripts/verify-release-layout.js`
- `README.md`
- `sidecars/README.md`
- `docs/development-progress.md`

当前验收边界：
- 已完成 sidecar manifest 路径显式注入契约。
- 已修正发布布局下的 AppRoot：`sidecars/env-sidecar.exe` 不再把 `sidecars/` 当成应用根目录，避免 manifest 路径变成 `sidecars/env/manifest.json`。
- 尚未用真实 Wails 桌面窗口验证该环境变量链路。
- 尚未生成发布版 `sidecars/env-sidecar.exe`。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：sidecar health 升级为 manifest-ready 硬门槛

本轮目标：
- 防止桌面壳只因为 sidecar 端口可访问，就把 `sidecar.baseUrl` 暴露给前端。
- 确保进入真实环境检测前，sidecar 已经能读取同源 `env/manifest.json`。
- 同步入口文档，避免后续 AI 把“health 通过”误解成“端口活着即可”。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 manifest-aware health 处理。
  - `/health` 成功时返回 `ok: true`、`manifestReady: true`、`manifestPath`、`manifestVersion` 和 `manifestItemCount`。
  - manifest 不可读时返回 503，并返回 `ok: false`、`manifestReady: false` 和可读错误。
- `app.go`：
  - 新增 `SidecarHealthResponse`。
  - `waitForSidecarHealth()` 会解码 JSON，只接受 `health.OK && health.ManifestReady`。
  - sidecar 端口可访问但 manifest 未就绪时，会 kill 进程并保留 reserved sidecar 配置，不向前端暴露 `baseUrl`。
  - 修正发布版 `sidecars/env-sidecar.exe` 的 AppRoot 解析：manifest 仍固定读取应用根目录下的 `env/manifest.json`，不会误读 `sidecars/env/manifest.json`。
- 文档：
  - `README.md`、`sidecars/README.md`、`AGENTS.md`、`docs/desktop-development-plan.md`、`docs/ai-development-map.md`、`docs/modules/env-checker.md`、`docs/development-progress.md` 都明确：桌面壳必须等 `/health` 返回 `ok: true` 与 `manifestReady: true` 后才允许注入 `baseUrl`。
  - 清理了入口文档中“后续新增桌面壳 / 新建 manifest / 新建 sidecar 开发接口”等过期任务表述，改成当前真实状态和下一步缺口。

修改文件：
- `app.go`
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-sidecar.js`
- `scripts/verify-desktop-shell.js`
- `scripts/verify-release-layout.js`
- `AGENTS.md`
- `AGENTS.txt`
- `sidecars/README.md`
- `docs/desktop-development-plan.md`
- `docs/desktop-development-plan.txt`
- `docs/ai-development-map.md`
- `docs/ai-development-map.txt`
- `docs/modules/env-checker.md`
- `docs/development-progress.md`

当前验收边界：
- 已完成 manifest-ready health 契约和文档同步。
- 已完成发布版 sidecar AppRoot 解析修正，确保同源 `env/manifest.json` 仍来自应用根目录。
- 尚未用真实 Wails 桌面窗口验证 sidecar 启动和 `baseUrl/token/runtimeDir` 注入。
- 尚未生成发布版 `sidecars/env-sidecar.exe`。
- 真实安装仍未开启，继续保持 `realInstallEnabled: false`。

### 2026-06-07：前端一键安装接入 preflight 计划展示

本轮目标：
- 让“一键安装”更接近真实桌面安装员流程：用户点一个按钮，软件先自己确认缺失项、依赖顺序、国内源优先和国外源兜底计划。
- 不增加用户选择，不暴露源、版本、路径或命令参数给小白用户。
- 保持真实下载和真实安装关闭，只推进 dry-run / preflight / UI / 验证流程。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - 新增 `requestEnvInstallPreflight()`，调用 `/api/env/install/preflight`。
  - 新增 `renderInstallPreflight()`，把预检结果写入现有安装面板和安装日志。
  - `repairEnvironment()` 现在会先 preflight，再创建 `/api/env/install` dry-run job。
  - 预检失败且安装 job 尚未开始时，会恢复环境行原状态，避免界面一直停在“安装中”。
- `scripts/verify-ui.js`：
  - 新增静态检查，要求前端先调用 `requestEnvInstallPreflight(ids)`，再调用 `requestEnvRepair(ids)` 创建安装 job。
- 文档：
  - `README.md` / `README.txt`、`AGENTS.md`、`docs/ai-development-map.md` / `.txt`、`docs/development-progress.md` / `.txt` 已记录：preflight 已接入前端一键安装按钮，不只是 sidecar 接口。

已验证：
- `node --check src\app\app.js`
- `node --check frontend\dist\src\app\app.js`
- `node --check scripts\verify-ui.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-environment-gate.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-release-layout.js`
- `src/app/app.js` 与 `frontend/dist/src/app/app.js` 哈希一致；`src/styles/app.css` 与 `frontend/dist/src/styles/app.css` 哈希一致。

当前验收边界：
- 前端一键安装已能在 dry-run job 前展示自动预检计划。
- 真实安装仍被 `realInstallEnabled: false` 和 readiness gate 阻止。
- 当前机器仍没有 `go` / `wails`，尚未运行真实 Wails 桌面窗口。
- 仍未生成发布版 `sidecars/env-sidecar.exe`。

### 2026-06-07：一键安装面板新增环境项结果列表

本轮目标：
- 让小白用户在一键安装过程中不用读完整日志，也能看懂每个环境项当前到哪一步。
- 把“当前正在安装哪一项、用了哪个源、校验是否通过”放进结构化结果列表。
- 保持单按钮流程，不增加任何源、版本、路径或命令选择。

完成内容：
- `index.html` / `frontend/dist/index.html`：
  - 在安装面板中新增 `installResultList` 容器。
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - 新增 `renderInstallResultList()`，把 preflight items 和 job results/items 渲染成环境项结果列表。
  - 结果行显示环境项名称、安装源、当前状态和校验/详情文案。
  - `renderInstallPreflight()` 和 `updateInstallPanel()` 都会刷新结果列表。
- `src/styles/app.css` / `frontend/dist/src/styles/app.css`：
  - 新增紧凑的结果列表样式，区分进行中、完成和失败。
- `scripts/verify-ui.js`：
  - 新增 HTML / JS / CSS 检查，确保结果列表不会被删回纯日志。
- 文档：
  - README、AGENTS、路线图和本日志已记录安装结果列表是环境页能力的一部分。

已验证：
- `node --check src\app\app.js`
- `node --check frontend\dist\src\app\app.js`
- `node --check scripts\verify-ui.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-environment-gate.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-release-layout.js`

当前验收边界：
- 已完成 dry-run / preflight 下的安装结果列表。
- 真实安装仍未开启，`realInstallEnabled: false` 保持不变。
- 当前机器仍没有 `go` / `wails`，未运行真实 Wails 桌面窗口。
- 仍未生成发布版 `sidecars/env-sidecar.exe`。

### 2026-06-07：失败恢复项同步到安装结果列表

本轮目标：
- 一键安装失败、上次任务未完成或复检未通过时，用户能在安装面板直接看到哪些项可以继续修复。
- 已成功项不重复处理，失败/未完成项才进入继续修复提示。
- 不改变真实安装开关，不新增用户选择。

完成内容：
- `src/app/app.js` / `frontend/dist/src/app/app.js`：
  - 新增 `renderResumeResultList()`。
  - `renderLatestInstallRun()` 在存在可继续修复项时，会同步刷新安装面板标题、进度和结果列表。
  - 继续修复完成后根据当前环境行状态决定是否隐藏“一键安装”按钮。
- `scripts/verify-ui.js`：
  - 新增检查：前端必须把最近失败/未完成任务同步到安装结果列表。
- 文档：
  - README、AGENTS、路线图和本日志已记录：失败或未完成任务会直接显示可继续修复项。

已验证：
- `node --check src\app\app.js`
- `node --check frontend\dist\src\app\app.js`
- `node --check scripts\verify-ui.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-environment-gate.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-release-layout.js`
- `Invoke-WebRequest http://127.0.0.1:18777/index.html` 返回 200。
- `index.html` / `frontend/dist/index.html`、`src/app/app.js` / `frontend/dist/src/app/app.js`、`src/styles/app.css` / `frontend/dist/src/styles/app.css` 哈希一致。

未验证项：
- in-app Browser 访问 `http://127.0.0.1:18777/index.html` 被浏览器企业网络策略拦截；已停止浏览器冒烟，不绕过该策略。

当前验收边界：
- 已完成 dry-run 失败恢复入口和结果列表同步。
- 真实安装仍未开启，`realInstallEnabled: false` 保持不变。
- 当前机器仍没有 `go` / `wails`，未运行真实 Wails 桌面窗口。
- 仍未生成发布版 `sidecars/env-sidecar.exe`。

### 2026-06-07：新增桌面工具链检查脚本

本轮目标：
- 让后续开发者或 AI 能一眼判断当前机器是否能进入真实 Wails 桌面运行阶段。
- 只检查 Go / gofmt / Wails CLI / Node / release sidecar 状态，不安装任何软件。
- 缺 Go/Wails 时输出 INFO，不把真实桌面运行误判为完成。

完成内容：
- 新增 `scripts/verify-desktop-toolchain.js`：
  - 检查 `go version`。
  - 检查 `gofmt` 是否在 PATH。
  - 检查 `wails version`。
  - 检查 `node --version`。
  - 检查 `sidecars/env-sidecar.exe` 是否已生成。
  - 工具链缺失时保持退出码 0，只输出 INFO，方便和静态验证一起运行。
- 文档：
  - `README.md` / `README.txt`、`AGENTS.md` / `.txt`、`docs/ai-development-map.md` / `.txt`、`docs/desktop-development-plan.md` / `.txt`、`docs/development-progress.md` / `.txt` 已记录该脚本和当前边界。

已验证：
- `node --check scripts\verify-desktop-toolchain.js`
- `node scripts\verify-desktop-toolchain.js`

当前输出：
- `INFO Go: not found in PATH`
- `INFO gofmt: not found in PATH`
- `INFO Wails CLI: not found in PATH`
- `PASS Node.js: v26.2.0`
- `INFO release sidecar: sidecars/env-sidecar.exe not built yet`
- `INFO desktop toolchain not ready for Wails run/build; keep using static desktop contract checks until Go/Wails are installed`

当前验收边界：
- 已能明确区分“桌面壳代码契约通过”和“真实 Wails 工具链可运行”。
- 当前机器仍未具备真实 Wails 运行条件。
- 未执行任何下载安装。

### 2026-06-07：新增桌面运行准备报告

本轮目标：
- 让接手者不用翻长文档，也能直接看到当前是否可以运行真实 Wails 桌面窗口。
- 把工具链、sidecar、manifest、真实安装阻塞项和下一步动作写成结构化 JSON。
- 只读本机状态，不访问网络，不安装任何软件。

完成内容：
- 新增 `scripts/write-desktop-readiness-report.js`：
  - 输出 `runtime/desktop-readiness/desktop-readiness.json`。
  - 记录 `desktopRunReady`、`devSidecarReady`、`releaseSidecarReady`、`realInstallReady`。
  - 记录 Go / gofmt / Wails CLI / Node 命令状态。
  - 记录 `frontend/dist`、`env/manifest.json`、`sidecar-src/dev-sidecar.js`、`sidecars/env-sidecar.exe` 等关键文件状态。
  - 记录 manifest 版本、源策略和 7 个环境项。
  - 记录 blockers 和 nextActions。
- 文档：
  - README、AGENTS、路线图、桌面开发计划和本日志已记录该报告脚本。

已验证：
- `node --check scripts\write-desktop-readiness-report.js`
- `node scripts\write-desktop-readiness-report.js`

当前报告结论：
- `desktopRunReady: false`
- `devSidecarReady: true`
- `releaseSidecarReady: false`
- `realInstallReady: false`
- 阻塞项：Go / gofmt / Wails CLI 不在 PATH、`sidecars/env-sidecar.exe` 未生成、`realInstallEnabled` 仍为 false。

当前验收边界：
- 报告只说明本机状态，不代表真实 Wails 窗口已运行。
- 真实安装仍未开启，`realInstallEnabled: false` 保持不变。
- `runtime/desktop-readiness/desktop-readiness.json` 是本机生成文件，`runtime/` 已被忽略。

### 2026-06-07：固化 AI 追求目标提示词

本轮目标：
- 把用户确认的长期目标写成项目内正式提示词，而不是只停留在聊天记录里。
- 让后续 AI 或子智能体接手时，第一眼看到“环境检测 + 一键自动安装”才是主线。
- 用验证脚本防止项目退回旧的 API / 登录 / 启动器优先路线。

完成内容：
- 重写 `docs/ai-workflow-prompt.md` / `docs/ai-workflow-prompt.txt`：
  - 明确第一核心不是登录、API 线路、余额或启动 Claude/Codex。
  - 明确 P0 是桌面端环境检测、一键安装、安装进度、安装校验、失败恢复。
  - 明确用户是小白，不能让用户选择源、版本、路径、命令或环境变量。
  - 明确子智能体分工和边界：不要多个智能体同时修改同一个文件。
  - 明确没有用户授权前不能真实下载安装，`realInstallEnabled: false` 必须保持关闭。
- 更新必读顺序：
  - `AGENTS.md` / `AGENTS.txt`
  - `README.md` / `README.txt`
  - `docs/ai-development-map.md` / `docs/ai-development-map.txt`
- 更新 `scripts/verify-release-layout.js`：
  - 增加对 `docs/ai-workflow-prompt.md` 的静态检查。
  - 验证提示词必须包含“环境检测 + 一键自动安装”、真实安装安全开关、子智能体协作边界等关键内容。

当前边界：
- 本轮没有执行真实下载、真实安装或系统环境变量修改。
- 没有生成发布版 `sidecars/env-sidecar.exe`。
- 当前机器仍缺 Go / gofmt / Wails CLI，真实 Wails 窗口仍未运行。

### 2026-06-07：新增真实安装执行计划骨架

本轮目标：
- 回答“一键安装有没有搞定”的真实状态：流程、UI、dry-run 队列已通；真实下载安装到用户电脑仍未开启。
- 在不执行真实下载/安装的前提下，把后续真实安装执行器的计划模型先搭起来。
- 防止后续 AI 或前端误传真实安装参数后绕过安全闸门。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildRealInstallGate()`，统一返回真实安装是否允许、阻塞原因和 readiness 结果。
  - 新增 `buildRealInstallExecutionPlan()`，生成真实安装执行计划。
  - 新增 `/api/env/install/plan` / `/env/install/plan`：
    - 返回 `mode: "real-install-plan"`。
    - 返回 `willExecute: false`。
    - 返回 `expandedTargetIds`、`dependencyTargetIds`、`steps`、`attempts`、下载/hash/安装/校验阶段计划。
    - 继续保持国内源优先、国外源兜底。
  - `/api/env/install` 如果收到 `realInstall: true`、`realInstallEnabled: true`、`mode: "real"` 或 `mode: "real-install"`，会返回 403 和安全闸门阻塞原因，不创建真实安装任务。
- `scripts/verify-real-install-readiness.js`：
  - 验证真实安装 gate 必须 fail-closed。
  - 验证真实安装计划 `willExecute: false`。
  - 验证 `codex` 计划仍按 `node -> npm -> codex` 展开依赖。
  - 验证国内源仍排第一，国外源仍作为兜底。
- `scripts/verify-sidecar.js`：
  - 验证 `/api/env/install/plan` 只返回不执行的计划。
  - 验证显式真实安装请求会被 `/api/env/install` 以 403 拒绝。
- `scripts/verify-release-layout.js`：
  - 增加静态检查，防止真实安装计划接口或真实安装拒绝逻辑被删掉。
- 文档：
  - `README.md` / `README.txt`
  - `docs/desktop-development-plan.md` / `.txt`
  - `docs/ai-development-map.md` / `.txt`
  - `docs/modules/env-checker.md`

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-environment-gate.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-desktop-toolchain.js`
- `node scripts\write-desktop-readiness-report.js`

当前结论：
- 一键安装的产品流程和开发版 dry-run 队列已经跑通。
- 真实安装执行计划骨架已经存在，但当前只生成计划，不执行。
- 真实下载、hash 校验、静默安装、PATH 修复和安装后真实校验仍未完成。
- 真实安装继续被 `realInstallEnabled: false`、manifest 缺失字段和 403 闸门阻止。
- 当前机器仍缺 Go / gofmt / Wails CLI，发布版 `sidecars/env-sidecar.exe` 仍未生成。

### 2026-06-07：补齐真实安装执行器离线基础函数

本轮目标：
- 继续推进“一键安装”从 dry-run 走向真实安装，但仍不执行真实下载或安装。
- 先补真实安装必需的离线可验证基础能力：sha256 校验、安装命令构造、执行闸门。
- 确保这些能力可以被验证脚本覆盖，后续接真实下载/安装时不从零开始。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `calculateFileHash()`：计算本地文件 sha256。
  - 新增 `verifyFileChecksum()`：验证本地文件 hash，缺 hash 或 mismatch 时 fail-closed。
  - 新增 `installerCommandForOperation()`：
    - `.msi` / msi 类型生成 `msiexec.exe /i <file> ...args`。
    - `.exe` / exe 类型生成 `<file> ...args`。
    - npm 类型生成 `npm install -g package@version --registry=...`。
    - verify-only 和 unsupported 类型不执行命令。
  - 新增 `buildRealInstallExecutionGate()`：
    - 除 manifest readiness 外，还要求用户明确授权和执行器开关。
    - 当前默认阻止真实安装执行。
  - `buildRealInstallExecutionPlan()` 现在为每个 source attempt 生成 `commandPlan`，但仍由 gate 控制，默认 `willExecute: false`。
- `scripts/verify-real-install-readiness.js`：
  - 用临时小文件验证 sha256 计算、正确 hash、错误 hash、缺 hash。
  - 验证 msi/exe/npm 命令构造。
  - 验证执行 gate 必须要求用户授权和 executor enablement。
- `scripts/verify-sidecar.js`：
  - 验证 real install plan 中包含 `commandPlan`。
  - 验证 MSI 命令计划只构造、不执行。
- `scripts/verify-release-layout.js`：
  - 增加静态检查，要求 sidecar 保留 sha256 校验、命令计划和执行 gate 基础函数。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-environment-gate.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-desktop-toolchain.js`
- `node scripts\write-desktop-readiness-report.js`

当前结论：
- 真实安装执行器已经有离线基础函数和验证覆盖。
- 仍未实现真实网络下载。
- 仍未执行真实安装命令。
- 仍未修复 PATH 或写系统环境变量。
- 真实安装仍被 `realInstallEnabled: false`、用户授权缺失、执行器开关缺失、manifest 缺字段阻止。

### 2026-06-07：新增真实安装下载缓存计划

本轮目标：
- 继续推进一键安装真实执行链，但仍不访问网络、不下载、不安装。
- 在真实下载器接入前，先定义安装包应下载到哪里、文件名如何清洗、URL 与 hash 前置条件如何 fail-closed。
- 防止后续真实下载阶段出现路径穿越、非 http/https URL 或缺 hash 也继续执行的问题。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `safeFileNameForDownload()`：清洗下载文件名，去掉 Windows 不安全字符。
  - 新增 `fileNameFromUrl()`：从 URL 推导安全文件名。
  - 新增 `isPathInside()`：校验目标文件路径不能逃出缓存目录。
  - 新增 `buildDownloadCachePlan()`：
    - 只接受 http/https 直接 URL。
    - 生成受控 `cacheRoot` 和 `filePath`。
    - 要求 sha256 checksum。
    - 缺 URL、缺 checksum 或路径不安全时 `ready: false`。
  - `buildRealInstallExecutionPlan()` 现在会返回 `cacheRoot`，每个 download operation 会附带 `cachePlan`。
  - command plan 会优先使用 cache plan 里的本地文件路径，仍然只生成计划，不执行。
- `scripts/verify-real-install-readiness.js`：
  - 验证安全文件名清洗。
  - 验证缓存路径必须留在缓存根目录内。
  - 验证合法 http/https + checksum 能生成 ready cache plan。
  - 验证 file URL、缺 checksum 会 fail-closed。
  - 验证真实安装计划包含 `cacheRoot` 和 `cachePlan`。
- `scripts/verify-sidecar.js`：
  - 验证 sidecar API 返回的 real install plan 包含 `cacheRoot` 和 `cachePlan`。
  - 验证路径安全工具不会允许逃出 runtime cache。
- `scripts/verify-release-layout.js`：
  - 增加静态检查，要求保留下载缓存计划和路径穿越防护。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-ui.js`
- `node scripts\verify-environment-gate.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-desktop-toolchain.js`
- `node scripts\write-desktop-readiness-report.js`

当前结论：
- 真实安装下载缓存计划已完成并有验证覆盖。
- 仍未实现真实网络下载。
- 仍未写入系统 PATH 或执行安装器。
- 当前一键安装仍是 dry-run + preflight + real-plan，不会真实修改用户电脑。

### 2026-06-08：补齐真实执行器 runtime skeleton 与发布版 sidecar 同步

本轮目标：
- 继续把一键安装从 real-plan 推进到真实执行器结构层。
- 确认上一轮新增的 executor runtime skeleton 在开发版 sidecar、发布版 sidecar 和桌面 dry-run/recovery 链路里都能被验证到。
- 修复发布版 sidecar 未同步最新 runtime skeleton 的问题。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 保留并验证 `buildRealInstallExecutorRuntimePlan()`。
  - 保留并验证 `runRealInstallExecutorDispatchRuntime()`。
  - runtime skeleton 按 `lock -> fresh-check -> download/checksum/install/npm-install/verify -> completion-check -> release-lock` 顺序展开。
  - 默认仍 fail-closed，不下载、不运行安装器、不执行 npm install、不改 PATH。
- `scripts/verify-real-executor-runtime-skeleton.js`：
  - 验证 runtime skeleton 暴露在 capabilities、real install plan 和 blocked snapshot 中。
  - 验证默认 runtime runner 停在第一个 blocked stage，并保证不修改系统。
- `scripts/verify-real-install-readiness.js` / `scripts/verify-sidecar.js` / `scripts/verify-release-sidecar.js` / `scripts/verify-release-layout.js`：
  - 增加对 runtime skeleton 的静态与动态覆盖。
- 发布版 sidecar：
  - 重新运行 `node scripts\build-sidecar-sea.js`。
  - 将 `sidecars\env-sidecar.exe` 同步到 `build\bin\sidecars\env-sidecar.exe`。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node --check scripts\verify-real-executor-runtime-skeleton.js`
- `node scripts\verify-real-executor-runtime-skeleton.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

当前结论：
- runtime skeleton 已在源码、开发 sidecar、发布 sidecar、release layout 和桌面 dry-run/recovery 中验证通过。
- 发布版 sidecar 已同步最新源码。
- 真实执行器仍未执行真实下载、安装器、npm install 或 PATH 修改。
- 下一步继续把 runtime 从“只排队”推进到“可调度 handler registry”，先让每个 stage 有受控 handler 入口。

### 2026-06-08：新增真实执行器 handler registry 与受控 handler probe

本轮目标：
- 继续推进真实一键安装执行器，不停留在 handler map 或 runtime skeleton。
- 让 runtime 不只是生成表格，而是能通过 registry 找到每个 stage 对应的 handler，并在受控 probe 模式下按顺序调用。
- 当前仍不打开真实系统修改；安装器、npm、PATH 仍 fail-closed。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildRealInstallExecutorHandlerRegistry()`。
  - 新增 `runRealInstallExecutorHandler()`。
  - 新增这些受控 handler 入口：
    - `acquireRealInstallRunLockHandler`
    - `runFreshEnvironmentCheckHandler`
    - `downloadInstallerToCacheHandler`
    - `verifyCachedInstallerChecksumHandler`
    - `runSilentInstallerHandler`
    - `runNpmGlobalInstallHandler`
    - `runPostInstallVerifyHandler`
    - `runCompletionEnvironmentCheckHandler`
    - `releaseRealInstallRunLockHandler`
  - runtime stage 现在带上 `cache`、`command`、`verify`、`exitCodePolicy`、`decisionPlan` 等上下文，后续可以逐个接入真实实现。
  - `runRealInstallExecutorDispatchRuntime(plan, { controlledProbe: true })` 现在会按 runtime 顺序调用已注册 handler。
  - 默认 runtime 仍停在 blocked stage；controlled probe 也只返回结构化结果，不执行真实安装。
  - capabilities、real install plan、blocked snapshot 现在都会暴露 `executorHandlerRegistry`。
- `scripts/verify-real-executor-runtime-skeleton.js`：
  - 验证 handler registry 覆盖所有 stage。
  - 验证单个 handler probe 会 fail-closed。
  - 验证 controlled probe 会从 lock 开始、fresh-check 第二、release-lock 最后，并访问完整 runtime stage。
- `scripts/verify-real-install-readiness.js`：
  - 验证 capabilities、plan、runtime、blocked snapshot 都能看到 handler registry。
  - 验证 controlled probe 访问 download/checksum/install/npm-install/verify/completion/release-lock 等 handler。
- `scripts/verify-sidecar.js` / `scripts/verify-release-sidecar.js`：
  - 验证开发版和发布版 API 都暴露 handler registry。
- `scripts/verify-release-layout.js`：
  - 增加静态防退化检查，要求保留 handler registry、handler dispatcher 和 controlled probe。
- 发布版 sidecar：
  - 重新构建并同步到 `build\bin\sidecars\env-sidecar.exe`。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-runtime-skeleton.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-runtime-skeleton.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

当前结论：
- 真实执行器已经从“handler 名称映射”推进到“handler registry + 受控 runtime 调用”。
- download/checksum handler 已能接到现有安全原语，但默认仍不下载；只有显式受控模式才会尝试对应安全路径。
- installer/npm handler 已有入口，但仍明确返回真实执行被阻止。
- PATH 修改仍未开启，系统环境变量没有被修改。
- 下一步继续实现真实执行器的受控 download/checksum 阶段事务化记录，再推进 installer/npm/PATH 的真实安全执行。

### 2026-06-08：验证真实执行器 download/checksum handler 受控执行

本轮目标：
- 不再只证明 handler 能被调用，而是证明真实执行器入口下的 `download` 和 `checksum` handler 能在受控条件下完成缓存下载与 sha256 校验。
- 使用本地 loopback fixture 小文件，不访问外网真实安装源，不运行安装器，不执行 npm，不修改 PATH。
- 为后续真实一键安装的“下载到缓存 -> 校验 hash -> 再允许安装”打下一层可验证基础。

完成内容：
- 新增 `scripts/verify-real-executor-download-checksum-handler.js`：
  - 启动本地 `127.0.0.1` HTTP fixture 服务。
  - 构造受控 `cacheRoot` 和 `cachePlan`。
  - 通过 `runRealInstallExecutorHandler()` 调用 `downloadInstallerToCacheHandler`。
  - 验证下载文件只写入 `runtime/verify-real-executor-download-checksum-handler/cache`。
  - 验证下载完成后自动做 sha256 校验。
  - 通过 `runRealInstallExecutorHandler()` 调用 `verifyCachedInstallerChecksumHandler`，验证缓存文件 hash。
  - 验证 hash mismatch 会 fail-closed。
  - 验证外部网络 URL 在默认设置下仍被 `external network disabled` 阻止。
  - 验证整个过程不运行安装器、不执行 npm install、不修 PATH、不修改系统。
- `scripts/verify-release-layout.js`：
  - 将新验证脚本加入 release 必备输入。
  - 增加静态检查，防止后续删除 download/checksum handler 验证覆盖。

已验证：
- `node --check scripts\verify-real-executor-download-checksum-handler.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-download-checksum-handler.js`
- `node scripts\verify-release-layout.js`

当前结论：
- 真实执行器的 download/checksum handler 已经能在受控 loopback 场景下执行缓存下载和 sha256 校验。
- 外网真实安装源仍默认阻断。
- 安装器、npm install、PATH 修改仍未开启。
- 下一步继续做 download/checksum 阶段的 transaction log/resume 记录，然后推进 installer/npm 真实执行前的强安全门。

### 2026-06-08：新增真实执行器 handler 事务日志与恢复提示

本轮目标：
- 给真实执行器 handler 增加统一事务日志入口，让下载、校验、安装、npm、验证等阶段后续都能记录开始、结束、失败原因和恢复提示。
- 当前先覆盖已能受控执行的 download/checksum handler。
- 保持默认不写事务文件；只有显式传入受控 `handlerTransactionLoggingEnabled` 和 `handlerTransactionRoot` 时才写入项目 runtime 目录。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildRealExecutorHandlerTransactionLogPlan()`。
  - 新增 handler transaction snapshot、events、resume hint 写入流程。
  - `runRealInstallExecutorHandler()` 现在统一包裹事务记录：
    - handler 开始前写 `before-snapshot.json`。
    - handler 结束后写 `after-snapshot.json`。
    - `events.jsonl` 记录 `started`、`completed` 或 `failed`。
    - retryable 失败写 `resume-hint.json`。
  - 所有事务文件必须位于显式传入的 `handlerTransactionRoot` 内，防止路径逃逸。
  - 默认不开启事务写入，不会在普通 dry-run/blocked 流程里写真实安装日志。
- `scripts/verify-real-executor-download-checksum-handler.js`：
  - 开启受控 `handlerTransactionLoggingEnabled`。
  - 验证 download 成功会写 before/after snapshot 和 events。
  - 验证 checksum 成功会写 before/after snapshot 和 events。
  - 验证 checksum mismatch 会写 `resume-hint.json`。
  - 验证外网默认阻断也会写 retryable resume hint，方便后续继续修复。
  - 验证所有事务记录仍不执行安装器、不执行 npm、不修 PATH、不修改系统。
- `scripts/verify-release-layout.js`：
  - 增加静态检查，要求保留 handler transaction log plan 和 resume hint 验证覆盖。
- 发布版 sidecar：
  - 重新构建 `sidecars\env-sidecar.exe`。
  - 同步到 `build\bin\sidecars\env-sidecar.exe`。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-download-checksum-handler.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-download-checksum-handler.js`
- `node scripts\verify-real-executor-runtime-skeleton.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

当前结论：
- download/checksum handler 已具备受控事务日志和恢复提示能力。
- 失败原因现在可以落到 `events.jsonl` 和 `resume-hint.json`，为后续“继续修复”提供基础。
- 默认真实外网下载、安装器、npm install、PATH 修改仍未开启。
- 下一步继续推进 installer/npm handler 的真实执行前强安全门：命令执行边界、exit code 分类、日志捕获、失败 fallback/resume。

### 2026-06-08：新增真实执行器 installer/npm handler fixture-only 执行证明

本轮目标：
- 继续推进 installer/npm handler 的真实执行前安全门。
- 让 `install` / `npm-install` handler 不再只是返回 blocker，而是能在显式 fixture-only 模式下走受控执行、exit code 分类、事务日志和失败恢复提示。
- 保持真实 MSI/EXE 安装器、真实 `npm install -g`、PATH 修改默认全部阻断。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - `runSilentInstallerHandler()` 新增 fixture-only 执行路径。
    - 只有 `fixtureInstallerExecutionEnabled: true`、`fixtureRoot` 和 fixture 命令边界都满足时才调用 `runInstallerSpawnFixture()`。
    - 默认仍返回 `real-installer-execution-blocked`。
    - 执行结果会走 `decideRealInstallStageResult()`，保留 exit code 分类、fallback/retry/verify 决策。
  - `runNpmGlobalInstallHandler()` 新增 fixture-only 执行路径。
    - 只有 `fixtureNpmExecutionEnabled: true`、`fixtureNpmVerifyEnabled: true`、`fixtureRoot` 和 fixture 命令边界都满足时才调用 `runFixtureNpmInstallPipeline()`。
    - 默认仍返回 `real-npm-global-install-blocked`。
    - 执行结果同样走 exit code 分类和 stage decision。
  - fixture-only 执行也会经过 handler transaction log 包裹：
    - 成功写 before/after snapshot 和 events。
    - 失败写 resume hint。
    - 仍保证 `willMutateSystem: false`。
- 新增 `scripts/verify-real-executor-installer-npm-handler.js`：
  - 验证 installer handler 默认阻断，不创建 marker。
  - 验证显式 fixture-only installer 可以在 fixtureRoot 内运行假安装脚本。
  - 验证 installer 越界脚本被 `spawn: command must be inside fixture root` 阻止。
  - 验证 npm handler 默认阻断，不创建 marker。
  - 验证显式 fixture-only npm 可以运行假 npm 安装和假命令验证。
  - 验证 npm 非零退出会 fail-closed，并写 retryable resume hint。
  - 验证所有 fixture 执行都不改系统、不跑真实 MSI/EXE、不跑真实 `npm install -g`。
- `scripts/verify-release-layout.js`：
  - 将新验证脚本加入 release 必备输入。
  - 增加静态检查，要求保留 fixture-only installer/npm handler、默认 blocker、命令边界和 resume hint 覆盖。
- 发布版 sidecar：
  - 重新构建并同步 `sidecars\env-sidecar.exe` 到 `build\bin\sidecars\env-sidecar.exe`。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-installer-npm-handler.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-installer-npm-handler.js`
- `node scripts\verify-real-executor-download-checksum-handler.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-installer-execution-contract.js`
- `node scripts\verify-npm-execution-contract.js`
- `node scripts\build-sidecar-sea.js`
- `Copy-Item -LiteralPath 'sidecars\env-sidecar.exe' -Destination 'build\bin\sidecars\env-sidecar.exe' -Force`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

当前结论：
- installer/npm handler 已从“只有 blocker”推进到“默认 blocker + 显式 fixture-only 受控执行证明”。
- exit code 分类、事务日志、失败 resume hint 已接到 handler 层。
- 真实 MSI/EXE、真实 npm global install、PATH 修改仍未开启。
- 下一步继续推进真实执行前最后几道强安全门：一次性授权票据、真实 executor enablement、manifest gate、管理员/UAC 边界和真实命令执行开关。

### 2026-06-08：新增真实命令 runner 的受控日志准备层

本轮目标：
- 在真实命令执行前，把“日志必须先准备好”这一层做成可验证能力。
- 只允许受控创建命令日志骨架文件，不启动安装器、不执行 npm、不修 PATH、不改系统。
- 为后续真实 MSI/EXE/npm runner 打底：未来任何真实 spawn 前，都必须先有 before snapshot、stdout/stderr placeholder 和 events 记录。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildGuardedRealCommandLogPreparation()`。
  - 新增 `buildGuardedRealCommandLogPreparationPlan()`。
  - 新增 `prepareGuardedRealCommandRunnerLogs()`。
  - 日志准备只在显式传入 `commandLogPreparationEnabled: true` 时写入。
  - 默认 plan 只展示准备计划，不写文件。
  - 受控准备成功时只创建：
    - `before-snapshot.json`
    - `install.stdout.log`
    - `install.stderr.log`
    - `events.jsonl`
  - `after-snapshot.json` 只能等未来命令完成后写。
  - `resume-hint.json` 只能等未来可重试失败后写。
  - 所有日志路径必须在 `commandLogRoot` 内，奇怪 runId 会被安全文件名处理，不能路径逃逸。
  - capabilities、real install plan、blocked snapshot 现在都会暴露 `commandLogPreparationPlan`。
  - blocked snapshot 现在会汇总：
    - `commandLogPreparationRowCount`
    - `commandLogPreparationReadyRowCount`
    - `commandLogPreparationBlockerCount`
- 新增 `scripts/verify-guarded-real-command-log-preparation.js`：
  - 验证默认不会创建任何日志文件。
  - 验证显式开启后只创建四个 placeholder 文件。
  - 验证 stdout/stderr 初始为空。
  - 验证 events 写入 prepared 事件。
  - 验证 before snapshot 绑定 item、source、stage、command。
  - 验证不提前创建 after snapshot 和 resume hint。
  - 验证整个过程不 spawn、不跑安装器、不跑 npm、不修 PATH、不改系统。
  - 验证 blocked snapshot 会保留并汇总日志准备计划。
- `scripts/verify-release-layout.js`：
  - 将新验证脚本加入 release 必备输入。
  - 增加静态检查，防止后续删除 command log preparation 能力、canonical mode、placeholder 写入和验证覆盖。
- `scripts/verify-real-install-readiness.js`：
  - 增加 capabilities、plan、blocked snapshot 对 `commandLogPreparationPlan` 的覆盖。
- `scripts/verify-sidecar.js` / `scripts/verify-release-sidecar.js`：
  - 增加开发版和发布版 API 对 `commandLogPreparationPlan` 的覆盖。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-log-preparation.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-log-preparation.js`
- `node scripts\verify-guarded-real-command-runner-preflight.js`
- `node scripts\verify-real-command-execution-boundary.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`

当前结论：
- 真实命令 runner 已经从“preflight 只规划日志路径”推进到“可显式受控创建日志骨架”。
- 这一步仍不是真实安装，不会运行 MSI/EXE/npm/PATH mutation。
- 后续真实 runner 可以依赖这个层：先准备日志，再二次检查 allowlist/授权/UAC/checksum，然后才允许接真实 spawn。
- 下一步继续推进真实命令 runner 的 spawn 前最后门禁：run lock 持有、授权票据可执行、管理员/UAC 显示确认、exit code 分类、post-install verify 和 PATH repair handoff。

### 2026-06-08：新增真实命令 spawn 前最终门禁计划

本轮目标：
- 在“命令日志已准备”之后、“真实 spawn 命令”之前，再加一层最终门禁。
- 这层只判断能不能进入未来真实命令执行，不执行 MSI/EXE、不执行 npm、不修 PATH、不改系统。
- 明确把 run lock、授权票据、桌面一键来源、fresh check、allowlist、日志文件、UAC、checksum、verify handoff、completion gate 全部列成可验证条件。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildGuardedRealCommandSpawnGate()`。
  - 新增 `buildGuardedRealCommandSpawnGatePlan()`。
  - spawn gate 会检查：
    - `real-executor-not-implemented`
    - `real-executor-disabled`
    - `user-authorization-missing`
    - `authorization-ticket-not-executable`
    - `manifest-gate-not-allowed`
    - `run-lock-not-held`
    - `fresh-environment-check-missing`
    - `desktop-one-click-origin-missing`
    - `command-allowlist-not-passed`
    - `command-log-placeholders-not-prepared`
    - `admin-uac-policy-missing`
    - `admin-uac-not-approved`
    - `checksum-not-passed`
    - `previous-mutation-success-required`
    - `post-install-verify-handoff-missing`
    - `path-repair-handoff-missing`
    - `completion-check-login-gate-missing`
  - 即使命令日志已经准备、run lock/fresh check/UAC/checksum 等选项都传入，当前仍因为 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false` 保持 `willSpawn: false`。
  - capabilities、real install plan、blocked snapshot 现在都会暴露 `commandSpawnGatePlan`。
  - blocked snapshot 现在会汇总：
    - `commandSpawnGateRowCount`
    - `commandSpawnGateBlockerCount`
- 新增 `scripts/verify-guarded-real-command-spawn-gate.js`：
  - 验证默认 spawn gate 会阻止未准备日志。
  - 验证默认会要求 run lock、授权票据、manifest gate、桌面一键来源。
  - 验证 installer 行要求 admin/UAC 和 checksum。
  - 验证 verify 行要求前序安装/npm 成功。
  - 验证日志准备完成后，日志 blocker 会清除，但真实 executor 未实现时仍不能 spawn。
  - 验证 spawn gate 全程不运行安装器、不执行 npm、不修 PATH、不改系统。
  - 验证 blocked snapshot 会保留并汇总 spawn gate 计划。
- `scripts/verify-release-layout.js`：
  - 将新验证脚本加入 release 必备输入。
  - 增加静态检查，要求保留 spawn gate、canonical mode、关键 blocker 和验证覆盖。
- `scripts/verify-real-install-readiness.js`：
  - 增加 capabilities、plan、standalone builder、blocked snapshot 对 `commandSpawnGatePlan` 的覆盖。
- `scripts/verify-sidecar.js` / `scripts/verify-release-sidecar.js`：
  - 增加开发版和发布版 API 对 `commandSpawnGatePlan` 的覆盖。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-spawn-gate.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-sidecar.js`
- `node --check scripts\verify-release-sidecar.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-spawn-gate.js`
- `node scripts\verify-guarded-real-command-log-preparation.js`
- `node scripts\verify-guarded-real-command-runner-preflight.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`

当前结论：
- 真实命令 runner 已经推进到“spawn 前最终门禁计划”。
- 现在可以清楚知道每一条未来 install/npm/verify 命令，在真正 spawn 前还缺哪一道门。
- 当前仍未开启真实安装执行，`REAL_INSTALL_EXECUTOR_IMPLEMENTED` 仍为 `false`。
- 下一步才是实现真正的 guarded command runner：在所有门禁通过后，按 allowlist 启动受控 spawn，实时写 stdout/stderr/events，并在结束后写 after snapshot 或 resume hint。

### 2026-06-08：新增真实命令结果收口与 after/resume 日志层

本轮目标：
- 补齐真实命令 runner 的后半段地基：未来命令结束后，如何写 after snapshot、events 和 resume hint。
- 本层只处理传入的命令结果，不负责启动命令，不执行 MSI/EXE，不执行 npm，不修 PATH，不改系统。
- 把 exit code 分类结果接到 command log finalization，保证成功、失败、fallback、retry 都有可恢复记录。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `guardedCommandResultDecision()`：
    - 复用现有 `decideRealInstallStageResult()` 和 exit code policy。
    - exit code `0` 会进入 `continue-to-verify`。
    - 主源 exit code `1619` 会进入 `try-fallback-source`。
    - 兜底源失败不再继续切换兜底，只进入重试/失败路径。
  - 新增 `finalizeGuardedRealCommandRunnerLogs()`：
    - 默认必须显式传入 `commandResultFinalizationEnabled: true` 才会写入。
    - 要求 before/stdout/stderr/events 已存在。
    - 所有写入路径必须在 command log root 内。
    - 成功结果写：
      - `after-snapshot.json`
      - `events.jsonl` completed 事件
    - 可重试失败写：
      - `after-snapshot.json`
      - `events.jsonl` failed 事件
      - `resume-hint.json`
    - 记录 action、exitCode、retryable、stdout/stderr 字节数、duration 等结果上下文。
    - 仍保持 `willSpawn: false`、`willMutateSystem: false`。
- 新增 `scripts/verify-guarded-real-command-result-finalization.js`：
  - 验证默认不开启 finalization 时不会写入。
  - 验证成功结果会写 after snapshot，不写 resume hint。
  - 验证失败且可 fallback 的结果会写 after snapshot 和 resume hint。
  - 验证 resume hint 保留 `try-fallback-source` 和 `nextSource: fallback`。
  - 验证越界 after snapshot 路径会被拒绝。
  - 验证全程不 spawn、不运行安装器、不执行 npm、不修 PATH、不改系统。
- `scripts/verify-release-layout.js`：
  - 将新验证脚本加入 release 必备输入。
  - 增加静态检查，要求保留 result decision、finalizer、after snapshot、resume hint、默认禁用和 no-spawn 覆盖。
- `scripts/verify-real-install-readiness.js`：
  - 增加 `guardedCommandResultDecision()` 的轻量覆盖，确认成功进入 verify，主源 1619 进入 fallback。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-result-finalization.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-result-finalization.js`
- `node scripts\verify-guarded-real-command-spawn-gate.js`
- `node scripts\verify-guarded-real-command-log-preparation.js`
- `node scripts\verify-guarded-real-command-runner-preflight.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`

当前结论：
- 真实命令 runner 的执行前门禁和执行后日志收口都已经有可验证底座。
- 现在还差中间那一步：真正的 guarded spawn runner。
- 下一步应实现“受控 spawn 执行壳”：只在所有门禁通过时，按 allowlist 启动命令，把 stdout/stderr 实时写入已准备好的日志文件，并调用本轮 finalizer 收口。

### 2026-06-08：新增受控 guarded command fixture runner 壳

本轮目标：
- 把“日志准备 -> spawn -> stdout/stderr 写入 -> after/resume 收口”这条完整链路先用 fixture runner 跑通。
- 仍不运行真实 MSI/EXE，不执行真实 npm install，不修 PATH，不改系统。
- 为下一步真正 guarded spawn runner 提供可验证执行壳。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildGuardedCommandFixtureRunnerPlan()`：
    - 默认关闭，必须显式 `fixtureCommandRunnerEnabled: true`。
    - 必须提供 `fixtureRoot`。
    - 必须已有 prepared command logs。
    - 只允许 fixtureRoot 内命令，或显式允许的 Node fixture host + fixtureRoot 内脚本。
    - 越界脚本会被 `fixture-command-runner-command-outside-root` 阻止。
  - 新增 `runGuardedCommandFixtureRunner()`：
    - 仅 fixture-only。
    - 运行前写 `events.jsonl` 的 `spawn-started`。
    - 运行结束写 `events.jsonl` 的 `spawn-exited`。
    - stdout 实时追加到 `install.stdout.log`。
    - stderr 实时追加到 `install.stderr.log`。
    - 结束后调用 `finalizeGuardedRealCommandRunnerLogs()` 写 after snapshot 或 resume hint。
    - runtime guarantees 继续保持不跑真实 installer、不跑真实 npm、不修 PATH、不改系统。
- 新增 `scripts/verify-guarded-command-fixture-runner.js`：
  - 验证 runner 默认关闭，不会 spawn。
  - 验证显式 fixture runner 可以运行 fixture 脚本。
  - 验证 stdout/stderr 会流入已准备日志。
  - 验证成功路径写 after snapshot，不写 resume hint。
  - 验证失败 exit code 1619 写 after snapshot + resume hint，并指向 fallback。
  - 验证 fixtureRoot 外脚本被拒绝。
  - 验证全程不运行真实安装器、不执行真实 npm、不修 PATH、不改系统。
- `scripts/verify-release-layout.js`：
  - 将新验证脚本加入 release 必备输入。
  - 增加静态检查，要求保留 guarded fixture runner、默认关闭、fixture root 边界、stdout/stderr streaming、no real installer/npm 覆盖。
- `scripts/verify-real-install-readiness.js`：
  - 增加 fixture runner plan 默认关闭和 no mutation 的轻量覆盖。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-command-fixture-runner.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-command-fixture-runner.js`
- `node scripts\verify-guarded-real-command-result-finalization.js`
- `node scripts\verify-guarded-real-command-spawn-gate.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`

当前结论：
- runner 链路已经从“只有前后两端”推进到“fixture-only 完整闭环”。
- 当前仍未开启真实 MSI/EXE/npm/PATH mutation。
- 下一步应把 fixture runner 壳升级成真正 guarded real command runner：在 `REAL_INSTALL_EXECUTOR_IMPLEMENTED` 打开之前，先实现真实 runner 的 fail-closed 开关、real command allowlist 二次检查、stdout/stderr streaming 和 finalizer 接口。

### 2026-06-08：新增 fail-closed guarded real command runner 壳

本轮目标：
- 在 fixture runner 之后，补出真实 command runner 的接口壳。
- 这层不执行真实命令，而是把未来真实 runner 必须满足的条件和二次检查固定下来。
- 保持 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false`，真实 MSI/EXE/npm/PATH mutation 继续阻断。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildGuardedRealCommandRunnerPlan()`。
  - 新增 `runGuardedRealCommandRunner()`。
  - 真实 runner 壳会重复检查：
    - `real-executor-not-implemented`
    - `real-command-runner-disabled`
    - spawn gate 是否存在
    - command allowlist 是否仍通过
    - prepared logs 是否仍存在
    - spawn gate 是否除了 executor blocker 外都已清空
  - 即使显式传入 `realCommandRunnerEnabled: true`，当前也仍被 `real-executor-not-implemented` 阻止。
  - 不会写 after snapshot，不会写 resume hint，不会 spawn，不会改系统。
- 新增 `scripts/verify-guarded-real-command-runner-fail-closed.js`：
  - 验证真实 runner 默认 disabled。
  - 验证启用 real runner 后仍因 executor 未实现而阻断。
  - 验证会重复执行 allowlist 检查，PowerShell 等不允许命令会被拦截。
  - 验证 prepared logs 已存在时也不会写 after snapshot / resume hint。
  - 验证全程不运行安装器、不执行 npm、不修 PATH、不改系统。
- `scripts/verify-release-layout.js`：
  - 将新验证脚本加入 release 必备输入。
  - 增加静态检查，要求保留 fail-closed real runner、默认 disabled、二次 allowlist、spawn gate not cleared、no after/resume 写入覆盖。
- `scripts/verify-real-install-readiness.js`：
  - 增加 real runner plan 默认 fail-closed 和 no mutation 的轻量覆盖。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-guarded-command-fixture-runner.js`
- `node scripts\verify-guarded-real-command-result-finalization.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-sidecar.js`

当前结论：
- 真实 command runner 已经有 fail-closed 壳，具备二次 allowlist、日志检查和 finalizer 接口边界。
- 当前仍未开启真实 command spawn。
- 下一步应把 fail-closed real runner 壳接入 executor handler/runtime 的 install/npm-install/verify stage，让真实执行路径先走这个统一 runner 接口，再逐步打开受控真实 spawn。

### 2026-06-08：接入 install/npm-install/verify handler 到 fail-closed guarded runner

本轮目标：
- 不再让真实安装路径停留在各 handler 自己返回 blocker。
- 把 `install` / `npm-install` / `verify` 三类未来真实执行 stage 统一接到 `runGuardedRealCommandRunner()` 入口。
- 继续保持 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false`，不真实下载、不真实安装、不执行真实 npm install、不修 PATH、不改系统。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `verifyCommandPlanFromStage()`，把 post-install verify stage 转成只读 verify command plan。
  - 新增 `guardedRealCommandBoundaryRowForStage()`，把 handler stage 标准化成 guarded command boundary row。
  - 新增 `runGuardedRealCommandHandlerHandoff()`：
    - 生成 guarded runner preflight。
    - 显式开启时准备 command log placeholders。
    - 生成 spawn gate。
    - 调用 `runGuardedRealCommandRunner()`。
    - 返回统一的 `guarded-real-command-handler-handoff` 结果。
  - `runSilentInstallerHandler()` 在显式 `guardedRealCommandHandlerEnabled` / `realCommandRunnerHandoffEnabled` 时走 guarded runner handoff。
  - `runNpmGlobalInstallHandler()` 在显式 handoff 时走 guarded runner handoff，并保留 packageSpec、registry、integrity。
  - `runPostInstallVerifyHandler()` 在显式 handoff 时走 guarded runner handoff，并使用 `post-install-verify-read-only` allowlist。
  - 默认路径仍保持原来的 fail-closed blocker：
    - `real-installer-execution-blocked`
    - `real-npm-global-install-blocked`
    - `post-install-verify-probe-only`
- 新增 `scripts/verify-guarded-real-command-runner-handler-integration.js`：
  - 构造 install / npm-install / verify 三类 handler stage。
  - 显式打开 guarded runner handoff。
  - 验证三类 handler 都返回 `guarded-real-command-handler-handoff`。
  - 验证内部 runner mode 为 `guarded-real-command-runner`。
  - 验证 blocker 仍是 `real-executor-not-implemented`。
  - 验证 logs ready、spawn gate 除 executor 外已清空。
  - 验证不会 spawn、不会写 after snapshot、不会写 resume hint、不会运行 installer、不会运行 npm、不会修 PATH、不会改系统。
- `scripts/verify-release-layout.js`：
  - 将新验证脚本加入 release 必备输入。
  - 增加静态检查，要求 sidecar 保留 handler handoff helper 和 guarded handler integration 覆盖。
- `scripts/verify-real-install-readiness.js`：
  - 增加 install/npm-install/verify handler handoff 抽样验证。
  - 将 handler handoff 纳入总 readiness gate。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node --check scripts\verify-release-layout.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-executor-installer-npm-handler.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-real-executor-runtime-skeleton.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`

当前结论：
- install / npm-install / verify 的未来真实执行路径已经统一接入 guarded real command runner。
- 这一步只接入统一入口和门控，仍然没有开启真实系统修改。
- 下一步继续推进真正受控 spawn：在所有门控都通过且 executor 常量真正打开之前，先实现 stdout/stderr streaming、exit code finalization、UAC/user-cancel 边界和真实 runner 的最后 fail-closed 开关。

### 2026-06-08：补齐 guarded real command runner 的未来 spawn 规格

本轮目标：
- 在真正实现 real spawn 前，把未来 spawn 所需的执行材料写进 runner plan。
- 防止后续打开真实执行器时临时拼命令、隐式继承 cwd/env、绕过日志和 finalizer。
- 继续保持 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false`，真实 MSI/EXE/npm/PATH mutation 继续阻断。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildGuardedRealCommandRunnerEnvPlan()`：
    - env 继承模式固定为 allowlist。
    - 只允许 PATH/SystemRoot/TEMP/TMP/USERPROFILE/APPDATA/LOCALAPPDATA/ProgramFiles 等必要键。
    - 记录敏感变量过滤规则，如 TOKEN/SECRET/PASSWORD/KEY/AUTH。
    - 明确不会修改父进程环境。
  - 新增 `buildGuardedRealCommandRunnerSpawnPlan()`：
    - 固定 `shell: false`。
    - 固定 `windowsHide: true`。
    - 固定 `detached: false`。
    - 明确 `resolvedCommand` 和 `spawnInvocation`。
    - 明确 stdout/stderr/events 必须写入已准备好的 command log placeholder。
    - 明确 timeout 上限和 `kill-child-process` 超时策略。
    - 明确 `exitCodePolicy`。
    - 明确 finalization plan：
      - process close 后才允许 finalize。
      - after snapshot / resume hint / events 路径必须来自 spawn gate logs。
      - retryable failure 才写 resume hint。
    - 明确 handoff plan：
      - install/npm 成功后进入 post-install verify。
      - verify 必须通过后才能进入下一项。
      - 用户取消必须停止并要求新授权票据。
    - 明确 mutation scope：
      - install/npm-install 是未来 mutation stage。
      - verify 是只读检查。
      - 当前仍 `willMutateSystem: false`。
    - 明确 source attempt 上下文：
      - itemId/source/sourcePriority/stage/attemptId。
  - `buildGuardedRealCommandRunnerPlan()` 现在暴露：
    - `spawnPlan`
    - `envPlan`
    - `stdioPlan`
    - `finalizationPlan`
    - `handoffPlan`
    - `mutationScope`
    - `sourceAttempt`
  - `buildRealCommandExecutionBoundaryPlan()` / preflight / log preparation / spawn gate 现在透传 `exitCodePolicy`。
- `scripts/verify-guarded-real-command-runner-fail-closed.js`：
  - 增加 runner spawn plan 断言。
  - 断言 `shell === false`、`windowsHide === true`、`detached === false`。
  - 断言 stdout/stderr/events 绑定 prepared logs。
  - 断言 after/resume 路径在 command log root 内。
  - 断言 timeout 有上限、env 使用 allowlist、finalization/handoff/mutation/sourceAttempt 都存在。
  - 动态断言 blocked runner 不写 spawn-started/spawn-exited/finalization 事件。
  - 静态断言 `runGuardedRealCommandRunner()` 当前函数体不包含 `spawn(`，也不调用 `finalizeGuardedRealCommandRunnerLogs()`。
- `scripts/verify-guarded-real-command-runner-handler-integration.js`：
  - 增加 install/npm/verify handler handoff 的 spawn plan 断言。
  - 断言 npm handoff 保留 packageSpec、registry、integrity、npm exitCodePolicy。
- `scripts/verify-real-install-readiness.js`：
  - 将 spawn plan/env/finalization/handoff/mutation scope 纳入 readiness gate。
- `scripts/verify-release-layout.js`：
  - 增加静态检查，要求保留 spawn plan/env plan helper、shell false、windowsHide、pipe-to-prepared-log、finalizeAfterClose、verify gate 和 user-cancel handoff。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node --check scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node --check scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`

当前结论：
- guarded real command runner 已经不只是“blocked 壳”，现在已经有未来真实 spawn 的完整规格计划。
- 当前 runner 仍不会调用 spawn，不会调用 finalizer，不会写 after/resume，不会改系统。
- 下一步可以开始实现真正受控 spawn 的不可达代码路径：把 spawn streaming 和 finalizer 接口写好，但继续由 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false` 阻断，直到所有桌面一键安装门控和验证都满足。

### 2026-06-08：实现受控 real spawn helper，但当前保持不可达

本轮目标：
- 把真正受控 spawn 的代码路径写出来，包含 stdout/stderr streaming、events、timeout、exit code 和 finalizer handoff。
- 继续让 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false` 阻断真实执行，确保当前测试和普通流程不会运行真实安装器。
- 从“只有 spawn 计划”推进到“真实 spawn helper 已存在，但只有 `plan.canRun === true` 才能进入”。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - `buildGuardedRealCommandRunnerPlan()` 现在计算 `canRun`：
    - `REAL_INSTALL_EXECUTOR_IMPLEMENTED` 必须为 true。
    - `realCommandRunnerEnabled` 必须显式为 true。
    - spawn gate 必须存在。
    - allowlist 必须通过。
    - command logs 必须准备好。
    - spawn gate blockers 必须完全清空。
  - 当前因为 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false`，`canRun` 仍为 false，`willSpawn` 仍为 false。
  - 新增 `envForGuardedRealCommandRunner()`：
    - 按 env allowlist 构建子进程环境。
    - 注入受控 env，如未来 npm registry。
    - 不修改父进程环境。
  - 新增 `runGuardedRealCommandProcess()`：
    - 使用 `spawn()`，但只作为未来 helper。
    - `shell: false`。
    - `windowsHide: true`。
    - `detached: false`。
    - stdin ignore，stdout/stderr pipe。
    - stdout 写入 prepared stdout log。
    - stderr 写入 prepared stderr log。
    - timeout 后 kill child process，并写 timeout event。
    - close/error 后返回 exitCode、signal、stdoutBytes、stderrBytes、durationMs。
  - `runGuardedRealCommandRunner()`：
    - 只有 `plan.canRun === true` 才进入受控 spawn 分支。
    - spawn 前写 `spawn-started` event。
    - spawn 后写 `spawn-exited` event。
    - process close 后调用 `finalizeGuardedRealCommandRunnerLogs()`。
    - 当前常量未打开，所以这个分支不可达。
- `scripts/verify-guarded-real-command-runner-fail-closed.js`：
  - 更新为验证 helper 已存在，但当前不可达。
  - 断言源码包含未来 `spawn-started`、`spawn-exited`、finalizer handoff。
  - 断言 `runGuardedRealCommandRunner()` 必须通过 `if (plan.canRun === true)` 才能进入执行分支。
  - 动态验证当前 result 仍为：
    - `reason: real-executor-not-implemented`
    - `willSpawn: false`
    - `willMutateSystem: false`
    - `plan.canRun: false`
  - 动态验证 events 不包含 `spawn-started` / `spawn-exited` / finalization。
  - 动态验证 after snapshot 和 resume hint 不存在。
- `scripts/verify-release-layout.js`：
  - 增加静态检查，要求保留 `runGuardedRealCommandProcess()`。
  - 要求真实执行分支必须受 `plan.canRun` 门控。
  - 要求 fail-closed 验证证明 process helper 当前不可达。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-guarded-command-fixture-runner.js`

当前结论：
- 真实 spawn helper 已经存在，未来可以承接 MSI/EXE/npm/verify 命令。
- 当前它仍然不可达，因为 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false`。
- 下一步应把真实 executor gate、desktop one-click authorization、run lock、fresh check、checksum 和 UAC 确认组合成可执行条件审计，再决定何时把 `REAL_INSTALL_EXECUTOR_IMPLEMENTED` 从 false 翻到 true。

### 2026-06-08：新增 guarded real command 可执行条件审计

本轮目标：
- 把“是否允许进入真实 spawn”从隐含布尔判断升级为逐项审计。
- 审计必须覆盖 desktop one-click 授权、用户授权、授权票据、manifest gate、run lock、fresh check、allowlist、日志、UAC、checksum、verify handoff、PATH repair handoff、completion gate。
- 当前仍保持 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false`，审计只证明“除 executor 外是否已准备好”，不真实执行。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `guardedRealCommandAuditCheck()`。
  - 新增 `buildGuardedRealCommandExecutionAudit()`：
    - 输出 canonical mode：`guarded-real-command-execution-audit`。
    - 每个 gate 都形成 required/satisfied/check/blocker 行。
    - 记录 `canRunNow`。
    - 记录 `readyExceptExecutor`。
    - 记录 `failedChecks` 和 `blockers`。
    - 保留关键 invariant：
      - desktop one-click authorization must be present before real spawn
      - run lock must be held before cache, installer, npm, PATH, or log mutation
      - fresh environment check must run immediately before real mutation
      - checksum must pass before installer spawn
      - admin/UAC approval must be explicit when required
      - post-install verify must gate the next item
      - completion check remains the only login unlock gate
  - `buildGuardedRealCommandSpawnGate()` 现在会生成并暴露 `executionAudit`。
  - `buildGuardedRealCommandRunnerPlan()` 现在每次按当前 runner options 重新生成 `executionAudit`。
  - runner 的 `canRun` 现在还要求 `executionAudit.canRunNow === true`。
- `scripts/verify-guarded-real-command-spawn-gate.js`：
  - 验证默认 spawn gate 暴露 execution audit。
  - 验证 audit 覆盖 desktop-one-click、run-lock、fresh-check、authorization-ticket 等关键 gate。
  - 验证准备好日志、授权、run lock、fresh check、UAC、checksum 后，显式 runner enable 时 audit 只剩 executor failed check。
  - 验证 verify stage 会因为 previous mutation 未成功而被 audit 阻止。
- `scripts/verify-guarded-real-command-runner-fail-closed.js`：
  - 验证 runner plan 暴露 execution audit。
  - 默认 runner 未启用时，audit 同时失败 executor 和 runner-enabled。
  - 显式 runner enable 后，audit 变成 ready except executor。
  - 当前仍 `canRunNow: false`、`canRun: false`、`willSpawn: false`。
- `scripts/verify-real-install-readiness.js`：
  - 将 execution audit 纳入 readiness gate。
  - 要求 audit 覆盖 desktop one-click、run lock、fresh check、checksum、admin/UAC。
- `scripts/verify-release-layout.js`：
  - 增加静态检查，要求保留 execution audit builder、canonical mode、关键 invariant 和验证覆盖。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-guarded-real-command-spawn-gate.js`
- `node --check scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-guarded-real-command-spawn-gate.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`

当前结论：
- 真实 runner 已经有“是否能跑”的逐项审计结果。
- 当前审计在显式 runner enable、日志/UAC/checksum/run lock/fresh check 都满足时，会显示 `readyExceptExecutor: true`。
- 但因为 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false`，`canRunNow` 仍为 false，真实 spawn 仍不会发生。
- 下一步应把真实执行器常量翻转前的 release checklist 做出来：只有所有审计、桌面一键来源、manifest realInstallEnabled、发布 sidecar、桌面 UI 门控全部满足时，才允许进入真实执行阶段。

### 2026-06-08：补跑 release/desktop 桌面链路验收

本轮目标：
- 接上前面已经 rebuild 并同步到 release 目录的 sidecar，确认桌面端打包产物不是只在源码里成立。
- 验证用户双击桌面软件后的第一屏仍然是环境检测页，而不是登录页。
- 验证“一键安装”的桌面 smoke 目前可以稳定完成 dry-run、依赖展开、国内源优先、国外源兜底计划、安装后校验和失败恢复。
- 继续明确：用户已经授权开发真实一键安装能力，但真实下载安装只能通过桌面端“一键安装”受控流程和 sidecar 门禁执行，不能通过零散测试脚本或临时命令绕过门禁。

完成内容：
- 已确认 `sidecars/env-sidecar.exe` 与 `build/bin/sidecars/env-sidecar.exe` 字节级同步。
- 已确认 `env/manifest.json` 与 `build/bin/env/manifest.json` 字节级同步。
- 已确认 release sidecar 启动后使用同一份 manifest，并保持：
  - `realInstallEnabled: false`
  - `defaultMode: dry-run`
  - 真实 installer/npm/PATH/transaction mutation 当前仍被 fail-closed gate 阻止。
- 已确认桌面 release 壳启动后：
  - `defaultView === "env"`
  - 使用 `managed-env-sidecar`
  - 使用 release 目录下的 manifest。
- 已确认桌面环境检测 smoke 能返回 7 个 P0 环境项。
- 已确认桌面“一键安装”dry-run smoke：
  - `codex` 会展开为 `node -> npm -> codex`
  - 每个安装队列默认国内源优先
  - 带有国外源 fallback attempt
  - 每项都有结构化 verify result
  - 完成后会做 completion recheck。
- 已确认桌面失败恢复 smoke：
  - 模拟 `codex` 失败后进入 retryable 状态
  - latest runs 能看到失败 run
  - resume 会只针对失败目标继续修复
  - 恢复完成后重新校验并做 final environment recheck。

已验证：
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`

当前结论：
- 当前桌面 P0 主链路的“壳、sidecar、manifest、release 目录、环境检测、一键安装 dry-run、失败恢复”已经能连起来跑。
- 这还不是最终真实安装完成；真实下载安装仍没有开启，因为 `REAL_INSTALL_EXECUTOR_IMPLEMENTED = false` 且 manifest 里 `realInstallEnabled` 仍为 false。
- 下一层继续推进真实执行器翻转前 checklist：把“什么条件全部满足才允许从 fail-closed 进入真实执行”固化成代码和验证脚本，覆盖桌面来源、授权票据、run lock、fresh check、checksum、UAC、manifest 开关、release sidecar 同步和登录门禁。

### 2026-06-08：固化真实执行器翻转前 checklist

本轮目标：
- 把“什么时候才允许打开真实一键安装执行器”从口头规则变成 sidecar 可返回、脚本可验证的机器清单。
- 明确区分两种授权：
  - 开发授权：产品负责人已经授权继续开发真实一键安装执行器。
  - 单次运行授权：每次真实安装仍必须来自桌面端环境页“一键安装”按钮，并绑定 runId、targetIds、manifest、sourceOrder、fresh check 和 TTL。
- 继续保持当前真实下载、安装器、npm install、PATH repair、系统 mutation 全部关闭。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildRealExecutorFlipChecklist()`。
  - 新增 canonical mode：`real-executor-flip-checklist`。
  - 新增 `developmentAuthorization` 字段，记录“已经授权开发真实执行器”。
  - 新增 `runAuthorization` 字段，记录“单次真实运行票据是否可执行”。
  - checklist 覆盖：
    - manifest `realInstallEnabled`
    - manifest 固定版本、直链、checksum、静默参数、npm integrity、verify 是否齐全
    - `REAL_INSTALL_EXECUTOR_IMPLEMENTED`
    - 桌面端 one-click origin
    - 单次 authorization ticket
    - fresh environment check
    - run lock transcript 首尾顺序
    - executor handler registry 完整性
    - 国内源优先、国外源兜底策略
    - guarded command spawn gate 是否只差 executor
    - 桌面 shell 是否环境页优先
    - 前端是否只在 bootstrap 明确 `real-install` 且 `realInstallEnabled` 时发送真实安装 payload
    - release manifest/sidecar 是否同步
    - release/desktop smoke 是否已验证
  - checklist 明确返回 `runtimeGuarantees.willDownload=false`、`willRunInstaller=false`、`willRunNpmInstall=false`、`willRepairPath=false`、`willSpawn=false`、`willMutateSystem=false`。
  - `/api/env/install/capabilities` 现在暴露 `realExecutorFlipChecklist`。
  - `/api/env/install/plan` 现在暴露 `realExecutorFlipChecklist`。
  - 新增只读 endpoint：`/api/env/install/real-executor-checklist`。
- 新增 `scripts/verify-real-executor-flip-checklist.js`：
  - 验证默认 checklist 仍然 blocked。
  - 验证开发授权被记录，但默认单次运行票据仍不可执行。
  - 验证桌面 env-first gate、前端 real-install payload gate、release manifest/sidecar sync。
  - 验证模拟“桌面一键、runId、fresh check、release/desktop smoke 都满足”时，checklist 可以收敛到只剩最终硬门槛：
    - `real-install-disabled`
    - `real-executor-not-implemented`
    - `authorization-ticket-not-executable`
  - 验证 capabilities、plan 和新 API 都能看到 checklist。
- `scripts/verify-release-layout.js`：
  - 将 `scripts/verify-real-executor-flip-checklist.js` 加入 release 必备输入。
  - 增加静态检查，要求 sidecar 保留 checklist builder、canonical mode、只读 endpoint、开发授权/运行授权分离、release/desktop smoke gate。
- 重新构建并同步 release sidecar：
  - `node scripts\build-sidecar-sea.js`
  - `sidecars\env-sidecar.exe` 已复制到 `build\bin\sidecars\env-sidecar.exe`。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-executor-flip-checklist.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-guarded-real-command-runner-fail-closed.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`
- `node scripts\verify-guarded-real-command-spawn-gate.js`

当前结论：
- 真实执行器开启前的总清单已经进入 sidecar、capabilities、plan、API 和 release layout 验证。
- 当前软件仍然不会真实下载、不会执行安装器、不会执行真实 npm install、不会修 PATH、不会改系统。
- 目前 checklist 在“所有运行门槛模拟满足”的情况下，会只剩最终三项硬阻塞：manifest realInstallEnabled、executor 常量、可执行票据。这说明后续翻开关前能看到精确差距。
- 下一层继续推进真实执行器本体：把 checklist 中最终硬阻塞之前的真实 run lock/fresh check/日志准备/UAC/checksum/command runner/finalizer 串成可执行但受控的真实桌面一键安装路径，仍然不能从测试脚本绕过 UI 直接真实安装。

### 2026-06-08：新增真实安装 admission 预执行层

本轮目标：
- 让真实安装请求在进入执行器前先生成结构化 admission 结果。
- admission 要把“本次真实请求有没有资格开始”说清楚，而不是只返回笼统 403。
- admission 必须覆盖 runId、目标展开、依赖项、fresh check、run lock、单次票据、国内源优先、国外源兜底、checklist 和 blocked snapshot。
- 当前仍然不真实下载、不执行安装器、不执行 npm install、不修 PATH、不改系统。

完成内容：
- `sidecar-src/dev-sidecar.js`：
  - 新增 `buildRealInstallAdmission()`。
  - 新增 canonical mode：`real-install-admission`。
  - admission 输出：
    - `canStart`
    - `requestedTargetIds`
    - `expandedTargetIds`
    - `dependencyTargetIds`
    - `sourcePolicy.domesticFirst`
    - `sourcePolicy.fallbackAfterFailureOnly`
    - `queues.installIds`
    - `queues.skipIds`
    - `freshEnvironmentCheck`
    - `runLock`
    - `authorizationTicket`
    - `gate`
    - `checklist`
    - `preflight`
    - `plan`
    - `blockedSnapshot`
    - `runtimeGuarantees`
  - `/api/env/install/plan` 现在返回 `admission`。
  - 新增只读 endpoint：`/api/env/install/admission`。
  - 真实安装请求被拒绝时，403 payload 现在返回 `admission`。
  - blocked real-install job snapshot 现在持久化 `realInstallAdmission`。
- 新增 `scripts/verify-real-install-admission.js`：
  - 验证 admission builder。
  - 验证 `/api/env/install/admission`。
  - 验证 `/api/env/install/plan` 返回 admission。
  - 验证真实安装请求仍返回 403，并且 response/job snapshot 都持久化 admission。
  - 验证 admission 保留国内源优先、国外源兜底、fresh check、run lock、依赖展开和 non-mutation guarantee。
- `scripts/verify-release-layout.js`：
  - 将 `scripts/verify-real-install-admission.js` 加入 release 必备输入。
  - 增加静态检查，要求 sidecar 保留 admission builder、canonical mode、只读 endpoint 和 blocked job admission persistence。
- 重新构建并同步 release sidecar：
  - `node scripts\build-sidecar-sea.js`
  - `sidecars\env-sidecar.exe` 已复制到 `build\bin\sidecars\env-sidecar.exe`。

已验证：
- `node --check sidecar-src\dev-sidecar.js`
- `node --check scripts\verify-real-install-admission.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-real-install-admission.js`
- `node scripts\verify-release-layout.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-release-sidecar.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-desktop-bootstrap.js`
- `node scripts\verify-desktop-env-check.js`
- `node scripts\verify-desktop-install-dry-run.js`
- `node scripts\verify-desktop-install-recovery.js`
- `node scripts\verify-real-executor-flip-checklist.js`
- `node scripts\verify-sidecar.js`
- `node scripts\verify-guarded-real-command-runner-handler-integration.js`

当前结论：
- 真实请求现在有了独立 admission 层：可以清楚看到“真实安装为什么还不能开始、fresh check 结果是什么、run lock 是否获取、哪些项会安装/跳过、最终被哪些 gate 阻止”。
- 当前 admission 仍然 `canStart: false`，且 `runtimeGuarantees.willMutateSystem: false`。
- 这一步比 blocked snapshot 更靠前，是未来真实桌面一键安装真正开始前的第一道硬门。
- 下一层继续推进：把 admission 后面的真实 run lock 获取、fresh check 结果绑定、command log preparation、guarded runner finalizer 串成可执行路径，但仍必须只从桌面一键安装入口触发。

### 2026-06-08：总控规则改为推进优先，并补 VM 实测证据模板

本轮目标：
- 删除会让总控或子对话长期停在“只读、审计、汇报、等待”的执行倾向。
- 把最后 P0 卡点“干净 Windows VM 真实一键安装 smoke”推进成可操作、可校验的证据流程。
- 不在开发主机运行真实安装，不触发下载、安装器、npm 全局安装、PATH 或注册表修改。

完成内容：
- `docs/total-control-goal-prompt-v4.md`：
  - 明确第一目标仍是“用所有可用资源推进任务、管理任务方向，并尽快按要求完成任务”。
  - 增加规则：只读只能是临时安全手段，不能作为默认工作方式；除非用户明确要求只看，否则每轮必须优先产出代码、脚本、测试、文档证据、验证结果或可执行 VM 操作清单。
  - 子对话任务格式改为默认可编辑推进，要求交付变更文件、验证命令和下一步建议。
- `PROJECT_CONTROL.md`：
  - 小工作循环从“implements/audits”改为“implements, verifies, or performs a bounded audit that directly feeds a fix”。
  - 明确 helper 对话默认应做安全编辑或运行验证，纯只读必须有原因。
- 新增 `scripts/write-vm-real-install-smoke-template.js`：
  - 自动读取当前 release 文件：
    - `build/bin/AI-Toolbox.exe`
    - `build/bin/env/manifest.json`
    - `build/bin/sidecars/env-sidecar.exe`
  - 自动写入三个 SHA-256。
  - 默认输出 `runtime/p0-status/vm-real-install-smoke.template.json`，并保持 `verified: false`，避免误把模板当成 P0 完成证据。
- `docs/vm-real-install-smoke.md`：
  - 增加 `node scripts/write-vm-real-install-smoke-template.js` 操作步骤。
  - 明确模板只用于预填 release hash；VM 跑完后才能复制/填写为 `runtime/p0-status/vm-real-install-smoke.json`。
- `scripts/verify-release-layout.js`：
  - 将 `scripts/write-vm-real-install-smoke-template.js` 纳入 release 必备输入。
  - 增加静态检查，要求模板脚本预填 hash、默认写 template、不把 `verified` 设为 true，并要求 VM 文档写明模板生成命令。

当前结论：
- 项目仍是 P0 代码级 9/10；唯一剩余闭环是干净 Windows VM 的真实桌面一键安装 smoke。
- 现在 VM smoke 不再只是文字要求，已经有可生成的证据模板和 release layout 验证约束。
- 下一步应生成模板、运行验证，然后把 release 文件复制到干净 Windows VM，按 `docs/vm-real-install-smoke.md` 实操一次。

### 2026-06-08：新增 VM 真实安装 smoke 交付包生成器

本轮目标：
- 继续把最后 P0 卡点往前推，减少用户在 VM 实操前的手工整理成本。
- 生成一个可以直接复制到干净 Windows VM 的发布交付包。
- 保持开发主机安全：只复制文件、写 hash 和说明，不启动 exe、不执行真实安装。

完成内容：
- 新增 `scripts/prepare-vm-real-install-smoke-package.js`：
  - 默认输出 `runtime/vm-real-install-smoke-package`。
  - 复制当前 release 文件到 `runtime/vm-real-install-smoke-package/release`：
    - `AI-Toolbox.exe`
    - `env/manifest.json`
    - `sidecars/env-sidecar.exe`
  - 调用 `scripts/write-vm-real-install-smoke-template.js`，把 evidence 模板写到 package 的 `evidence/` 目录。
  - 生成 `SHA256SUMS.txt`。
  - 生成 `PACKAGE-MANIFEST.json`。
  - 生成 `README-VM-SMOKE.md`，写清楚只能在干净 VM/一次性机器里运行。
- 新增 `scripts/verify-vm-real-install-smoke-package.js`：
  - 验证 package 目录存在。
  - 验证 `release` 下三个发布文件齐全，并且 hash 与当前 `build/bin` 一致。
  - 验证 `SHA256SUMS.txt`、`PACKAGE-MANIFEST.json`、`README-VM-SMOKE.md` 和 evidence template 齐全。
  - 验证 evidence template 仍是 `verified: false`，避免还没 VM 实测就误完成。
- `docs/vm-real-install-smoke.md`：
  - 增加 `node scripts/prepare-vm-real-install-smoke-package.js`。
  - 增加 `node scripts/verify-vm-real-install-smoke-package.js`。
  - 明确复制 package 的 `release` 文件夹进 VM。
- `scripts/verify-release-layout.js`：
  - 把交付包脚本和交付包验证脚本加入 release layout 必备输入。
  - 增加静态检查，要求脚本生成并验证 README、SHA256SUMS、PACKAGE-MANIFEST、evidence template 和主机安全提醒。

当前结论：
- 现在下一步不再是“手动找 build/bin 文件”，而是先运行 package 生成器，再把 `runtime/vm-real-install-smoke-package/release` 复制进 VM 做真实一键安装 smoke。

### 2026-06-08：新增 VM smoke 证据接收与一键验收脚本

本轮目标：
- 把“VM 跑完之后怎么把证据带回项目并验收”也变成固定脚本流程。
- 避免手动复制 JSON 到错误路径，或在 evidence 还没真正通过时误报 P0 完成。
- 不运行真实安装，不启动发布 exe，只处理 VM 跑完后带回来的 JSON 证据文件。

完成内容：
- 新增 `scripts/accept-vm-real-install-smoke-evidence.js`：
  - 参数是 VM 跑完后填写好的 evidence JSON 路径。
  - 先用 `AI_TOOLBOX_VM_SMOKE_EVIDENCE_PATH` 对外部 evidence 做 preview validation。
  - 只有 preview report 达到 `p0-complete` 且 `vmRealInstallSmoke.valid === true` 时，才复制到默认路径 `runtime/p0-status/vm-real-install-smoke.json`。
  - 复制后自动运行：
    - `scripts/verify-vm-real-install-smoke-evidence.js`
    - `scripts/verify-p0-status-report.js`
  - 如果用户已经把文件放到默认路径，脚本会提示直接运行 verify，避免自己覆盖自己。
- `docs/vm-real-install-smoke.md`：
  - 增加 `node scripts/accept-vm-real-install-smoke-evidence.js C:\path\to\filled-vm-real-install-smoke.json`。
- `scripts/verify-release-layout.js`：
  - 将 accept 脚本加入 release layout 必备输入。
  - 增加静态检查，要求 accept 脚本先 preview 验证、再复制、再运行最终 evidence/P0 验证。

当前结论：
- VM 前：运行 package 生成和 package 验证。
- VM 中：复制 `runtime/vm-real-install-smoke-package/release`，运行 `AI-Toolbox.exe`，执行真实一键安装 smoke。
- VM 后：把填写好的 evidence JSON 带回项目，用 accept 脚本导入并完成 P0 验收。

补充修正：
- 已同步 `scripts/prepare-vm-real-install-smoke-package.js` 生成的包内 `README-VM-SMOKE.md`，让它也写明 `scripts/accept-vm-real-install-smoke-evidence.js` 的导入验收命令。
- 已增强 `scripts/verify-vm-real-install-smoke-package.js` 和 `scripts/verify-release-layout.js`，要求包内 README 必须包含 evidence import 命令。

### 2026-06-08：新增 VM smoke zip 打包与解包验证

本轮目标：
- 把 VM 实操交付从“复制目录”进一步压缩成“复制一个 zip”。
- 确认 zip 解压后的内容仍能通过 package 完整性和 hash 校验。
- 不启动发布 exe、不运行真实安装，只打包和解包验证 runtime 交付物。

完成内容：
- 新增 `scripts/pack-vm-real-install-smoke-package.js`：
  - 先运行 `prepare-vm-real-install-smoke-package.js`。
  - 再运行 `verify-vm-real-install-smoke-package.js`。
  - 通过 PowerShell `Compress-Archive` 写出 `runtime/vm-real-install-smoke-package.zip`。
- 新增 `scripts/verify-vm-real-install-smoke-package-zip.js`：
  - 解压 `runtime/vm-real-install-smoke-package.zip` 到 `runtime/vm-real-install-smoke-package-unzip-check`。
  - 对解压后的目录运行 `verify-vm-real-install-smoke-package.js`。
- `docs/vm-real-install-smoke.md`：
  - 增加 zip 打包和 zip 验证命令。
  - 明确 VM 里复制 zip、解压、运行 `release\AI-Toolbox.exe`。
- `scripts/verify-release-layout.js`：
  - 将 zip 打包/验证脚本加入 release layout 必备输入。
  - 增加静态检查，要求 packer 先生成并验证 package，再压缩；zip verifier 解压后复用 package verifier。

当前结论：
- VM 前推荐顺序已经固定为：
  - `node scripts/pack-vm-real-install-smoke-package.js`
  - `node scripts/verify-vm-real-install-smoke-package-zip.js`
- 然后把 `runtime/vm-real-install-smoke-package.zip` 复制进干净 Windows VM。

补充修正：
- `scripts/pack-vm-real-install-smoke-package.js` 现在同时写出 `runtime/vm-real-install-smoke-package.zip.sha256`。
- `scripts/verify-vm-real-install-smoke-package-zip.js` 现在要求 `.zip.sha256` 存在，并校验 zip 当前 SHA-256。
- `docs/vm-real-install-smoke.md` 现在要求把 zip 和 `.zip.sha256` 一起复制进 VM，方便确认没有拿错或传坏包。

再次补充：
- `scripts/pack-vm-real-install-smoke-package.js` 现在还会写出 `runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`。
- 该 helper 用于 VM 里校验 zip hash 并解压到 `vm-real-install-smoke-package`，不会自动启动 `AI-Toolbox.exe`。
- `scripts/verify-vm-real-install-smoke-package-zip.js` 现在要求 helper 存在，并静态确认它包含 `Get-FileHash` / `Expand-Archive`，且不包含自动启动逻辑。
- VM 实操变为复制三个文件：zip、`.zip.sha256`、helper；在 VM 里先跑 helper，再手动打开解压后的 `release\AI-Toolbox.exe`。

### 2026-06-08：新增包内 evidence 填写清单

本轮目标：
- 减少 VM 真实安装跑完后填写 evidence JSON 的出错率。
- 把 `write-p0-status-report.js` 要求的每个 VM smoke evidence 字段映射到 VM 操作动作。
- 仍然不运行真实安装，只改 package 文档和验证。

完成内容：
- `scripts/prepare-vm-real-install-smoke-package.js`：
  - 新增生成 `EVIDENCE-CHECKLIST.md`。
  - README 现在提示 VM 操作者使用 `EVIDENCE-CHECKLIST.md` 边跑边记录。
- `EVIDENCE-CHECKLIST.md` 覆盖：
  - VM clean/disposable/windows 证据。
  - release hash 已由模板预填。
  - runId、桌面环境页、一键点击、真实安装请求、用户授权、executor enabled。
  - authorization ticket、run lock、fresh check、logs、checksum、allowlist、process seal。
  - 国内源优先、fallback、progress/logs/recovery、completion recheck、登录锁定/解锁。
  - 7 个 P0 item：webview2/git/python/node/npm/claude/codex。
  - diagnostics、install run snapshot、command log root。
  - 回到项目后的 accept 命令。
- `scripts/verify-vm-real-install-smoke-package.js`：
  - 要求 package 中存在 `EVIDENCE-CHECKLIST.md`。
  - 静态确认 checklist 覆盖 run id、gate evidence、login unlock、P0 item、diagnostics artifact 和 accept 命令。
- `docs/vm-real-install-smoke.md` 和 `scripts/verify-release-layout.js`：
  - 已接入 checklist 作为固定 VM handoff 交付物。

当前结论：
- VM 操作不再只靠模板 JSON；包内已有逐项 evidence 填写清单。

### 2026-06-08：新增 VM smoke handoff 报告

本轮目标：
- 把 VM 前最后的交付说明从聊天内容固化为 runtime 报告。
- 一条命令重新生成/验证 VM zip、刷新 P0 状态，并写出“复制哪些文件、hash 是什么、VM 里怎么跑、回来怎么验收”。
- 仍然不运行真实安装、不启动发布 exe。

完成内容：
- 新增 `scripts/write-vm-real-install-smoke-handoff-report.js`：
  - 运行 `pack-vm-real-install-smoke-package.js`。
  - 运行 `verify-vm-real-install-smoke-package-zip.js`。
  - 运行 `verify-p0-status-report.js`。
  - 读取 `PACKAGE-MANIFEST.json`、zip `.sha256` 和 `runtime/p0-status/p0-status.json`。
  - 写出：
    - `runtime/vm-real-install-smoke-handoff.json`
    - `runtime/vm-real-install-smoke-handoff.md`
- `docs/vm-real-install-smoke.md`：
  - 增加 handoff report 命令和报告路径。
- `scripts/verify-release-layout.js`：
  - 将 handoff report 脚本加入 release layout 必备输入。
  - 要求报告脚本重新生成 package、验证 zip、验证 P0 状态，并保留 “P0 remains blocked until valid VM evidence is accepted” 警告。

当前结论：
- VM 前可以直接运行 `node scripts/write-vm-real-install-smoke-handoff-report.js`，然后按 `runtime/vm-real-install-smoke-handoff.md` 复制文件进 VM。

补充修正：
- 新增 `scripts/verify-vm-real-install-smoke-handoff-report.js`：
  - 校验 handoff JSON/Markdown 存在。
  - 校验报告里的 P0 status、complete、blockers 与当前 `runtime/p0-status/p0-status.json` 一致。
  - 校验报告里的 zip hash 与当前 `.zip.sha256` 一致，防止报告过期。
  - 校验 copyToVm 三个文件的路径和大小与当前 runtime 文件一致。
  - 校验 release 文件清单与 `PACKAGE-MANIFEST.json` 一致。
  - 校验 Markdown 保留 VM helper、EVIDENCE-CHECKLIST、P0 blocker safety 文案。
- `scripts/write-vm-real-install-smoke-handoff-report.js` 写完报告后会立即运行该 verifier。
- `docs/vm-real-install-smoke.md` 和 `scripts/verify-release-layout.js` 已接入 handoff verifier。
### 2026-06-08: total-control prompt corrected for forward progress

This cycle removes the remaining wording that could make the total-control or helper conversations stay in reading, waiting, or report-only mode.

Changed:
- `AGENTS.md` and `AGENTS.txt`: unclear tasks now require reading the most relevant code/docs, splitting the issue into verifiable steps, and continuing safe progress.
- `docs/total-control-goal-prompt-v4.md`: default mode is now implementation and verification; helper conversations should return concrete changes, verification results, or concrete blockers.
- `PROJECT_CONTROL.md`: helper cycles now require immediate actionable implementation or verification, not status-only work.
- `docs/ai-workflow-prompt.md` and `.txt`: real install is described as gated through the desktop one-click authorization path, with first end-to-end smoke limited to a clean VM or disposable machine.

Verified:
- `node scripts\write-vm-real-install-smoke-handoff-report.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- Local/code-level P0 remains `9/10`.
- The only tracked blocker is `vm-real-install-smoke-required`.
- Next required action is the clean Windows VM desktop one-click real install smoke using `runtime/vm-real-install-smoke-handoff.md`.

### 2026-06-08: VM smoke handoff made operator-ready

This cycle tightened the final P0 handoff so the clean VM operator can follow it without guessing.

Changed:
- `scripts/write-vm-real-install-smoke-handoff-report.js`: VM steps now explicitly say to restore/use a clean Windows 10/11 VM, copy the three runtime files into the same VM folder, run the helper from PowerShell, use `ExecutionPolicy Bypass` only for the copied helper if needed, confirm helper `PASS`, launch `AI-Toolbox.exe` normally, record source/checksum/log/recheck evidence, save the filled evidence as `vm-real-install-smoke.json`, and run the accept script back in the developer project.
- `scripts/verify-vm-real-install-smoke-handoff-report.js`: now verifies the handoff report keeps the copy location, PowerShell fallback, normal launch mode, final evidence filename, and accept command.
- `docs/vm-real-install-smoke.md`: manual VM steps now match the generated handoff.

Verified:
- `node --check scripts\write-vm-real-install-smoke-handoff-report.js`
- `node --check scripts\verify-vm-real-install-smoke-handoff-report.js`
- `node scripts\write-vm-real-install-smoke-handoff-report.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current generated VM package:
- `runtime/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-package.zip.sha256`
- `runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- latest zip SHA-256: `9231557766f186c720548016d851df31da3bac890ee779ee1fa5e5f5b8f0a438`

Current conclusion:
- P0 is still `9/10`.
- The last missing proof is still a real desktop one-click install smoke in a clean Windows VM, followed by importing the filled evidence JSON with `scripts/accept-vm-real-install-smoke-evidence.js`.

### 2026-06-08: VM evidence writer added to smoke package

This cycle reduces the chance of the clean VM operator producing malformed evidence JSON.

Changed:
- `scripts/prepare-vm-real-install-smoke-package.js` now writes `WRITE-VM-SMOKE-EVIDENCE.ps1` into the VM package.
  - It reads `evidence/vm-real-install-smoke.template.json`.
  - It requires `RunId`, `Tester`, `DiagnosticsExportPath`, `InstallRunSnapshotPath`, and `CommandLogRoot`.
  - It fills VM/run/gate/flow/artifact fields, marks `verified=true`, and writes `evidence/vm-real-install-smoke.json`.
  - It does not launch `AI-Toolbox.exe`, run installers, download software, modify PATH, or touch system state.
- `README-VM-SMOKE.md` generated inside the package now explains that the package comes from the zip extraction and includes the evidence writer command.
- `scripts/verify-vm-real-install-smoke-package.js`, `scripts/verify-vm-real-install-smoke-package-zip.js`, `scripts/write-vm-real-install-smoke-handoff-report.js`, `scripts/verify-vm-real-install-smoke-handoff-report.js`, and `scripts/verify-release-layout.js` now require the evidence writer to remain present and non-executing.
- `docs/vm-real-install-smoke.md` now tells the VM operator to generate evidence with `WRITE-VM-SMOKE-EVIDENCE.ps1` instead of hand-editing the large JSON template.

Verified:
- `node --check scripts\prepare-vm-real-install-smoke-package.js`
- `node --check scripts\verify-vm-real-install-smoke-package.js`
- `node --check scripts\verify-vm-real-install-smoke-package-zip.js`
- `node --check scripts\write-vm-real-install-smoke-handoff-report.js`
- `node --check scripts\verify-vm-real-install-smoke-handoff-report.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\write-vm-real-install-smoke-handoff-report.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current generated VM package:
- `runtime/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-package.zip.sha256`
- `runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- latest zip SHA-256: `e101d7a0151ce35f4442d2c0c180db78fe5531776294030af023fbaba8edadff`

Current conclusion:
- P0 remains `9/10`.
- The remaining required work is still the real desktop one-click install smoke in a clean Windows VM, then import the generated `vm-real-install-smoke.json` with `scripts/accept-vm-real-install-smoke-evidence.js`.

### 2026-06-09: VM evidence guard requires explicit checklist confirmation

This cycle keeps the VM evidence helper convenient without letting it create a false P0 pass.

Changed:
- `scripts/write-vm-real-install-smoke-template.js` now includes `operatorConfirmedAllEvidenceChecked: false` in the template.
- `scripts/prepare-vm-real-install-smoke-package.js` now requires the VM operator to pass `-ConfirmAllEvidenceChecked` to `WRITE-VM-SMOKE-EVIDENCE.ps1`.
  - Without that switch, the helper throws and refuses to write verified evidence.
  - With that switch, it records `operatorConfirmedAllEvidenceChecked: true`.
  - It now writes UTF-8 without BOM so Node can import the returned JSON reliably.
- `scripts/write-p0-status-report.js` now requires `operatorConfirmedAllEvidenceChecked === true` before the VM evidence can complete P0.
  - It also tolerates UTF-8 BOM in externally returned JSON files.
- `scripts/accept-vm-real-install-smoke-evidence.js` also tolerates UTF-8 BOM before parsing a returned VM JSON file.
- Package, zip, handoff, release-layout verifiers now require the new confirmation guard and BOM-safe writer behavior.
- `docs/vm-real-install-smoke.md` and generated handoff now show `-ConfirmAllEvidenceChecked` in the VM evidence command.

Verified:
- `node --check scripts\write-vm-real-install-smoke-template.js`
- `node --check scripts\write-p0-status-report.js`
- `node --check scripts\accept-vm-real-install-smoke-evidence.js`
- `node --check scripts\prepare-vm-real-install-smoke-package.js`
- `node --check scripts\verify-vm-real-install-smoke-package.js`
- `node --check scripts\write-vm-real-install-smoke-handoff-report.js`
- `node --check scripts\verify-vm-real-install-smoke-handoff-report.js`
- `node scripts\write-vm-real-install-smoke-handoff-report.js`
- negative evidence test: a filled evidence file without `operatorConfirmedAllEvidenceChecked` stays blocked and reports `operator-confirmation-required`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-vm-real-install-smoke-handoff-report.js`

Current generated VM package:
- `runtime/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-package.zip.sha256`
- `runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- latest zip SHA-256: `d6fa18a9b73bd335fcca6fadd6186f24bd1eea3af358ba137f31ed0a8d72bef5`

Current conclusion:
- P0 remains `9/10`.
- Valid VM evidence now requires both real run fields and explicit operator confirmation after completing `EVIDENCE-CHECKLIST.md`.

### 2026-06-09: VM evidence fixture verifier covers complete and blocked paths

This cycle added a local non-installing fixture verifier for the final VM evidence gate.

Changed:
- Added `scripts/verify-vm-real-install-smoke-evidence-fixtures.js`.
  - It generates a release-hash-prefilled template into a temporary runtime fixture folder.
  - It writes a valid fixture evidence file with `operatorConfirmedAllEvidenceChecked: true`.
  - It verifies that valid fixture evidence makes the P0 report preview reach `p0-complete` and `10/10`.
  - It writes an invalid fixture evidence file with `operatorConfirmedAllEvidenceChecked: false`.
  - It verifies that missing operator confirmation keeps P0 at `blocked-by-vm-real-install-smoke` and reports `operator-confirmation-required`.
  - It runs `verify-p0-status-report.js` afterward so the default project report returns to `9/10` without real VM evidence.
- `scripts/verify-release-layout.js` now requires this fixture verifier and checks that it covers both the valid preview path and the missing-confirmation blocked path.

Verified:
- `node --check scripts\verify-vm-real-install-smoke-evidence-fixtures.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-evidence-fixtures.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-vm-real-install-smoke-handoff-report.js`

Current conclusion:
- The final VM evidence gate now has both positive and negative local fixture coverage.
- P0 still requires real clean-VM evidence before it can be considered complete.

### 2026-06-09: VM extract helper verifies package file hashes

This cycle strengthened the VM copy/extract step before the real smoke can start.

Changed:
- `scripts/pack-vm-real-install-smoke-package.js` now writes a stronger `runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`.
  - The helper still verifies `vm-real-install-smoke-package.zip` against `.zip.sha256`.
  - After extraction, it reads `SHA256SUMS.txt`.
  - It verifies every listed package file hash.
  - It rejects unsafe paths in `SHA256SUMS.txt`.
  - It still does not launch `AI-Toolbox.exe`.
- `scripts/verify-vm-real-install-smoke-package-zip.js` now statically requires the helper to verify `SHA256SUMS.txt`, reject hash mismatches, reject unsafe paths, and remain non-launching.
- `scripts/verify-release-layout.js` now requires the stronger VM helper behavior.
- `docs/vm-real-install-smoke.md` now states that the helper verifies both the zip hash and extracted package file hashes before the app is launched manually.

Verified:
- `node --check scripts\pack-vm-real-install-smoke-package.js`
- `node --check scripts\verify-vm-real-install-smoke-package-zip.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\write-vm-real-install-smoke-handoff-report.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-vm-real-install-smoke-evidence-fixtures.js`

Current generated VM package:
- `runtime/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-package.zip.sha256`
- `runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- latest zip SHA-256: `089dfd61537a62a8893a0ba0dcceef5fbcbb8627c28345e70e1aeccc138164a4`

Current conclusion:
- The VM handoff now verifies the copied zip and the extracted release files before the operator can manually launch the app.
- P0 remains `9/10` until a real clean-VM desktop one-click install smoke evidence JSON is accepted.

### 2026-06-09: VM smoke evidence is bound to the current package zip

This cycle removed the remaining "look-only" drift from control prompts and strengthened the final VM evidence gate.

Changed:
- `docs/total-control-goal-prompt-v4.md`, `AGENTS.md`, `AGENTS.txt`, `docs/ai-workflow-prompt.md`, `docs/ai-workflow-prompt.txt`, and `PROJECT_CONTROL.md` now say that reading/checking is only a short setup step. The default work mode is to implement, verify, and hand back executable progress.
- `scripts/write-vm-real-install-smoke-template.js` now includes `package.zipSha256`, initially empty.
- `scripts/pack-vm-real-install-smoke-package.js` now writes `PACKAGE-ZIP-SHA256.txt` inside the VM extraction directory after the zip hash is verified.
- `scripts/prepare-vm-real-install-smoke-package.js` now makes `WRITE-VM-SMOKE-EVIDENCE.ps1` require `PACKAGE-ZIP-SHA256.txt` and copy that verified value into `package.zipSha256`.
- `scripts/write-p0-status-report.js` now reads `runtime/vm-real-install-smoke-package.zip.sha256` and rejects VM evidence whose `package.zipSha256` does not match the current package zip.
- `scripts/verify-vm-real-install-smoke-evidence-fixtures.js` now proves both paths:
  - a valid fixture bound to the current package zip can preview `p0-complete` and `10/10`;
  - stale/wrong package zip evidence stays blocked with `package-zip-sha256-mismatch`.
- `scripts/verify-vm-real-install-smoke-package.js`, `scripts/verify-vm-real-install-smoke-package-zip.js`, `scripts/verify-release-layout.js`, and `docs/vm-real-install-smoke.md` now enforce and document the package zip evidence binding.

Verified:
- `node --check scripts\write-vm-real-install-smoke-template.js`
- `node --check scripts\pack-vm-real-install-smoke-package.js`
- `node --check scripts\prepare-vm-real-install-smoke-package.js`
- `node --check scripts\write-p0-status-report.js`
- `node --check scripts\verify-vm-real-install-smoke-package.js`
- `node --check scripts\verify-vm-real-install-smoke-package-zip.js`
- `node --check scripts\verify-vm-real-install-smoke-evidence-fixtures.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-package.js`
- `node scripts\verify-vm-real-install-smoke-package-zip.js`
- `node scripts\verify-vm-real-install-smoke-handoff-report.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-vm-real-install-smoke-evidence-fixtures.js`
- `node scripts\write-vm-real-install-smoke-handoff-report.js`

Current generated VM package:
- `runtime/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-package.zip.sha256`
- `runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- latest zip SHA-256: `0e9aa78d9c2cf72a7621855b1197e9e47ffe7485da6b49462400ebe76d4c251f`

Current conclusion:
- P0 remains `9/10`.
- The only blocker is still `vm-real-install-smoke-required`.
- Returned VM evidence must now prove it came from the current generated VM package zip, not only from matching release files.

### 2026-06-09: VM smoke transfer folder for operator handoff

This cycle made the final clean-VM smoke easier to run without hand-picking files from `runtime`.

Changed:
- Added `scripts/stage-vm-real-install-smoke-transfer.js`.
  - Regenerates the VM package and handoff.
  - Copies the zip, `.sha256`, extraction helper, handoff Markdown/JSON, and a short `README-TRANSFER.md` into `runtime/vm-real-install-smoke-transfer`.
  - Keeps the output inside `runtime`.
  - Does not launch the app, download software, or run real install.
- Added `scripts/verify-vm-real-install-smoke-transfer.js`.
  - Confirms staged files match the current runtime artifacts.
  - Confirms the staged zip matches its `.sha256`.
  - Confirms the transfer README preserves the VM-only safety flow and evidence return command.
- `scripts/verify-release-layout.js` now requires the transfer staging and verifier scripts.
- `docs/vm-real-install-smoke.md` now recommends copying the whole `runtime/vm-real-install-smoke-transfer` folder into the VM.

Verified:
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`
- `node scripts\verify-vm-real-install-smoke-transfer.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/README-TRANSFER.md`
- `runtime/vm-real-install-smoke-transfer/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.md`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.json`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip.sha256`
- latest zip SHA-256: `fe231a6bdb74b2bfbba9fc5d49f303ba6777b7926f92a07aa3e56034e323fcfb`

Current conclusion:
- P0 remains `9/10`.
- The next real action is to copy `runtime/vm-real-install-smoke-transfer` into a clean Windows VM and run the smoke there.

### 2026-06-09: VM evidence collection command after the returned smoke folder

This cycle made the post-VM evidence import path shorter.

Changed:
- Added `scripts/collect-vm-real-install-smoke-evidence.js`.
  - Defaults to `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package/evidence/vm-real-install-smoke.json`.
  - Also accepts an explicit evidence JSON path.
  - Reuses `scripts/accept-vm-real-install-smoke-evidence.js` for strict preview validation and final import.
  - Requires `verified=true`, `operatorConfirmedAllEvidenceChecked=true`, and `package.zipSha256`.
  - Does not launch `AI-Toolbox.exe`, download software, or run real install.
- Added `scripts/verify-vm-real-install-smoke-evidence-collection.js`.
  - Statically verifies the collector default path, strict accept-script reuse, package hash binding, operator confirmation, UTF-8 BOM tolerance, and non-launch safety.
- `scripts/stage-vm-real-install-smoke-transfer.js` now writes `README-TRANSFER.md` with the new collection commands:
  - `node scripts\collect-vm-real-install-smoke-evidence.js`
  - `node scripts\collect-vm-real-install-smoke-evidence.js C:\path\to\vm-real-install-smoke.json`
- `scripts/verify-vm-real-install-smoke-transfer.js` and `scripts/verify-release-layout.js` now require the collection flow.
- `docs/vm-real-install-smoke.md` now documents collecting evidence from the returned transfer folder.

Verified:
- `node --check scripts\collect-vm-real-install-smoke-evidence.js`
- `node --check scripts\verify-vm-real-install-smoke-evidence-collection.js`
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`
- `node scripts\verify-vm-real-install-smoke-evidence-collection.js`
- `node scripts\verify-vm-real-install-smoke-transfer.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/README-TRANSFER.md`
- `runtime/vm-real-install-smoke-transfer/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.md`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.json`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip.sha256`
- latest zip SHA-256: `7bbac63529ed61853ea22ab77ddbc982a1d395a1918e71b9afc0f49514141045`

Current conclusion:
- P0 remains `9/10`.
- The real VM smoke can now be run from the transfer folder, and the returned evidence can be collected with one project command after the VM run.

### 2026-06-09: Evidence collection fixture proves the return path

This cycle fixed and verified the post-VM evidence import path.

Changed:
- `scripts/accept-vm-real-install-smoke-evidence.js` no longer runs `verify-p0-status-report.js` after accepting valid evidence.
  - `verify-p0-status-report.js` intentionally asserts the no-evidence default state remains `blocked-by-vm-real-install-smoke`.
  - After valid evidence is accepted, the correct final verifier is `verify-vm-real-install-smoke-evidence.js`, which proves `p0-complete`.
- Added `scripts/verify-vm-real-install-smoke-evidence-collection-fixtures.js`.
  - Builds current VM smoke package/template fixtures.
  - Creates a valid returned evidence JSON.
  - Runs `scripts/collect-vm-real-install-smoke-evidence.js` against that JSON.
  - Proves the collector can drive the P0 report to `p0-complete` and `10/10`.
  - Covers the missing-evidence failure path.
  - Removes fixture evidence from `runtime/p0-status/vm-real-install-smoke.json`.
  - Restores the default report to `blocked-by-vm-real-install-smoke` and `9/10`.
- `scripts/verify-release-layout.js` now requires this collection fixture verifier.
- The transfer folder was regenerated after the fixture run so the VM handoff zip/hash are current.

Verified:
- `node --check scripts\verify-vm-real-install-smoke-evidence-collection-fixtures.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-evidence-collection-fixtures.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/README-TRANSFER.md`
- `runtime/vm-real-install-smoke-transfer/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.md`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.json`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip.sha256`
- latest zip SHA-256: `0d51c6d96696c90bddf1f02ead2735b1a1593bffcb60758f34c22c779c9899ab`

Current conclusion:
- P0 remains `9/10`.
- The post-VM return path is now fixture-proven: valid returned evidence can complete P0, and the fixture verifier cleans itself back to the default blocked state.

### 2026-06-09: One-command VM smoke readiness verifier

This cycle made the pre-VM local verification order explicit and repeatable.

Changed:
- Added `scripts/verify-vm-real-install-smoke-ready.js`.
  - Runs collection fixture coverage first.
  - Runs VM evidence fixture coverage.
  - Regenerates the final `runtime/vm-real-install-smoke-transfer` folder after fixture scripts mutate/clean runtime package artifacts.
  - Verifies the final transfer folder.
  - Verifies release layout.
  - Verifies P0 remains `blocked-by-vm-real-install-smoke` and `9/10` until real VM evidence returns.
- `scripts/verify-release-layout.js` now requires the ready verifier.
- `docs/vm-real-install-smoke.md` now documents the one-command readiness check:
  - `node scripts\verify-vm-real-install-smoke-ready.js`

Why:
- The collection fixture intentionally creates and removes fixture evidence/package artifacts.
- Running transfer verification in parallel with fixture verification can fail on temporary runtime cleanup.
- The ready verifier encodes the safe order: fixture checks first, final transfer regeneration last.

Verified:
- `node --check scripts\verify-vm-real-install-smoke-ready.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-ready.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/README-TRANSFER.md`
- `runtime/vm-real-install-smoke-transfer/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.md`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.json`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip.sha256`
- latest zip SHA-256: `1583700f6be569ca77fab8459235ef58d7b23a4c20edf90f5c05faf6bf83f76f`

Current conclusion:
- P0 remains `9/10`.
- The local readiness bundle is now generated and verified by one command.
- The next action remains the real clean-VM desktop one-click install smoke.

### 2026-06-09: VM evidence writer requires grouped confirmations

This cycle strengthened the evidence generated inside the clean VM.

Changed:
- `scripts/prepare-vm-real-install-smoke-package.js` now generates `WRITE-VM-SMOKE-EVIDENCE.ps1` with grouped confirmation switches:
  - `-ConfirmGateEvidenceChecked`
  - `-ConfirmFlowEvidenceChecked`
  - `-ConfirmItemEvidenceChecked`
  - `-ConfirmArtifactsCollected`
  - `-ConfirmAllEvidenceChecked`
- The VM evidence writer fails unless all grouped confirmation switches are present.
- The generated `README-VM-SMOKE.md`, `EVIDENCE-CHECKLIST.md`, and `docs/vm-real-install-smoke.md` now show the expanded command and explain the grouped confirmations.
- `scripts/verify-vm-real-install-smoke-package.js` now requires the grouped confirmation switches and their fail-closed checks.
- `scripts/verify-release-layout.js` now requires the grouped confirmation contract.

Why:
- The evidence JSON contains many `true` fields for gates, flow, item results, and artifacts.
- A single `-ConfirmAllEvidenceChecked` switch made it too easy to generate evidence after only a shallow check.
- The grouped switches force the VM operator to explicitly acknowledge each evidence group before the JSON is generated.

Verified:
- `node --check scripts\prepare-vm-real-install-smoke-package.js`
- `node --check scripts\verify-vm-real-install-smoke-package.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-ready.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/README-TRANSFER.md`
- `runtime/vm-real-install-smoke-transfer/VERIFY-AND-EXTRACT-VM-SMOKE.ps1`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.md`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-handoff.json`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip.sha256`
- latest zip SHA-256: `7118d47e02fcae8f147c1ed53ec259aff6d2e8cd6ff05fb2a55d5e858623b0e8`

Current conclusion:
- P0 remains `9/10`.
- The VM evidence generator is stricter and less likely to produce a false positive evidence JSON.
- The next action remains the real clean-VM desktop one-click install smoke.

### 2026-06-09: Total-control prompt now forbids status-loop work

This cycle removed the remaining total-control behavior that could keep the project stuck in read-only review, status reporting, or waiting for Git/VM/user intervention.

Changed:
- `docs/total-control-goal-prompt-v4.md` now explicitly forbids treating read-only review, status reporting, waiting for Git, or waiting for VM evidence as the default deliverable.
- The helper conversation contract now defaults to editable/verifiable progress, not read-only audit.
- VM smoke is called out as an active delivery track: every control cycle must either refresh the transfer, improve START/FINISH helpers, improve evidence validation, improve collection, dispatch a focused verification conversation, or give the user command-level VM steps.
- `docs/current-active-goal.md` now states the current stage as P0 `9/10`, with the only remaining item being clean Windows VM real one-click install smoke.

Added:
- `scripts/next-p0-vm-smoke-action.js`.
  - Runs `scripts/verify-vm-real-install-smoke-ready.js`.
  - Regenerates and verifies the final `runtime/vm-real-install-smoke-transfer` folder.
  - Prints the exact folder to copy into the VM, the START/FINISH helpers, and the post-VM collection command.
- `scripts/verify-total-control-progress-contract.js`.
  - Rejects old total-control wording such as "先审计，后实现", "只读审计对话", and "完成后必须停止并汇报".
  - Requires the total-control prompt and active goal to keep VM smoke as an active handoff track, not a waiting state.
  - Requires `PROJECT_CONTROL.md` to record that helper conversations must not be created under the parent directory when the child project is not available as a saved project.
- `scripts/verify-release-layout.js` now requires this next-action script so the VM handoff entry point cannot disappear silently.
- `scripts/verify-release-layout.js` now also requires the total-control progress contract verifier.

Verified:
- `node --check scripts\next-p0-vm-smoke-action.js`
- `node --check scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\next-p0-vm-smoke-action.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer`
- latest zip SHA-256: `d2ecf4a225f446a5aa185de48cf6f52100396f753718e80d4e356a86a7a5e8c8`

Current conclusion:
- P0 remains `9/10`.
- The next local command is now explicit: `node scripts\next-p0-vm-smoke-action.js`.
- The next external action is to copy `runtime/vm-real-install-smoke-transfer` into a clean Windows VM and run `START-HERE-VM-SMOKE.cmd`.
- Creating visible helper conversations must target `C:\Users\MSI\Desktop\aiAIgzx`; do not create parent-directory or old-workspace helper conversations and pretend they are correctly scoped.

### 2026-06-09: VM transfer now has a double-click finish helper

This cycle improved the actual VM operator handoff instead of only reporting the remaining VM blocker.

Changed:
- `scripts/stage-vm-real-install-smoke-transfer.js` now writes `FINISH-HERE-VM-SMOKE.cmd` beside the existing PowerShell finish helper.
  - Double-clicking it without arguments prints the required command shape and pauses.
  - Passing the same evidence arguments wraps `FINISH-HERE-VM-SMOKE.ps1`.
  - It does not launch `AI-Toolbox.exe` and does not run installation.
- `scripts/verify-vm-real-install-smoke-transfer.js` now requires the finish `.cmd` wrapper and verifies it is fail-closed without arguments.
- `scripts/verify-release-layout.js` now requires both transfer generation and transfer verification to cover `FINISH-HERE-VM-SMOKE.cmd`.
- `docs/vm-real-install-smoke.md` documents the double-click finish wrapper.

Verified:
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-ready.js`
- `node scripts\verify-release-layout.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/START-HERE-VM-SMOKE.cmd`
- `runtime/vm-real-install-smoke-transfer/START-HERE-VM-SMOKE.ps1`
- `runtime/vm-real-install-smoke-transfer/FINISH-HERE-VM-SMOKE.cmd`
- `runtime/vm-real-install-smoke-transfer/FINISH-HERE-VM-SMOKE.ps1`
- `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package.zip`
- latest zip SHA-256: `4e0f874d59b55a191e9f84d5069c59e694eb4d0f55ec0bf869e194b99c1d87c8`

Current conclusion:
- P0 remains `9/10`.
- The clean VM operator now has double-click style helpers for both start and finish.
- The next external action is still the real clean-VM desktop one-click install smoke.

### 2026-06-09: VM transfer now has guided evidence collection

This cycle made the post-run evidence collection easier for the VM operator.

Changed:
- `scripts/stage-vm-real-install-smoke-transfer.js` now writes:
  - `FINISH-HERE-VM-SMOKE-GUIDED.ps1`
  - `FINISH-HERE-VM-SMOKE-GUIDED.cmd`
- The guided finish helper prompts for:
  - run id
  - tester
  - VM provider/name/OS
  - diagnostics zip path
  - install run snapshot path
  - command log folder
  - grouped evidence confirmations
- The guided helper requires the operator to type `YES` for each evidence group before calling the strict `FINISH-HERE-VM-SMOKE.ps1` helper.
- It does not launch `AI-Toolbox.exe` and does not run installation.
- `scripts/verify-vm-real-install-smoke-transfer.js`, `scripts/verify-release-layout.js`, and `docs/vm-real-install-smoke.md` now require/document the guided finish path.
- `scripts/next-p0-vm-smoke-action.js` now tells the operator to prefer `FINISH-HERE-VM-SMOKE-GUIDED.cmd` after the real run.

Verified:
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`
- `node scripts\verify-vm-real-install-smoke-transfer.js`
- `node scripts\verify-release-layout.js`
- `node --check scripts\next-p0-vm-smoke-action.js`

Current generated transfer folder includes:
- `runtime/vm-real-install-smoke-transfer/FINISH-HERE-VM-SMOKE-GUIDED.cmd`
- `runtime/vm-real-install-smoke-transfer/FINISH-HERE-VM-SMOKE-GUIDED.ps1`
- latest zip SHA-256 after staging: `ed22dd1039a47da8782baa923ba23e369a1d43caaa6a368d6c9b31cc73526038`

Current conclusion:
- P0 remains `9/10`.
- The VM operator now has a guided post-run evidence path, reducing the chance of malformed or incomplete evidence.
- The next external action remains the clean Windows VM desktop one-click install smoke.

### 2026-06-09: Evidence collector accepts returned transfer folders

This cycle improved the post-VM return path.

Changed:
- `scripts/collect-vm-real-install-smoke-evidence.js` now accepts either:
  - no argument, using the default `runtime/vm-real-install-smoke-transfer`
  - a direct `vm-real-install-smoke.json` path
  - a returned transfer folder path
- When given a folder, the collector now checks:
  - `<folder>\vm-real-install-smoke.json`
  - `<folder>\vm-real-install-smoke-package\evidence\vm-real-install-smoke.json`
- The error message now explicitly tells the operator they can pass the returned transfer folder.
- `scripts/verify-vm-real-install-smoke-evidence-collection.js` now verifies directory-argument support.
- `scripts/verify-vm-real-install-smoke-evidence-collection-fixtures.js` now covers:
  - direct JSON collection
  - returned transfer folder with root evidence
  - returned transfer folder with package evidence
  - missing returned folder evidence failure
- `scripts/verify-release-layout.js` now requires the directory-argument collector contract.

Verified:
- `node --check scripts\collect-vm-real-install-smoke-evidence.js`
- `node --check scripts\verify-vm-real-install-smoke-evidence-collection-fixtures.js`
- `node scripts\verify-vm-real-install-smoke-evidence-collection.js`
- `node scripts\verify-vm-real-install-smoke-evidence-collection-fixtures.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- P0 remains `9/10`.
- After the clean VM run, the operator can bring back the entire transfer folder and run:
  - `node scripts\collect-vm-real-install-smoke-evidence.js C:\path\to\vm-real-install-smoke-transfer`
- The collector still rejects missing evidence and does not launch the desktop app.

### 2026-06-09: Project-side guided evidence collector added

This cycle added a prompted return-path helper on the developer project side.

Changed:
- Added `scripts/collect-vm-real-install-smoke-evidence-guided.js`.
  - Prompts for either the returned transfer folder or a direct evidence JSON path.
  - Pressing Enter uses the default `runtime/vm-real-install-smoke-transfer` folder.
  - Normalizes quoted pasted Windows paths.
  - Previews likely evidence candidates before delegating to the strict collector.
  - Delegates to `scripts/collect-vm-real-install-smoke-evidence.js` for all validation and acceptance.
  - Does not launch the desktop app or run installation.
- Added `scripts/verify-vm-real-install-smoke-evidence-guided-collector.js`.
- `scripts/verify-release-layout.js` now requires the guided collector and its verifier.
- `scripts/next-p0-vm-smoke-action.js` now recommends the guided collector after the VM run.
- `docs/vm-real-install-smoke.md` now documents the guided collector as the preferred returned-evidence import flow.

Verified:
- `node --check scripts\collect-vm-real-install-smoke-evidence-guided.js`
- `node --check scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node --check scripts\next-p0-vm-smoke-action.js`

Current conclusion:
- P0 remains `9/10`.
- The VM-side finish and project-side evidence import are both guided now:
  - VM side: `FINISH-HERE-VM-SMOKE-GUIDED.cmd`
  - project side: `node scripts\collect-vm-real-install-smoke-evidence-guided.js`
- The only remaining P0 proof is still the real clean Windows VM desktop one-click install smoke.

### 2026-06-09: Transfer folder now includes short next-action file

This cycle added a short operator-facing action file to reduce friction in the VM handoff folder.

Changed:
- `scripts/stage-vm-real-install-smoke-transfer.js` now writes `NEXT-ACTION.txt` to the transfer folder root.
- `NEXT-ACTION.txt` gives the shortest path:
  - copy the folder into a clean VM
  - run `START-HERE-VM-SMOKE.cmd`
  - launch `vm-real-install-smoke-package\release\AI-Toolbox.exe`
  - run the real one-click smoke
  - run `FINISH-HERE-VM-SMOKE-GUIDED.cmd`
  - bring the folder back
  - run `node scripts\collect-vm-real-install-smoke-evidence-guided.js`
- `scripts/verify-vm-real-install-smoke-transfer.js` now requires `NEXT-ACTION.txt` and checks that it contains the current package hash and the guided start/finish/collect flow.
- `scripts/verify-release-layout.js` now requires the short next-action file contract.

Verified:
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-transfer.js`
- `node scripts\verify-p0-status-report.js`

Current generated transfer folder includes:
- `runtime/vm-real-install-smoke-transfer/NEXT-ACTION.txt`
- latest zip SHA-256 after staging: `4f772b787c8c16fb3f2297bfcb8e342236124c84b734984752a736f21277b3c6`

Current conclusion:
- P0 remains `9/10`.
- The VM transfer folder now opens with a concise next-action file plus detailed README/handoff files.
- The next external action remains the clean Windows VM desktop one-click install smoke.

### 2026-06-09: Project root now has double-click evidence collector

This cycle made the post-VM project-side collection path accessible without typing a Node command.

Changed:
- Added `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd` at the project root.
  - Double-clicking it runs `scripts\collect-vm-real-install-smoke-evidence-guided.js`.
  - It keeps the console open with `pause`.
  - It does not launch `AI-Toolbox.exe` and does not run installation.
- `scripts/verify-vm-real-install-smoke-evidence-guided-collector.js` now verifies the `.cmd` wrapper.
- `scripts/verify-release-layout.js` now requires the project-root `.cmd` wrapper.
- `scripts/next-p0-vm-smoke-action.js` now recommends double-clicking `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd` after the VM run.
- `docs/vm-real-install-smoke.md` now documents the double-click collector.

Verified:
- `node scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node --check scripts\verify-release-layout.js`
- `node --check scripts\next-p0-vm-smoke-action.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-total-control-progress-contract.js`

Current conclusion:
- P0 remains `9/10`.
- After a clean VM run, the project-side return path can now be:
  - double-click `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd`
  - press Enter for the default returned transfer folder, or paste a returned folder/JSON path
- The only remaining proof is still the real clean Windows VM desktop one-click install smoke.

### 2026-06-09: Total-control prompt blocks look-only drift and refreshes VM handoff

This cycle removed another source of project drift: temporary "look only" instructions can no longer become the default total-control behavior.

Changed:
- `docs/total-control-goal-prompt-v4.md` now says temporary requests such as "只看代码" or "不要改某个参考目录" apply only to that temporary target.
- The total-control prompt now requires action immediately after recap; a cycle with no code, script, verification, transfer refresh, conversation dispatch, or user-executable step is treated as failed.
- The total-control cycle now requires an explicit helper conversation count: `0`, `1`, or `2 to 4`.
- `PROJECT_CONTROL.md` now records that if helper conversations cannot be created in the canonical child project, the correct count is `0` and total-control must keep moving directly in `C:\Users\MSI\Desktop\aiAIgzx`.
- `scripts/verify-total-control-progress-contract.js` now verifies the anti-look-only contract, the explicit helper count rule, and the child-project scoping fallback.
- `scripts/verify-release-layout.js` now requires the updated total-control progress contract.
- Regenerated and verified `runtime/vm-real-install-smoke-transfer`.

Verified:
- `node --check scripts\verify-total-control-progress-contract.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-release-layout.js`
- `node scripts\next-p0-vm-smoke-action.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/NEXT-ACTION.txt`
- latest zip SHA-256 after staging: `c7adfdcb2b121ee86852c32f490d46cca707fcdc53baaaa2dee991b4dbce8b38`

Current conclusion:
- P0 remains `9/10`; the only blocker is still `vm-real-install-smoke-required`.
- No helper conversation was created this cycle because helper work must be scoped to the canonical project directory. Per the updated rule, helper conversation count for this cycle was `0`, and total-control continued direct project work instead.
- The next external action is still the clean Windows VM desktop one-click install smoke using `runtime/vm-real-install-smoke-transfer`.

### 2026-06-09: Project root VM handoff starter added

This cycle reduced the pre-VM handoff friction for the operator.

Changed:
- Added `START-P0-VM-SMOKE-HANDOFF.cmd` at the project root.
  - Double-clicking it runs `scripts\next-p0-vm-smoke-action.js`.
  - It refreshes and verifies the VM smoke transfer folder.
  - It prints the exact folder to copy into the clean VM.
  - It keeps the console open with `pause`.
  - It does not launch `AI-Toolbox.exe` and does not run installation.
- `scripts/verify-release-layout.js` now requires the root handoff starter and verifies its safety text and next-action delegation.
- `docs/vm-real-install-smoke.md` now documents the double-click handoff starter as the easiest pre-VM project-side entry.
- Regenerated and verified `runtime/vm-real-install-smoke-transfer`.

Verified:
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-release-layout.js`
- `node scripts\next-p0-vm-smoke-action.js`
- `node scripts\verify-p0-status-report.js`
- Confirmed `runtime\p0-status\vm-real-install-smoke.json` does not exist after fixture checks.

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/NEXT-ACTION.txt`
- latest zip SHA-256 after staging: `38b6ed7a5334cfad75d97733220a5a69273c46496ae0ae40bc6d293fd2729fcc`

Current conclusion:
- P0 remains `9/10`; the only blocker is still the real clean Windows VM desktop one-click install smoke.
- The next operator action on the project machine can now start by double-clicking `START-P0-VM-SMOKE-HANDOFF.cmd`, then copying the printed `runtime/vm-real-install-smoke-transfer` folder into the VM.

### 2026-06-09: VM transfer copier added

This cycle made it easier to move the verified VM smoke transfer folder into a VM shared folder, removable drive, or other handoff location.

Changed:
- Added `scripts/copy-vm-real-install-smoke-transfer.js`.
  - Runs `scripts\verify-vm-real-install-smoke-ready.js` before copying.
  - Copies `runtime\vm-real-install-smoke-transfer` to `<destination>\vm-real-install-smoke-transfer`.
  - Runs `scripts\verify-vm-real-install-smoke-transfer.js <copied-transfer-folder>` after copying.
  - Rejects destinations inside the project folder.
  - Does not launch `AI-Toolbox.exe` and does not run installation.
- Added `COPY-P0-VM-SMOKE-TRANSFER.cmd` at the project root.
  - Prompts for a destination folder when no argument is provided.
  - Keeps the console open with `pause`.
  - Calls the safe Node copier.
- Added `scripts/verify-vm-real-install-smoke-transfer-copier.js`.
  - Verifies the copier script and `.cmd` safety contract.
  - Copies to a temporary project-external fixture folder, verifies the copied transfer, then removes the fixture.
  - Verifies project-internal destinations are rejected.
- `scripts/verify-release-layout.js` now requires the copier and verifier.
- `docs/vm-real-install-smoke.md` now documents `COPY-P0-VM-SMOKE-TRANSFER.cmd` as the project-side copy helper.

Verified:
- `node --check scripts\copy-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer-copier.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-transfer-copier.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- Confirmed the temporary copy fixture was removed.
- Confirmed `runtime\p0-status\vm-real-install-smoke.json` does not exist after fixture checks.

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/NEXT-ACTION.txt`
- latest zip SHA-256 after staging: `61db357fbffbc9746cb9168934fea4e77ccb5486bd5515c0d0dad386100ef0c9`

Current conclusion:
- P0 remains `9/10`; the only blocker is still the real clean Windows VM desktop one-click install smoke.
- The next operator action can either double-click `START-P0-VM-SMOKE-HANDOFF.cmd` to refresh/print the folder, or double-click `COPY-P0-VM-SMOKE-TRANSFER.cmd` to copy the verified transfer folder into a VM shared folder/removable drive.

### 2026-06-09: Transfer copier now protects returned VM evidence

This cycle fixed a real operator-risk edge case in the VM transfer copier.

Changed:
- `scripts/copy-vm-real-install-smoke-transfer.js` now refuses to overwrite a destination transfer folder if it already contains returned VM evidence:
  - `<destination>\vm-real-install-smoke-transfer\vm-real-install-smoke.json`
  - `<destination>\vm-real-install-smoke-transfer\vm-real-install-smoke-package\evidence\vm-real-install-smoke.json`
- The copier checks for returned evidence before refreshing local transfer artifacts and again immediately before copying.
- The error message tells the operator to collect evidence first with `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd`, or choose a new empty destination folder.
- `scripts/verify-vm-real-install-smoke-transfer-copier.js` now proves:
  - normal copy still works
  - project-internal destinations are rejected
  - returned evidence is not overwritten
  - the evidence guard fails before refreshing transfer artifacts
- `scripts/verify-release-layout.js` now requires the evidence overwrite guard.
- `docs/vm-real-install-smoke.md` now documents the evidence overwrite protection.

Verified:
- `node --check scripts\copy-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer-copier.js`
- `node scripts\verify-vm-real-install-smoke-transfer-copier.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- Confirmed temporary copier fixture folders were removed.
- Confirmed `runtime\p0-status\vm-real-install-smoke.json` does not exist after fixture checks.

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/NEXT-ACTION.txt`
- latest zip SHA-256 after staging: `7c089c7d2b42bb854e6c32a4892f12e1141e0f6b9190f2169f64c150effb3a2b`

Current conclusion:
- P0 remains `9/10`; the only blocker is still the real clean Windows VM desktop one-click install smoke.
- It is now safer to reuse the copy helper because it will not erase returned evidence from a previous VM run.

### 2026-06-09: VM evidence artifact finder added

This cycle reduced the most likely VM-side evidence collection friction after the real one-click install smoke.

Changed:
- `scripts/stage-vm-real-install-smoke-transfer.js` now writes:
  - `FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1`
  - `FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd`
- The finder scans likely Windows runtime roots such as `%APPDATA%\AI工具箱`, `%LOCALAPPDATA%\AI工具箱`, diagnostics, install-run snapshots, command logs, and app log candidates.
- It writes `FOUND-VM-SMOKE-EVIDENCE-ARTIFACTS.json` into the returned transfer folder so the VM operator can paste the newest candidate paths into `FINISH-HERE-VM-SMOKE-GUIDED.cmd`.
- It is read-only: it does not launch `AI-Toolbox.exe`, run installation, download software, or modify the system.
- `scripts/verify-vm-real-install-smoke-transfer.js`, `scripts/verify-release-layout.js`, `scripts/next-p0-vm-smoke-action.js`, and `docs/vm-real-install-smoke.md` now require/document the finder.
- `docs/total-control-goal-prompt-v4.md`, `docs/current-active-goal.md`, `PROJECT_CONTROL.md`, and `scripts/verify-total-control-progress-contract.js` now make it explicit that total-control cannot end a cycle by only restating missing VM evidence; each cycle must reduce operator friction or evidence risk.

Verified:
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node --check scripts\verify-total-control-progress-contract.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`
- `node scripts\verify-vm-real-install-smoke-transfer.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-p0-status-report.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd`
- `runtime/vm-real-install-smoke-transfer/FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1`
- latest zip SHA-256 after staging: `ee330ef5252913b8c94d124f459a58911eb5e285865bf544b500e3d08aa1c2dc`

Current conclusion:
- P0 remains `9/10`; `runtime\p0-status\vm-real-install-smoke.json` still does not exist.
- Next operator action in the VM is now clearer: run the real desktop one-click smoke, optionally double-click `FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd` to locate artifact paths, then double-click `FINISH-HERE-VM-SMOKE-GUIDED.cmd` and bring the whole transfer folder back.

### 2026-06-09: Guided VM finish now uses finder defaults

This cycle reduced VM evidence entry friction further: the guided finish helper no longer depends on the operator manually copying every artifact path from the finder output.

Changed:
- `scripts/stage-vm-real-install-smoke-transfer.js` now writes `FINISH-HERE-VM-SMOKE-GUIDED.ps1` with artifact default loading.
- The guided finish helper reads `FOUND-VM-SMOKE-EVIDENCE-ARTIFACTS.json` from the transfer folder when it exists.
- It selects the newest:
  - `diagnostics-export-candidate`
  - `install-run-snapshot-candidate`
  - `command-log-root-candidate`
- The prompts for diagnostics export path, install run snapshot path, and command log root now show those defaults; pressing Enter accepts the shown value.
- `scripts/verify-vm-real-install-smoke-transfer.js` and `scripts/verify-release-layout.js` now require the finder-default contract.
- `docs/vm-real-install-smoke.md` now documents that the guided finish helper can reuse finder defaults.

Verified:
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`
- `node scripts\verify-vm-real-install-smoke-transfer.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-p0-status-report.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/FINISH-HERE-VM-SMOKE-GUIDED.ps1`
- latest zip SHA-256 after staging: `11ba7aa343a2d8c78fb611daf770a46f55a20ad4b018d3d99569a273d1e732b0`

Current conclusion:
- P0 remains `9/10`; `runtime\p0-status\vm-real-install-smoke.json` still does not exist.
- VM operator path is now shorter: run real smoke, optionally run `FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd`, then run `FINISH-HERE-VM-SMOKE-GUIDED.cmd` and press Enter on default artifact paths when correct.

### 2026-06-09: Guided VM finish now defaults RunId from install snapshot

This cycle removed another manual VM evidence step: after the finder locates the install-run snapshot, the guided finish helper can now read the run id from that JSON.

Changed:
- `scripts/stage-vm-real-install-smoke-transfer.js` now writes `FINISH-HERE-VM-SMOKE-GUIDED.ps1` with `Read-RunIdFromInstallSnapshot`.
- The helper reads the selected install-run snapshot and tries these fields:
  - `runId`
  - `id`
  - `job.runId`
  - `job.id`
  - `metadata.runId`
  - `meta.runId`
- The `RunId from the install snapshot` prompt now shows a default when a run id can be read; pressing Enter accepts it.
- `scripts/verify-vm-real-install-smoke-transfer.js` and `scripts/verify-release-layout.js` now require this RunId-default contract.
- `docs/vm-real-install-smoke.md` documents that guided finish can default both artifact paths and RunId from finder/snapshot output.

Verified:
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`
- `node scripts\verify-vm-real-install-smoke-transfer.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-p0-status-report.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/FINISH-HERE-VM-SMOKE-GUIDED.ps1`
- latest zip SHA-256 after staging: `06ef422025c884d3c26c71515781b68f6e29f1409feeaff4960e279a7590505e`

Current conclusion:
- P0 remains `9/10`; `runtime\p0-status\vm-real-install-smoke.json` still does not exist.
- VM operator path is now shorter again: run finder, run guided finish, and accept default artifact paths plus default RunId when they look correct.

### 2026-06-09: Guided VM finish auto-runs artifact finder

This cycle reduced the VM-side post-run flow from two required helper clicks to one preferred helper click.

Changed:
- `scripts/stage-vm-real-install-smoke-transfer.js` now writes `FINISH-HERE-VM-SMOKE-GUIDED.ps1` with `Ensure-ArtifactFindings`.
- If `FOUND-VM-SMOKE-EVIDENCE-ARTIFACTS.json` is missing, guided finish now automatically invokes the read-only `FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.ps1` helper.
- After the finder runs, guided finish reads the generated artifact candidates, offers default diagnostics/install snapshot/command log paths, and defaults RunId from the selected install snapshot.
- `runtime/vm-real-install-smoke-transfer/NEXT-ACTION.txt` now tells the VM operator to double-click `FINISH-HERE-VM-SMOKE-GUIDED.cmd` after the run; manual finder inspection is optional.
- `docs/vm-real-install-smoke.md`, `scripts/verify-vm-real-install-smoke-transfer.js`, `scripts/verify-release-layout.js`, and `scripts/next-p0-vm-smoke-action.js` now require/document the auto-finder flow.

Verified:
- `node --check scripts\stage-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-vm-real-install-smoke-transfer.js`
- `node --check scripts\verify-release-layout.js`
- `node --check scripts\next-p0-vm-smoke-action.js`
- `node scripts\stage-vm-real-install-smoke-transfer.js`
- `node scripts\verify-vm-real-install-smoke-transfer.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\next-p0-vm-smoke-action.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer/FINISH-HERE-VM-SMOKE-GUIDED.cmd`
- `runtime/vm-real-install-smoke-transfer/FINISH-HERE-VM-SMOKE-GUIDED.ps1`
- latest zip SHA-256 after `next-p0-vm-smoke-action.js`: `f526f1b2a6c3d4172859a41d37ab70c168ba5857006810eb111ae11e93d27c87`

Current conclusion:
- P0 remains `9/10`; `runtime\p0-status\vm-real-install-smoke.json` still does not exist.
- VM operator path is now: run real one-click smoke, double-click `FINISH-HERE-VM-SMOKE-GUIDED.cmd`, accept generated defaults when correct, bring the transfer folder back, then run guided collection in the project.

### 2026-06-09: Project-side guided collector auto-discovers returned evidence

This cycle reduced the post-VM project-side return path. After the VM folder comes back, the operator should not need to paste a path in the common case.

Changed:
- `scripts/collect-vm-real-install-smoke-evidence-guided.js` now scans common returned-evidence locations before prompting:
  - current project `runtime\vm-real-install-smoke-transfer`
  - Desktop `vm-real-install-smoke-transfer`
  - Downloads `vm-real-install-smoke-transfer`
  - Documents `vm-real-install-smoke-transfer`
  - Desktop/Downloads direct `vm-real-install-smoke.json`
  - project-root direct candidates
- It lists discovered evidence candidates and uses the first discovered source as the Enter default.
- If nothing is discovered, pressing Enter still falls back to `runtime\vm-real-install-smoke-transfer`.
- `scripts/verify-vm-real-install-smoke-evidence-guided-collector.js` and `scripts/verify-release-layout.js` now require this auto-discovery contract.
- `docs/vm-real-install-smoke.md` and `scripts/next-p0-vm-smoke-action.js` now document that `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd` scans common return locations.

Verified:
- `node --check scripts\collect-vm-real-install-smoke-evidence-guided.js`
- `node --check scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node --check scripts\verify-release-layout.js`
- `node --check scripts\next-p0-vm-smoke-action.js`
- `node scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- Previewed blank guided collection input; it now prints common-location discovery state and falls back to the default transfer folder, then fails as expected because real VM evidence has not returned.

Current conclusion:
- P0 remains `9/10`; `runtime\p0-status\vm-real-install-smoke.json` still does not exist.
- Project-side return path is now: bring the returned transfer folder or JSON back to a common location, double-click `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd`, and press Enter if the discovered source is correct.

### 2026-06-09: Guided collector supports candidate-number selection

This cycle reduced another project-side return-path mistake: when multiple returned evidence candidates are found, the operator no longer has to copy/paste a full path.

Changed:
- `scripts/collect-vm-real-install-smoke-evidence-guided.js` now accepts three prompt forms:
  - press Enter to use the first discovered/default source
  - type a candidate number to choose one of the listed discovered sources
  - paste a full transfer folder or evidence JSON path
- Added `resolveSourceAnswer()` with out-of-range candidate-number validation.
- `scripts/verify-vm-real-install-smoke-evidence-guided-collector.js` and `scripts/verify-release-layout.js` now require candidate-number selection.
- `docs/vm-real-install-smoke.md` and `scripts/next-p0-vm-smoke-action.js` now document candidate-number selection.

Verified:
- `node --check scripts\collect-vm-real-install-smoke-evidence-guided.js`
- `node --check scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node --check scripts\verify-release-layout.js`
- `node --check scripts\next-p0-vm-smoke-action.js`
- `node scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- Previewed blank guided collection input; the prompt now accepts a candidate number, and the command still fails as expected because real VM evidence has not returned.

Current conclusion:
- P0 remains `9/10`; `runtime\p0-status\vm-real-install-smoke.json` still does not exist.
- Project-side return path is now: double-click `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd`; press Enter for the first discovered source, type a listed number for another candidate, or paste a path.

### 2026-06-09: Guided collector candidate selection has fixture coverage

This cycle turned the project-side guided collector candidate selection from string-checked behavior into executable fixture coverage.

Changed:
- `scripts/collect-vm-real-install-smoke-evidence-guided.js` now exports helper functions when required by verifier scripts and only runs the interactive prompt under `require.main === module`.
- Added `scripts/verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js`.
  - Verifies quoted Windows path normalization.
  - Verifies transfer-root evidence is preferred over package evidence.
  - Verifies direct JSON path handling.
  - Verifies Enter/default behavior.
  - Verifies candidate number 1 and 2 selection.
  - Verifies out-of-range candidate numbers fail clearly.
- `scripts/verify-vm-real-install-smoke-evidence-guided-collector.js` now requires the fixture verifier.
- `scripts/verify-release-layout.js` now requires the fixture verifier and checks its coverage.
- `scripts/verify-vm-real-install-smoke-ready.js` now runs the guided collector fixture verifier before the broader VM evidence fixture suite.

Verified:
- `node --check scripts\collect-vm-real-install-smoke-evidence-guided.js`
- `node --check scripts\verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js`
- `node --check scripts\verify-vm-real-install-smoke-ready.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js`
- `node scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-vm-real-install-smoke-ready.js`

Current generated transfer folder:
- `runtime/vm-real-install-smoke-transfer`
- latest zip SHA-256 after ready check: `6f0c4cbb59269ba7fe8d18d0ef0847d5879f45d38ce25917f1ec001fd80ecf04`

Current conclusion:
- P0 remains `9/10`; `runtime\p0-status\vm-real-install-smoke.json` still does not exist.
- The guided project-side evidence return flow now has executable proof for Enter/default, candidate-number, manual path, and failure behavior.

### 2026-06-09: Total-control prompt now forbids status-loop work

This cycle fixed the control instructions that were allowing repeated recap/status loops instead of concrete P0 progress.

Changed:
- `docs/total-control-goal-prompt-v4.md` now makes forward progress the hard first rule: recap is time-boxed, full progress-log rereads are forbidden as a work substitute, and each cycle must produce code, scripts, validation, transfer refresh, evidence-flow improvement, or an executable VM next step.
- `docs/current-active-goal.md` now states that the control conversation must stop re-confirming the project and must keep moving local project work forward when Git or VM evidence is temporarily blocked.
- `PROJECT_CONTROL.md` now defines "Progress is the default" and says Git push blockage, helper-conversation scoping blockage, missing VM evidence, or temporary user-only VM action must not freeze local progress.
- `docs/ai-workflow-prompt.md` and `docs/ai-workflow-prompt.txt` now turn the old "read many files before work" section into a short direction check; unless the user explicitly asks to only discuss or only inspect, each cycle must produce a concrete artifact.
- `scripts/verify-total-control-progress-contract.js` now verifies the new anti-status-loop contract so these rules do not silently regress.

Verified:
- `node scripts\verify-total-control-progress-contract.js`

Current conclusion:
- The long-running "just inspect / just report / just wait for Git or VM" behavior is now explicitly forbidden in the active control prompt, project control rules, current active goal, and workflow prompt.
- Next cycle should immediately continue P0 by refreshing/verifying VM transfer or reducing the VM evidence return friction, unless real VM evidence has already returned.

### 2026-06-09: Entry docs no longer force broad prereading

This cycle removed another slow-loop trigger from the project entry files.

Changed:
- `AGENTS.md` and `AGENTS.txt` now use a quick-entry rule instead of broad ordered prereading.
- `README.md` and `README.txt` now tell the next AI/developer to read only `AGENTS.md`, relevant task sections, and the latest tail of `docs/development-progress.md` before acting.
- Entry docs now explicitly say reading is not a deliverable and that each cycle must produce code, scripts, validation, VM transfer refresh, evidence collection improvement, or an executable next step unless the user explicitly asks to only discuss or inspect.
- `scripts/verify-total-control-progress-contract.js` now verifies `AGENTS.*` and `README.*` so broad prereading rules do not silently return.

Verified:
- `node scripts\verify-total-control-progress-contract.js`
- Active-entry scan no longer finds `开发前按顺序读：`, `每次开工前先读：`, `然后回答：`, `只读审计`, `先审计，后实现`, or `子智能体可以只读研究`.

Current conclusion:
- The project entry path now points toward immediate P0 execution instead of broad rediscovery.
- P0 remains gated only by clean Windows VM real one-click install smoke evidence.

### 2026-06-09: Project-side VM evidence return inbox added

This cycle reduced the last project-side evidence return friction after the clean VM real install smoke.

Changed:
- Added `OPEN-VM-SMOKE-RETURN-INBOX.cmd`.
  - It creates and opens `runtime\vm-real-install-smoke-return-inbox`.
  - The operator can put the returned `vm-real-install-smoke-transfer` folder or `vm-real-install-smoke.json` there.
  - It points the operator back to `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd`.
- `scripts/collect-vm-real-install-smoke-evidence-guided.js` now creates and scans the return inbox before prompting.
- The guided collector also scans direct JSON files, a nested returned transfer folder, and one-level subfolders inside the inbox.
- `scripts/verify-vm-real-install-smoke-evidence-guided-collector.js` and fixture coverage now require the return inbox behavior.
- `scripts/verify-release-layout.js`, `scripts/next-p0-vm-smoke-action.js`, and `docs/vm-real-install-smoke.md` now document and guard the new double-click return path.

Verification target:
- `node scripts\verify-vm-real-install-smoke-evidence-guided-collector-fixtures.js`
- `node scripts\verify-vm-real-install-smoke-evidence-guided-collector.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-vm-real-install-smoke-ready.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- P0 still remains `9/10` until real clean Windows VM evidence returns.
- The return path is now shorter: bring the VM result back, double-click `OPEN-VM-SMOKE-RETURN-INBOX.cmd` if needed, put the returned folder/JSON there, then double-click `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd`.

### 2026-06-09: Total-control goal v6 records local real-install authorization

This cycle rewrote the control goal around the user's hard first objective and made the local controlled real-install authorization non-negotiable for future turns.

Changed:
- `docs/total-control-goal-prompt-v4.md` now labels itself v6 and starts with: "你的第一目标是用你的所有资源推进任务，管理任务方向，并且尽快按要求完成任务。"
- `docs/total-control-goal-prompt-v4.md` now binds that first objective to AI Code Hub desktop P0: local controlled real install, environment check, install/repair, verification, logs, diagnostics, retry, customer package, and customer-machine retest.
- `docs/total-control-goal-prompt-v4.md` now records that the product owner has already authorized controlled local real-install testing on this machine, and future turns must not treat that authorization as a blocker again.
- `docs/current-active-goal.md` was synchronized with the same first objective, concrete P0 target, and local authorization rule.
- `scripts/verify-total-control-progress-contract.js` now checks the v6 first-objective wording and the "do not relitigate local real-install authorization" rule.
- `scripts/verify-release-layout.js` now includes the desktop diagnostics summary verifier in the release-layout contract.

Diagnostics result:
- `scripts/verify-desktop-diagnostics-summary.js` successfully summarized the old customer diagnostics folder `qqqqqqqqqq\desktop-diagnostics-20260609-142225`.
- That old diagnostics bundle was correctly identified as stale package `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-140647`, incomplete, and missing install-run snapshots, command logs, and handler transactions.
- The summary now points stale retests to `runtime\customer-real-use-handoff-latest`.

Verified:
- `node --check scripts\verify-total-control-progress-contract.js`
- `node --check scripts\summarize-desktop-diagnostics.js`
- `node --check scripts\verify-desktop-diagnostics-summary.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-desktop-diagnostics-summary.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- The project files now preserve the user's authorization and first objective.
- The currently active Codex goal text shown by the app is already close, but this tool session can only view the active goal or mark it complete/blocked; it cannot directly edit the active objective text in place.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10`; the next real progress step is a controlled local real-install smoke through the project path, or continued project-side reduction of diagnostics/test friction if the approval service blocks execution.

### 2026-06-09: Local real-install smoke no-target evidence is now classified

This cycle attempted to advance the authorized local real-install path and then hardened the evidence classification around the result.

Local controlled smoke result:
- Ran `node scripts\run-local-real-install-smoke.js` in preflight mode.
- Latest local preflight runtime: `runtime\local-real-install-smoke-20260609-164843620-pid14524`.
- The local environment check found 7/7 items passed and no install/repair targets: WebView2, Git, Python, Node.js, npm, Claude Code, and Codex are all already present on this developer machine.
- Attempted controlled `node scripts\run-local-real-install-smoke.js --execute` through the required escalation path, but the approval service returned `503 Service Unavailable`. This is an approval-tool blockage, not project code failure, and it was not bypassed.

Changed:
- Added `scripts/summarize-local-real-install-smoke.js`.
  - Reads a `runtime\local-real-install-smoke-*` folder.
  - Writes `LOCAL-REAL-INSTALL-SMOKE-SUMMARY.json` and `.md`.
  - Classifies smoke evidence as `all-installed-no-targets`, `execute-skipped-no-targets`, `preview-only-missing-plan`, `executed-completed`, or `executed-failed-diagnosable`.
  - Exposes `realInstallMutationProven` so no-target evidence cannot be mistaken for real mutation install proof.
- Added `scripts/verify-local-real-install-smoke-summary.js`.
  - Fixture-proves that all-installed and execute-skipped no-target runs do not prove real install mutation.
  - Fixture-proves completed runs with install-runs/command-logs/handler-transactions do prove local mutation evidence.
  - Fixture-proves failed execute runs remain diagnosable.
- Updated `scripts/verify-release-layout.js` to require and inspect the new local smoke summary scripts.

Current local summary:
- `runtime\local-real-install-smoke-20260609-164843620-pid14524\LOCAL-REAL-INSTALL-SMOKE-SUMMARY.json`
- Classification: `all-installed-no-targets`
- `localEnvironmentReady: true`
- `realInstallMutationProven: false`
- Meaning: this host proves local environment readiness, but because there were no install/repair targets, it does not replace a clean VM/customer-machine real install smoke.

Verified:
- `node --check scripts\summarize-local-real-install-smoke.js`
- `node --check scripts\verify-local-real-install-smoke-summary.js`
- `node scripts\verify-local-real-install-smoke-summary.js`
- `node scripts\summarize-local-real-install-smoke.js runtime\local-real-install-smoke-20260609-164843620-pid14524`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `node scripts\verify-local-real-install-smoke-preview.js`

Current conclusion:
- This machine is not a useful missing-environment proof target because everything is already installed.
- The project now records that fact cleanly instead of sending the user through repeated no-op tests.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10`; the next real mutation proof still requires either approval service recovery on a host with install/repair targets, or the existing clean VM/customer-machine smoke path.

### 2026-06-09: Latest returned diagnostics can be analyzed by double-click

This cycle reduced the next customer-machine feedback loop: after a tester returns `desktop-diagnostics-*`, the project now has a fixed analyzer entry instead of requiring manual path guessing.

Changed:
- Added `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd`.
  - It runs project-side diagnostics analysis only.
  - It does not launch `AI-Toolbox.exe` and does not run real install.
  - Operators can put returned diagnostics under `qqqqqqqqqq` or `runtime\latest-desktop-diagnostics-inbox`.
- Added `scripts/analyze-latest-desktop-diagnostics.js`.
  - Discovers real `desktop-diagnostics-*` bundles from the inbox, `qqqqqqqqqq`, and runtime.
  - Reuses `summarizeDiagnostics` from `scripts/summarize-desktop-diagnostics.js`.
  - Writes fixed outputs under `runtime\latest-desktop-diagnostics-analysis`.
  - It now avoids selecting local smoke runtime roots as diagnostics bundles.
- Added `scripts/verify-latest-desktop-diagnostics-analysis.js`.
  - Verifies the command file is non-mutating.
  - Verifies the analyzer selects a real diagnostics bundle.
  - Verifies fixed JSON/Markdown/source metadata are written.
- Updated `scripts/prepare-customer-real-use-handoff.js` and `scripts/verify-customer-real-use-handoff.js` so the handoff instructions tell the operator how to analyze returned diagnostics.
- Refreshed `runtime\customer-real-use-handoff-latest`; the next-action file now points to `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd`.
- Updated `scripts/verify-release-layout.js` to require the new analyzer and handoff instructions.

Verified:
- `node --check scripts\analyze-latest-desktop-diagnostics.js`
- `node --check scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- Next time a real/customer machine fails, the operator path is shorter: return `desktop-diagnostics-*`, place it in `qqqqqqqqqq` or `runtime\latest-desktop-diagnostics-inbox`, then double-click `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd`.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10`; the analyzer reduces diagnosis friction but does not replace real install evidence.

### 2026-06-09: Returned diagnostics now beat internal runtime diagnostics

This cycle fixed a selection-risk in the latest diagnostics analyzer.

Changed:
- `scripts/analyze-latest-desktop-diagnostics.js` now selects diagnostics by source priority before timestamp:
  1. explicit argument
  2. `runtime\latest-desktop-diagnostics-inbox`
  3. `qqqqqqqqqq`
  4. internal `runtime`
- The analyzer still sorts by newest timestamp within each source group.
- It still only accepts real `desktop-diagnostics-*` / `AI-Code-Hub-desktop-diagnostics-*` folders, not local smoke runtime roots.
- `scripts/verify-latest-desktop-diagnostics-analysis.js` now creates fixtures proving the inbox is selected even when a newer `qqqqqqqqqq` folder exists.
- `scripts/verify-release-layout.js` now checks that the analyzer keeps the source-priority rule and verifier coverage.

Verified:
- `node --check scripts\analyze-latest-desktop-diagnostics.js`
- `node --check scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- Customer-returned diagnostics will no longer be accidentally hidden by newer internal runtime/preflight diagnostics.
- Current latest analysis correctly selected `qqqqqqqqqq\desktop-diagnostics-20260609-142225` and flagged it as stale/incomplete.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10`.

### 2026-06-09: Added a double-click diagnostics inbox opener

This cycle removed another project-side operator friction point for returned customer diagnostics.

Changed:
- Added `OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd`.
  - Creates and opens `runtime\latest-desktop-diagnostics-inbox`.
  - Tells the operator to put returned `desktop-diagnostics-*` folders there.
  - Points to `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd` as the next step.
  - Does not launch `AI-Toolbox.exe` and does not run real install.
- Updated `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd` failure guidance to point operators to the inbox opener.
- Updated `scripts/prepare-customer-real-use-handoff.js` and regenerated `runtime\customer-real-use-handoff-latest`.
  - `NEXT-ACTION.txt` and `README-CUSTOMER-TEST.md` now tell the operator to run `OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd`, put the returned folder there, then run `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd`.
- Updated `scripts/verify-customer-real-use-handoff.js`, `scripts/verify-latest-desktop-diagnostics-analysis.js`, and `scripts/verify-release-layout.js` to guard the inbox opener and handoff instructions.

Verified:
- `node --check scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node --check scripts\prepare-customer-real-use-handoff.js`
- `node --check scripts\verify-customer-real-use-handoff.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- Returned diagnostic workflow is now: double-click `OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd`, copy returned `desktop-diagnostics-*` into the opened folder, then double-click `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd`.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10`; this improves failure diagnosis turnaround for the required real/customer-machine smoke.

### 2026-06-09: Diagnostics analyzer accepts parent folders

This cycle made project-side returned diagnostics analysis more forgiving for the paths operators actually paste back.

Changed:
- `scripts/analyze-latest-desktop-diagnostics.js` now scans an explicit path recursively up to three levels.
  - If the explicit path is a `desktop-diagnostics-*` folder, it analyzes that folder.
  - If the explicit path is a parent folder containing a returned diagnostics folder, it finds the nested diagnostics bundle.
  - Explicit path still has highest priority over inbox, `qqqqqqqqqq`, and runtime.
- `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd` now forwards arguments to the analyzer, so a parent folder path can be passed directly.
- `scripts/verify-latest-desktop-diagnostics-analysis.js` now creates a nested explicit-parent fixture and proves the analyzer selects it, then cleans the fixture.
- Updated customer handoff text to mention that a parent folder path can be passed to the analyzer.
- Updated `scripts/verify-release-layout.js` to guard the explicit parent-folder support.

Verified:
- `node --check scripts\analyze-latest-desktop-diagnostics.js`
- `node --check scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node --check scripts\prepare-customer-real-use-handoff.js`
- `node --check scripts\verify-customer-real-use-handoff.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current conclusion:
- Operators can now either use the inbox flow or pass a parent folder to `ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd`.
- The latest customer handoff now documents both options.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10`.

### 2026-06-09: Diagnostics analyzer hardened against disappearing folders

This cycle fixed the latest returned-diagnostics analyzer race that appeared when verification fixtures were created and removed around the same time.

Changed:
- Updated `scripts/analyze-latest-desktop-diagnostics.js`.
  - Added safe directory stat handling.
  - `listDirs()` now skips entries that disappear while scanning instead of failing the whole analysis.
  - Candidate discovery and explicit parent-folder scanning now tolerate deleted fixture/runtime directories.
- Archived three old read-only review conversations that had completed and were associated with an old parent workspace, so they no longer clutter total-control management.
- Regenerated `runtime\customer-real-use-handoff-latest`.

Verified:
- `node --check scripts\analyze-latest-desktop-diagnostics.js`
- `node --check scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node --check scripts\import-and-analyze-desktop-diagnostics.js`
- `node --check scripts\verify-import-and-analyze-desktop-diagnostics.js`
- `node scripts\verify-import-and-analyze-desktop-diagnostics.js`
- `node scripts\verify-latest-desktop-diagnostics-analysis.js`
- `node scripts\analyze-latest-desktop-diagnostics.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current latest customer-machine test package:
- Folder: `runtime\customer-real-use-handoff-latest`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-152649.zip`
- SHA256: `D7F98A311CD1D51A7B2A19C5862721AA58F53F0EA5A08E466289F72F4B045EA2`

Current conclusion:
- The project-side returned-diagnostics loop is more robust and can analyze a returned folder even when temporary verifier folders are removed during nearby runs.
- The latest returned diagnostics still show the previous tester used stale package `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-140647` and did not include install-runs, command-logs, or handler-transactions.
- The next external/customer-machine test should use only `runtime\customer-real-use-handoff-latest`.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10` until a clean/customer machine real one-click install smoke returns complete evidence.

### 2026-06-09: Added Chinese one-package customer test checklist

This cycle reduced stale-package and unclear-test-step risk before the next external/customer-machine run.

Changed:
- Updated `scripts/prepare-customer-real-use-handoff.js`.
  - It now writes `下一步-只测这个包.txt` into `runtime\customer-real-use-handoff-latest`.
  - The checklist names the exact zip and SHA256.
  - It tells the tester not to use packages from `runtime`, Desktop, chat history, or old folders.
  - It gives the minimal Chinese test flow: copy folder, extract zip, launch `AI-Toolbox.exe`, confirm environment detection first, click one-click install/repair, collect `desktop-diagnostics-*`, and drag it onto `IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd`.
  - The Chinese checklist is written with UTF-8 BOM so Windows tools display it correctly.
- Updated `scripts/verify-customer-real-use-handoff.js`.
  - It now requires the Chinese checklist.
  - It verifies the checklist includes the current package, current SHA256, diagnostic collection command, import/analyze command, stale-package warning, and UTF-8 BOM.
- Updated `scripts/verify-release-layout.js` to guard the new Chinese checklist generation and verification rules.
- Regenerated `runtime\customer-real-use-handoff-latest`.

Verified:
- `node --check scripts\prepare-customer-real-use-handoff.js`
- `node --check scripts\verify-customer-real-use-handoff.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- Verified the Chinese checklist begins with UTF-8 BOM bytes `EF BB BF`.

Current latest customer-machine test package:
- Folder: `runtime\customer-real-use-handoff-latest`
- Checklist: `runtime\customer-real-use-handoff-latest\下一步-只测这个包.txt`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-152649.zip`
- SHA256: `D7F98A311CD1D51A7B2A19C5862721AA58F53F0EA5A08E466289F72F4B045EA2`

Current conclusion:
- The next external/customer-machine test is ready to run with less risk of using an old package or returning incomplete diagnostics.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10` until a clean/customer machine real one-click install smoke returns complete evidence.

### 2026-06-09: Added double-click package SHA256 verifier to customer handoff

This cycle reduced copy-corruption and wrong-package risk before the next external/customer-machine run.

Changed:
- Updated `scripts/prepare-customer-real-use-handoff.js`.
  - It now writes `VERIFY-THIS-PACKAGE-SHA256.cmd` into `runtime\customer-real-use-handoff-latest`.
  - The script binds to the exact latest package name and SHA256.
  - It uses Windows `Get-FileHash -Algorithm SHA256`.
  - It prints PASS only when the copied zip matches the expected hash.
  - It does not launch `AI-Toolbox.exe`, run install, run npm install, or use `--execute`.
- Updated `NEXT-ACTION.txt`, `README-CUSTOMER-TEST.md`, and `下一步-只测这个包.txt` so the first customer-machine step is to double-click `VERIFY-THIS-PACKAGE-SHA256.cmd` and continue only after PASS.
- Updated `scripts/verify-customer-real-use-handoff.js`.
  - It now requires the hash verifier.
  - It verifies package name binding, SHA256 binding, PASS/FAIL messaging, and non-launch/non-install safety.
- Updated `scripts/verify-release-layout.js` to guard the hash verifier generation and verification rules.
- Regenerated `runtime\customer-real-use-handoff-latest`.

Verified:
- `node --check scripts\prepare-customer-real-use-handoff.js`
- `node --check scripts\verify-customer-real-use-handoff.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `cmd /c VERIFY-THIS-PACKAGE-SHA256.cmd` from `runtime\customer-real-use-handoff-latest` returned PASS.
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`

Current latest customer-machine test package:
- Folder: `runtime\customer-real-use-handoff-latest`
- Hash verifier: `runtime\customer-real-use-handoff-latest\VERIFY-THIS-PACKAGE-SHA256.cmd`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-152649.zip`
- SHA256: `D7F98A311CD1D51A7B2A19C5862721AA58F53F0EA5A08E466289F72F4B045EA2`

Current conclusion:
- The external/customer-machine run should now start by checking the package hash, then extracting and testing only after PASS.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10` until a clean/customer machine real one-click install smoke returns complete evidence.

### 2026-06-09: Added ASCII-named Chinese checklist and safer handoff refresh

This cycle reduced Windows filename/encoding friction and handoff folder lock failures.

Changed:
- Updated `scripts/prepare-customer-real-use-handoff.js`.
  - It now writes the same Chinese checklist to both `下一步-只测这个包.txt` and `READ-ME-FIRST-ZH-CN.txt`.
  - Both files are UTF-8 BOM text.
  - `READ-ME-FIRST-ZH-CN.txt` gives testers an ASCII filename if tools or users have trouble with the Chinese filename.
  - The handoff preparer no longer deletes the whole `runtime\customer-real-use-handoff-latest` directory before regenerating it.
  - It refreshes known handoff files in place, which avoids failures when Explorer or a console is holding the folder open.
  - If a specific file is locked, it now reports which file must be closed and retried.
- Updated `scripts/verify-customer-real-use-handoff.js`.
  - It now requires `READ-ME-FIRST-ZH-CN.txt`.
  - It verifies the ASCII-named checklist matches the Chinese-named checklist exactly.
  - It verifies both Chinese checklist files start with UTF-8 BOM.
- Updated `scripts/verify-release-layout.js` to guard the ASCII checklist alias and no-whole-directory-delete behavior.
- Regenerated `runtime\customer-real-use-handoff-latest`.

Verified:
- `node --check scripts\prepare-customer-real-use-handoff.js`
- `node --check scripts\verify-customer-real-use-handoff.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `cmd /c VERIFY-THIS-PACKAGE-SHA256.cmd` from `runtime\customer-real-use-handoff-latest` returned PASS.
- Verified `READ-ME-FIRST-ZH-CN.txt` begins with UTF-8 BOM bytes `EF BB BF`.

Current latest customer-machine test package:
- Folder: `runtime\customer-real-use-handoff-latest`
- ASCII Chinese checklist: `runtime\customer-real-use-handoff-latest\READ-ME-FIRST-ZH-CN.txt`
- Hash verifier: `runtime\customer-real-use-handoff-latest\VERIFY-THIS-PACKAGE-SHA256.cmd`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-152649.zip`
- SHA256: `D7F98A311CD1D51A7B2A19C5862721AA58F53F0EA5A08E466289F72F4B045EA2`

Current conclusion:
- The next external/customer-machine run has a clearer first-read file and a safer regenerated handoff folder.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10` until a clean/customer machine real one-click install smoke returns complete evidence.

### 2026-06-09: Handoff folder now rejects extracted-package leftovers

This cycle fixed another customer-machine handoff ambiguity found during total-control inspection.

Changed:
- Updated `scripts/prepare-customer-real-use-handoff.js`.
  - It removes stale extracted package directories that match the current package zip basename inside `runtime\customer-real-use-handoff-latest`.
  - It keeps the handoff folder focused on the zip, hash sidecar, hash verifier, and instruction files.
  - This prevents testers from copying or launching an old already-extracted folder from the handoff directory.
- Updated `scripts/verify-customer-real-use-handoff.js`.
  - It now rejects a handoff folder that contains an extracted package directory.
  - It requires testers to extract the zip on the test machine.
- Updated `scripts/verify-release-layout.js` to guard this no-extracted-package-directory rule.
- Regenerated `runtime\customer-real-use-handoff-latest`.

Verified:
- `node --check scripts\prepare-customer-real-use-handoff.js`
- `node --check scripts\verify-customer-real-use-handoff.js`
- `node --check scripts\verify-release-layout.js`
- `node scripts\prepare-customer-real-use-handoff.js`
- `node scripts\verify-customer-real-use-handoff.js`
- `node scripts\verify-release-layout.js`
- `node scripts\verify-p0-status-report.js`
- `cmd /c VERIFY-THIS-PACKAGE-SHA256.cmd` from `runtime\customer-real-use-handoff-latest` returned PASS.
- Confirmed `runtime\customer-real-use-handoff-latest` contains only files: the zip, `.sha256`, `CURRENT-PACKAGE.json`, `NEXT-ACTION.txt`, `READ-ME-FIRST-ZH-CN.txt`, `README-CUSTOMER-TEST.md`, `VERIFY-THIS-PACKAGE-SHA256.cmd`, and `下一步-只测这个包.txt`.

Current latest customer-machine test package:
- Folder: `runtime\customer-real-use-handoff-latest`
- First-read file: `runtime\customer-real-use-handoff-latest\READ-ME-FIRST-ZH-CN.txt`
- Hash verifier: `runtime\customer-real-use-handoff-latest\VERIFY-THIS-PACKAGE-SHA256.cmd`
- Package: `AI-Code-Hub-customer-real-use-job-retry-fix-20260609-152649.zip`
- SHA256: `D7F98A311CD1D51A7B2A19C5862721AA58F53F0EA5A08E466289F72F4B045EA2`

Current conclusion:
- The next external/customer-machine handoff folder is cleaner and less likely to cause stale extracted-folder testing.
- P0 remains `blocked-by-vm-real-install-smoke` / `9/10` until a clean/customer machine real one-click install smoke returns complete evidence.


### 2026-06-09: Updated canonical project directory to C:\Users\MSI\Desktop\aiAIgzx

This cycle retired the previous canonical project path after the project was moved into `C:\Users\MSI\Desktop\aiAIgzx`.

Changed:
- Updated `PROJECT_CONTROL.md`, `docs/current-active-goal.md`, and `docs/total-control-goal-prompt-v4.md` so all total-control, helper-conversation, desktop test entry, customer handoff, and wake-up instructions point to `C:\Users\MSI\Desktop\aiAIgzx`.
- Updated `docs/ai-development-map.md` / `.txt`, `README.md` / `.txt`, `go.mod`, and `wails.json` to use the new project name/path where they described the project root or module identity.
- Updated `scripts/verify-p0-status-report.js` and `scripts/verify-total-control-progress-contract.js` so their canonical directory assertions validate the current workspace instead of the old moved directory.
- Updated `scripts/build-desktop.js` runtime module stub name to match the new project identity.

Verification planned:
- Confirm no remaining previous canonical project path or previous project name references remain.
- Run core non-destructive Node verification scripts after the path migration.


### 2026-06-09: Post-migration validation and build blocker

Follow-up after switching the canonical directory to `C:\Users\MSI\Desktop\aiAIgzx`.

Verified:
- No previous canonical project path or previous project-name references remain in the workspace scan.
- Remaining `C:\Users\MSI\Desktop\AIgjx` matches are only the historical `ai-workbench` parts-warehouse boundary notes, not the current project path.
- `node scripts\verify-ui.js`
- `node scripts\verify-environment-gate.js`
- `node scripts\verify-total-control-progress-contract.js`
- `node scripts\verify-desktop-shell.js`
- `node scripts\verify-real-install-readiness.js`
- `node scripts\verify-sidecar.js`
- `node scripts\build-sidecar-sea.js`
- `node scripts\verify-desktop-toolchain.js`
- `node scripts\verify-release-layout.js` now passes as layout input verification; it reports build/bin artifacts are not built yet.

Changed after validation:
- `scripts/build-desktop.js` now sets `GOTELEMETRY=off` for Wails/Go builds, avoiding Go telemetry writes to the user AppData telemetry token during project-local builds.

Blocked:
- `node scripts\build-desktop.js` could not complete in the sandbox after the move because the new project directory lacks the Go module cache for Wails v2.9.2; Wails tried to download dependencies from GOPROXY and network access was blocked.
- An escalated build request was attempted for `node scripts\build-desktop.js`, but the approval reviewer service rejected it with a 503, so release `build/bin` artifacts were not rebuilt in this cycle.
- P0 status in this migrated workspace will remain below the previous release-artifact count until `build/bin/AI-Toolbox.exe`, `build/bin/env/manifest.json`, and `build/bin/sidecars/env-sidecar.exe` are regenerated.

### 2026-06-09: Added hard project-boundary rules for migrated workspace

This cycle tightened the migrated workspace boundary so future AI/helper work stays inside `C:\Users\MSI\Desktop\aiAIgzx`.

Changed:
- Added `docs/project-boundary.md` as the canonical boundary document.
- Updated `AGENTS.md`, `PROJECT_CONTROL.md`, `README.md`, and `docs/ai-development-map.md` to state that all code, scripts, builds, runtime, diagnostics, handoff, and helper conversation work must stay under `C:\Users\MSI\Desktop\aiAIgzx`.
- Clarified that the desktop shortcut is the only allowed external user-facing entry and must point back to `runtime\desktop-test-entry\app\AI-Toolbox.exe` inside the project.
- Reclassified old `ai-workbench` mentions as historical external reference only, not an active work root or script execution target.
- Added `scripts/verify-project-boundary.js` to reject previous active project roots and wrong-workspace drift in active source/docs/scripts.
- Synced `.txt` compatibility copies from their `.md` sources.

Next verification:
- `node scripts\verify-project-boundary.js`
- Existing UI, environment gate, release layout, and total-control contract checks.

### 2026-06-09: Classified control prompts under project boundary

Changed:
- Added a top notice to `docs/total-control-goal-prompt-v4.md` clarifying that it is a control-goal snapshot, not a second project root, and that `docs/project-boundary.md` plus `docs/current-active-goal.md` win if instructions conflict.
- Added a top boundary notice to `docs/current-active-goal.md` so wakeups immediately see the only active project directory and understand the desktop shortcut is only a test launcher.

Verified:
- `node scripts\verify-project-boundary.js`

### 2026-06-09: Added current project framework and demoted old prompt drift

Changed:
- Added `docs/project-framework.md` from the PM-provided framework, corrected for the current migrated workspace.
- Kept the product direction: Windows desktop environment detection first, one-click install/repair second, login and main features only after environment passes.
- Corrected the next-stage list so `git init`, cleanup, and release rebuild are not performed blindly; they require current-directory scope and user confirmation where appropriate.
- Updated `AGENTS.md`, `README.md`, and `docs/project-boundary.md` so future AI reads boundary and framework before older strategy/prompt documents.
- Updated `scripts/verify-project-boundary.js` to require `docs/project-framework.md` and to verify the framework preserves the current direction and prevents direction reset.
- Synced `.txt` compatibility copies.

Verified later in this cycle:
- `node scripts\verify-project-boundary.js`

### 2026-06-09: Connected migrated workspace to new GitHub repository

Changed:
- Initialized Git in the active migrated workspace `C:\Users\MSI\Desktop\aiAIgzx`.
- Added the new empty GitHub repository as `origin`: `https://github.com/xiaogaoxcvxzcxzcv/aiAIgzx.git`.
- Kept generated/runtime outputs ignored so `runtime/`, `build/`, Go caches, executable sidecar artifacts, logs, zip packages, and temporary files do not enter the first source commit.

Next:
- Commit the current source, docs, scripts, `env/manifest.json`, and embedded `frontend/dist` files to `main`.
- Push `main` to the new empty repository.
