# VM Real Install Smoke

This is the final P0 gate. Do not run this smoke on the developer host.

## Machine

- Use a clean Windows 10/11 VM snapshot or another disposable Windows machine.
- Start from a state where the P0 tools can be missing: WebView2, Git, Python, Node.js, npm, Claude Code, and Codex.
- Keep network available so domestic sources can be tried first and global sources can be used as fallback.

## Build Under Test

Use the release layout from:

```text
build/bin/AI-Toolbox.exe
build/bin/env/manifest.json
build/bin/sidecars/env-sidecar.exe
```

Record SHA-256 values from the same files in the evidence JSON. The P0 report will reject evidence whose hashes do not match the current release files or the current VM smoke package zip hash.

Before copying the release folder to the VM, generate the evidence template from the current release files:

```powershell
node scripts/write-vm-real-install-smoke-template.js
```

This writes:

```text
runtime/p0-status/vm-real-install-smoke.template.json
```

The generated template pre-fills the current release SHA-256 values. It leaves `package.zipSha256` empty until the VM extract helper verifies the copied zip. It is not the final evidence file and it does not complete P0. After the clean VM run, fill the VM/run/artifact fields, set `verified` to `true`, and save the filled copy as `runtime/p0-status/vm-real-install-smoke.json`.

For the actual VM handoff, prepare a self-contained smoke package:

```powershell
node scripts/prepare-vm-real-install-smoke-package.js
node scripts/verify-vm-real-install-smoke-package.js
node scripts/pack-vm-real-install-smoke-package.js
node scripts/verify-vm-real-install-smoke-package-zip.js
node scripts/write-vm-real-install-smoke-handoff-report.js
node scripts/verify-vm-real-install-smoke-handoff-report.js
node scripts/stage-vm-real-install-smoke-transfer.js
node scripts/verify-vm-real-install-smoke-transfer.js
node scripts/verify-vm-real-install-smoke-evidence-collection.js
node scripts/verify-vm-real-install-smoke-ready.js
```

Before copying files into the VM, the one-command local readiness check is:

```powershell
node scripts/verify-vm-real-install-smoke-ready.js
```

This regenerates the final transfer folder after fixture checks and leaves the P0 report at `blocked-by-vm-real-install-smoke` / `9/10` until real VM evidence returns.

For a double-click project-root handoff starter on the project machine, run:

```text
START-P0-VM-SMOKE-HANDOFF.cmd
```

It refreshes and verifies the transfer folder, prints the exact folder to copy into the VM, and keeps the console open. It does not launch `AI-Toolbox.exe` and does not run installation.

If you want the project to copy the verified transfer folder into a VM shared folder or removable drive, run:

```text
COPY-P0-VM-SMOKE-TRANSFER.cmd
```

When prompted, enter a destination folder outside this project, for example `D:\VM-SMOKE` or a VM shared folder. The copier creates `<destination>\vm-real-install-smoke-transfer`, verifies the copied folder, and prints the next VM steps. It does not launch `AI-Toolbox.exe` and does not run installation.

If the destination already contains returned VM evidence such as `vm-real-install-smoke.json`, the copier refuses to overwrite it. Collect that evidence first with `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd`, or choose a new empty destination folder.

This writes:

```text
runtime/vm-real-install-smoke-package
runtime/vm-real-install-smoke-package.zip
runtime/vm-real-install-smoke-package.zip.sha256
runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1
runtime/vm-real-install-smoke-handoff.md
runtime/vm-real-install-smoke-transfer
```

The easiest handoff path is to copy the whole `runtime/vm-real-install-smoke-transfer` folder into the clean VM. It contains the zip, `.sha256`, extract helper, handoff report, and `README-TRANSFER.md`.

The transfer folder also includes `START-HERE-VM-SMOKE.ps1`. In the clean VM, run it first if you want the shortest path:

```powershell
.\START-HERE-VM-SMOKE.ps1
```

