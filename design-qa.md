# Design QA

**Date**: 2026-06-06

## Scope

Prototype for AI Code Hub static UI:

```text
检测通过 -> 登录弹窗 -> 选择 Claude 线路 -> 点启用 -> 回启动台 -> 点启动 -> 显示运行中
```

## Checks

| Requirement | Evidence | Result |
|---|---|---|
| Uses Product Design brief and reference screenshots | UI structure follows the provided environment check, API channel, launcher, account, and update screenshots | passed |
| Commercial but beginner-friendly | Copy avoids technical analysis and uses guided action text | passed |
| Includes environment detection | `index.html` has environment page and `runCheck()` state flow | passed |
| Detection opens login | `runCheck()` calls `openLogin()` after all checks pass | passed |
| Login continues to Claude line selection | `finishLogin()` sets logged-in state and calls `setView("api")` | passed |
| Claude line can be enabled | `.enable-line` buttons call `enableLine()` | passed |
| Enabling line returns to launcher | `enableLine()` calls `setView("launcher")` | passed |
| Launcher starts Claude | `startClaude()` changes badge/status/button to running state | passed |
| No old Workbench concepts | Search found no software library/workflow/create software UI in prototype files | passed |
| Local HTTP availability | `Invoke-WebRequest http://127.0.0.1:18777/index.html` returned 200 | passed |
| JS syntax | `node --check src/app/app.js` passed | passed |
| Static UI flow verification | `node scripts/verify-ui.js` passed all checks | passed |
| Commercial launcher direction | Launcher now follows the reference pattern: `+ 启动 AI 工具`, three simple cards for Claude / Codex / Shell, lighter copy and clearer action state | passed |
| Commercial API settings direction | API page now follows the reference pattern: settings header, tabs, account status strip, three preset line cards, selected custom line card, floating add button | passed |
| Warm yellow background removed | CSS search found no old warm background colors such as `#fbfaf8`, `#f8f7f5`, `#fff5f0`, `#fff4ef`, `#fff3ef` | passed |
| Chinese text integrity | Search found no mojibake markers such as `锛`, `绾`, `鐧`, `妫`, `�` in `index.html` or `src` | passed |

## Browser Visual QA

The in-app Browser plugin blocked both `file://` and `http://127.0.0.1:18777` access due to its URL/network policy. Because of that, screenshot-based visual QA could not be completed in the plugin.

## Final Result

final result: blocked

Reason: coded prototype exists, static flow verification passes, and UI has been updated toward the selected reference screenshots. Product Design browser screenshot comparison is blocked by the browser policy for the local URL, so final visual matching still needs the user-side browser refresh.
