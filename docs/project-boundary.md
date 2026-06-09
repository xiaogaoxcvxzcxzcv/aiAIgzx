# Project Boundary

## Current Project Root

The only active AI Code Hub project directory is:

```text
C:\Users\MSI\Desktop\aiAIgzx
```

All code edits, scripts, builds, diagnostics, handoff files, runtime outputs, and AI/helper conversation work must stay inside this directory unless the user explicitly names a different temporary reference target.

## Allowed External Entry

The desktop shortcut may live outside the project because Windows shortcuts belong on the user desktop:

```text
C:\Users\MSI\Desktop\AI Code Hub 测试端.lnk
```

That shortcut must point back into the active project:

```text
C:\Users\MSI\Desktop\aiAIgzx\runtime\desktop-test-entry\app\AI-Toolbox.exe
```

The shortcut is only a test entry for the product owner. It is not a second project root.

## Runtime And Generated Files

Generated files belong under:

```text
runtime\
build\
sidecars\env-sidecar.exe
```

`runtime\` may contain logs, diagnostics, copied customer packages, extracted test apps, VM transfer folders, and generated reports. These files are not source-of-truth product architecture documents.

## Historical References

Historical docs may mention previous work or old paths for audit history. They must not be used as active instructions.

The old `ai-workbench` project is only a historical parts reference. Do not switch into it, copy its product shell, or run its scripts unless the user explicitly asks for a bounded reference inspection.

Forbidden as active work roots:

```text
C:\Users\MSI\Desktop\AIgjx
any previous ai-code-hub-clean path
projectless conversations
desktop parent folders
```

## Prompt And Document Classification

Active entry documents:

- `AGENTS.md`
- `PROJECT_CONTROL.md`
- `docs/current-active-goal.md`
- `docs/project-boundary.md`
- `docs/project-framework.md`
- `docs/desktop-development-plan.md`
- `docs/modules/env-checker.md`

Legacy or supporting documents:

- `docs/development-progress.md` is an audit log; read only the latest relevant tail.
- `docs/total-control-goal-prompt-v4.md` is a control prompt snapshot, not a second project root.
- `.txt` mirrors are compatibility copies and must follow the `.md` source when edited.

## Enforcement

Run this after boundary-sensitive changes:

```powershell
node scripts/verify-project-boundary.js
```

The verifier must fail if active source, docs, or scripts point back to previous active project roots.