If local scripts are blocked in the disposable VM, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\START-HERE-VM-SMOKE.ps1
```

`START-HERE-VM-SMOKE.ps1` verifies and extracts the package, checks that the evidence checklist/writer/self-check are present, and prints the next steps. It does not launch the app unless you explicitly pass `-LaunchApp -ConfirmCleanVm` inside the clean VM.

The transfer folder also includes `START-HERE-VM-SMOKE.cmd` for a double-click style start inside the VM. It only wraps the PowerShell helper with `ExecutionPolicy Bypass`; it does not launch the app automatically.

After the real run completes in the VM, use `FINISH-HERE-VM-SMOKE.ps1` from the transfer folder root to generate the evidence JSON, run the VM self-check, and copy `vm-real-install-smoke.json` to the transfer folder root:

```powershell
.\FINISH-HERE-VM-SMOKE.ps1 -RunId "RUN-ID-FROM-INSTALL-SNAPSHOT" -Tester "tester name" -DiagnosticsExportPath "C:\path\to\diagnostics.zip" -InstallRunSnapshotPath "C:\path\to\install-run.json" -CommandLogRoot "C:\path\to\command-logs" -ConfirmGateEvidenceChecked -ConfirmFlowEvidenceChecked -ConfirmItemEvidenceChecked -ConfirmArtifactsCollected -ConfirmAllEvidenceChecked
```

The transfer folder also includes `FINISH-HERE-VM-SMOKE.cmd`. Double-clicking it without arguments only prints the required command shape and pauses. Passing the same arguments shown above makes it wrap the PowerShell finish helper; it does not launch the app and does not run installation.

For the easiest post-run evidence flow, double-click `FINISH-HERE-VM-SMOKE-GUIDED.cmd` after the real smoke completes. It prompts for the run id, tester, artifact paths, and grouped confirmations, then calls the strict finish helper and self-check.

After the real run, double-click `FINISH-HERE-VM-SMOKE-GUIDED.cmd`. If `FOUND-VM-SMOKE-EVIDENCE-ARTIFACTS.json` is not present yet, the guided finish helper automatically runs the read-only finder first. The finder scans the usual runtime folders such as `%APPDATA%\AI工具箱`, `%LOCALAPPDATA%\AI工具箱`, `diagnostics`, `install-runs`, and `command-logs`, then writes `FOUND-VM-SMOKE-EVIDENCE-ARTIFACTS.json` in the transfer folder. The guided finish helper reads that file, shows the newest candidate paths as defaults, and tries to read `RunId` from the selected install-run snapshot; press Enter to accept a shown default or paste a corrected value. The finder only reads candidate paths; it does not launch the app, run installation, download software, or modify the system. You can still double-click `FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd` manually if you want to inspect candidates before finishing.

Then copy the whole transfer folder back to the project and run:

```powershell
node scripts\collect-vm-real-install-smoke-evidence-guided.js
```

You can also double-click `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd` from the project root.

If the returned folder or JSON is not in one of those common locations, double-click `OPEN-VM-SMOKE-RETURN-INBOX.cmd` from the project root. It creates and opens:

```text
runtime/vm-real-install-smoke-return-inbox
```

Put the returned `vm-real-install-smoke-transfer` folder or the returned `vm-real-install-smoke.json` file into that inbox, then double-click `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd`.

The guided collector scans common returned-evidence locations first, including `runtime/vm-real-install-smoke-return-inbox`, the current project transfer folder, Desktop, Downloads, Documents, one level of subfolders under Desktop/Downloads/Documents, and direct `vm-real-install-smoke.json` candidates. If it finds a returned transfer folder or evidence JSON, it lists numbered candidates. Press Enter to use the first discovered source, type a candidate number to choose another discovered source, or paste a full path. If nothing is discovered, Enter falls back to `runtime/vm-real-install-smoke-transfer`.

If copying manually, copy `runtime/vm-real-install-smoke-package.zip`, `runtime/vm-real-install-smoke-package.zip.sha256`, and `runtime/VERIFY-AND-EXTRACT-VM-SMOKE.ps1` into the same folder in the clean VM, for example `C:\VM-SMOKE`. Open PowerShell in that VM folder and run:

```powershell
.\VERIFY-AND-EXTRACT-VM-SMOKE.ps1
```

If PowerShell blocks local scripts in the disposable VM, run only this copied helper with:

```powershell
powershell -ExecutionPolicy Bypass -File .\VERIFY-AND-EXTRACT-VM-SMOKE.ps1
```

The helper verifies the copied zip hash, unzips it, writes `PACKAGE-ZIP-SHA256.txt` into the extracted package root, and then verifies every file listed in `SHA256SUMS.txt`. It does not launch the app automatically; after it prints `PASS`, run `vm-real-install-smoke-package\release\AI-Toolbox.exe` manually. The unzipped package also includes `README-VM-SMOKE.md`, `EVIDENCE-CHECKLIST.md`, `WRITE-VM-SMOKE-EVIDENCE.ps1`, `SHA256SUMS.txt`, `PACKAGE-MANIFEST.json`, and an evidence template under `evidence/`.

Use `runtime/vm-real-install-smoke-handoff.md` as the local handoff summary before copying files into the VM.

## Manual Smoke Steps

1. Restore a clean Windows 10/11 VM snapshot or use another disposable Windows machine with network access.
2. Copy the whole `runtime\vm-real-install-smoke-transfer` folder into the VM, or manually copy `runtime\vm-real-install-smoke-package.zip`, `runtime\vm-real-install-smoke-package.zip.sha256`, and `runtime\VERIFY-AND-EXTRACT-VM-SMOKE.ps1` into the same VM folder, for example `C:\VM-SMOKE`.
3. Open PowerShell in that VM folder and run `.\VERIFY-AND-EXTRACT-VM-SMOKE.ps1`. If local scripts are blocked in the disposable VM, run `powershell -ExecutionPolicy Bypass -File .\VERIFY-AND-EXTRACT-VM-SMOKE.ps1`.
4. Confirm the helper prints `PASS` after verifying both the zip hash and the extracted package file hashes, extracts `vm-real-install-smoke-package`, and writes `vm-real-install-smoke-package\PACKAGE-ZIP-SHA256.txt`.
5. Open `vm-real-install-smoke-package\EVIDENCE-CHECKLIST.md` and keep it beside the app while testing.
6. Launch `vm-real-install-smoke-package\release\AI-Toolbox.exe` normally, not with `--smoke-bootstrap`.
7. Confirm the first screen is environment detection.
8. Confirm login and main features remain blocked before environment completion.
9. Click the one-click install/repair button from the environment page.
10. Confirm the run is a real desktop one-click run and not a dry-run job.
11. Watch progress, item states, and logs.
12. Confirm domestic sources are primary and global sources are fallback only after failure.
13. Confirm checksum/integrity validation happens before install/npm stages.
14. Confirm each P0 item ends as verified/passed.
15. Confirm completion re-check passes.
16. Confirm login unlocks only after completion re-check passes.
17. Export diagnostics if the app exposes the diagnostics export action.
18. Prefer `FINISH-HERE-VM-SMOKE-GUIDED.cmd` to generate and self-check evidence. It automatically runs the read-only artifact finder if no finder output exists, then shows default diagnostics, install snapshot, command log paths, and a RunId read from the selected install snapshot; press Enter to accept them.
19. Optional manual inspection: run `FIND-VM-SMOKE-EVIDENCE-ARTIFACTS.cmd` from the transfer folder before the guided finish helper if you want to inspect candidates yourself. Manual fallback: generate the evidence JSON with `vm-real-install-smoke-package\WRITE-VM-SMOKE-EVIDENCE.ps1`. It reads `PACKAGE-ZIP-SHA256.txt` and writes that value into `package.zipSha256`; fill the command arguments from the install run snapshot, diagnostics export, and command log root.
20. Still inside the VM, run `vm-real-install-smoke-package\TEST-VM-SMOKE-EVIDENCE.ps1` if you used the manual fallback.
21. Bring `vm-real-install-smoke.json` or the whole returned transfer folder back to the developer project. If you are unsure where to put it, double-click `OPEN-VM-SMOKE-RETURN-INBOX.cmd`, put the returned folder or JSON into `runtime\vm-real-install-smoke-return-inbox`, then run `COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd` or `node scripts\collect-vm-real-install-smoke-evidence-guided.js`. It auto-discovers common return locations, lets Enter accept the first discovered source, and lets you type a candidate number to choose another discovered source. If the JSON is somewhere else, paste that path when prompted or run `node scripts\collect-vm-real-install-smoke-evidence.js C:\path\to\vm-real-install-smoke.json`.

Example evidence command in the VM after the real smoke finishes:

```powershell
cd C:\VM-SMOKE\vm-real-install-smoke-package
.\WRITE-VM-SMOKE-EVIDENCE.ps1 -RunId "RUN-ID-FROM-INSTALL-SNAPSHOT" -Tester "tester name" -VmName "clean-win11-smoke" -DiagnosticsExportPath "C:\path\to\diagnostics.zip" -InstallRunSnapshotPath "C:\path\to\install-run.json" -CommandLogRoot "C:\path\to\command-logs" -ConfirmGateEvidenceChecked -ConfirmFlowEvidenceChecked -ConfirmItemEvidenceChecked -ConfirmArtifactsCollected -ConfirmAllEvidenceChecked
.\TEST-VM-SMOKE-EVIDENCE.ps1
```

This writes:

```text
vm-real-install-smoke-package\evidence\vm-real-install-smoke.json
```

## Evidence File

Save this file in the project after the VM run:

```text
runtime/p0-status/vm-real-install-smoke.json
```

If the filled JSON is still outside the project, import and verify it in one step:

```powershell
node scripts/collect-vm-real-install-smoke-evidence.js C:\path\to\filled-vm-real-install-smoke.json
```

For a prompted import flow, run:

```powershell
node scripts/collect-vm-real-install-smoke-evidence-guided.js
```

If the VM returns the whole `runtime/vm-real-install-smoke-transfer` folder and the evidence remains at `runtime/vm-real-install-smoke-transfer/vm-real-install-smoke-package/evidence/vm-real-install-smoke.json`, collect it with:

```powershell
node scripts/collect-vm-real-install-smoke-evidence.js
```

If the filled JSON has already been saved to the default project path, run:

```powershell
node scripts/write-vm-real-install-smoke-template.js
node scripts/verify-vm-real-install-smoke-evidence.js
node scripts/verify-p0-status-report.js
```

`verify-vm-real-install-smoke-evidence.js` should pass only after real VM evidence exists. `verify-p0-status-report.js` will then report `p0-complete`.

## Evidence Template

```json
{
  "schemaVersion": "2026.06-p0-vm-real-install-smoke.v1",
  "verified": true,
  "verifiedAt": "2026-06-08T00:00:00.000Z",
  "tester": "",
  "vm": {
    "provider": "Hyper-V",
    "name": "",
    "os": "Windows 11",
    "cleanSnapshot": true,
    "disposable": true
  },
  "release": {
    "exeSha256": "",
    "manifestSha256": "",
    "sidecarSha256": ""
  },
  "package": {
    "zipSha256": ""
  },
  "run": {
    "runId": "",
    "startedFromDesktopEnvPage": true,
    "userClickedOneClick": true,
    "realInstallRequested": true,
    "desktopOneClick": true,
    "userAuthorized": true,
    "executorEnabled": true
  },
  "gates": {
    "authorizationTicketIssued": true,
    "runLockHeld": true,
    "freshEnvironmentCheckBeforeInstall": true,
    "commandLogsPrepared": true,
    "checksumVerifiedBeforeInstall": true,
    "commandAllowlistPassed": true,
    "processSealPassed": true
  },
  "flow": {
    "domesticSourceFirst": true,
    "fallbackPolicyObserved": true,
    "progressVisible": true,
    "logsVisible": true,
    "failureRecoveryAvailable": true,
    "completionRecheckPassed": true,
    "loginBlockedBeforeCompletion": true,
    "loginUnlockedAfterCompletion": true
  },
  "items": [
    { "id": "webview2", "state": "passed", "verified": true },
    { "id": "git", "state": "passed", "verified": true },
    { "id": "python", "state": "passed", "verified": true },
    { "id": "node", "state": "passed", "verified": true },
    { "id": "npm", "state": "passed", "verified": true },
    { "id": "claude", "state": "passed", "verified": true },
    { "id": "codex", "state": "passed", "verified": true }
  ],
  "artifacts": {
    "diagnosticsExportPath": "",
    "installRunSnapshotPath": "",
    "commandLogRoot": ""
  },
  "operatorConfirmedAllEvidenceChecked": true,
  "notes": ""
}
```
