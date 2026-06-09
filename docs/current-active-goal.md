# Current Active Goal

> 边界说明：所有工作必须受 `docs/project-boundary.md` 约束。唯一当前项目目录是 `C:\Users\MSI\Desktop\aiAIgzx`，桌面快捷方式只是测试入口，不是项目根。

## 2026-06-09 当前总目标

你的第一目标是用你的所有资源推进任务，管理任务方向，并且尽快按要求完成任务。

这里的“任务”不是某一个包号、某一次 VM 测试、某一份诊断，也不是等待用户反馈。真正目标是把 AI Code Hub 桌面端 P0 做到可交付闭环：

```text
用户双击桌面软件
-> 默认进入环境检测
-> 自动识别 WebView2 / Git / Python / Node.js / npm / Claude Code / Codex
-> 缺失或异常项可一键安装/修复
-> 国内源优先，失败自动切换后备国内源，最后 fallback 到国外源
-> 每一步有进度、日志、失败原因、重试/恢复路径
-> 每项安装后重新验证
-> 环境未通过前不能进入登录和主功能
-> 环境通过后进入登录
-> 登录后进入主软件
-> 在干净 VM / 另一台真实客户机上留下真实安装 smoke 证据
```

当前最新客户包 `20260609-201137` 只是当前测试入口，不是最终目标本身。总控醒来后要围绕 P0 完工主动推进：能修代码就修代码，能补脚本就补脚本，能跑验证就跑验证，能减少用户测试摩擦就减少摩擦，能用本机受控真实测试复现就复现。

当前第一落地任务：桌面上必须有一个稳定、好看的 `AI Code Hub 测试端` 入口，让产品负责人随时双击打开桌面端 APP 操作测试，不再反复翻 runtime、找 zip、找 exe。这个入口由 `INSTALL-DESKTOP-TEST-ENTRY.cmd` / `scripts/install-desktop-test-entry.ps1` 维护：它会校验 latest handoff 包 SHA256，解压到桌面测试端文件夹，创建带自定义图标的桌面快捷方式。

## 唯一项目目录

```text
C:\Users\MSI\Desktop\aiAIgzx
```

创建对话、读取代码、写文件、运行验证、打包、收集诊断、提交推送，都必须围绕这个目录。不要创建到 projectless、桌面父目录或任何旧项目目录。

## 当前最近交付物

当前唯一允许用户/客户机测试的包：

```text
C:\Users\MSI\Desktop\aiAIgzx\runtime\customer-real-use-handoff-latest\AI-Code-Hub-customer-real-use-job-retry-fix-20260609-201137.zip
SHA256: 3D32C3B67F2D5EEEFFBE7273C6280A63238AE64F06181C4FB380EF991E872E81
```

旧包 `20260609-190215` 以及更早包全部作废。不要让用户反复测试旧包，不要用旧包诊断判断新包质量。

`Claude Desktop / Claude Code Desktop` 和 `Codex Desktop App` 已加入 `env/manifest.json`，但它们是推荐的手动官方 GUI 项，不是 P0 必装阻塞项。P0 必装仍然是 WebView2、Git、Python、Node.js、npm、Claude Code、Codex。

## 桌面测试端常驻入口

必须维护一个桌面测试入口，方便产品负责人随时打开并测试：

```text
C:\Users\MSI\Desktop\AI Code Hub 测试端.lnk
C:\Users\MSI\Desktop\aiAIgzx\runtime\desktop-test-entry\app\AI-Toolbox.exe
```

规则：

- 每次刷新客户包后，运行 `INSTALL-DESKTOP-TEST-ENTRY.cmd` 更新桌面测试端。
- 桌面只能放一个快捷方式图标，不能把测试端文件夹散放在桌面上。
- 入口必须绑定 latest handoff 包，并先校验 SHA256。
- 桌面快捷方式必须使用自定义图标，不使用默认齿轮图标。
- 桌面测试端只是方便本机操作测试，不替代干净 VM / 另一台真实客户机最终证据。

## 近期 GUI 桌面端 APP 纳入目标

产品负责人明确要求：AI Code Hub 桌面端 APP 要把近期好用、带操作界面的官方桌面软件纳入规划和环境清单，当前重点就是这两个：

1. `Claude Desktop / Claude Code Desktop`
2. `Codex Desktop App`

这两个不是抽象“以后再说”的软件，而是当前总控必须持续跟进的近期 GUI 桌面端目标。处理原则：

- 先写入 `env/manifest.json` 和总控目标，保证产品路线不会忘掉它们。
- 当前作为推荐 GUI 项，不阻塞 P0 登录门禁和必装闭环。
- 只使用官方来源；没有稳定 Windows 安装器 URL、checksum、静默安装参数前，不做自动安装。
- 后续一旦官方提供可验证安装契约，就升级为可一键安装/修复的软件适配器。
- UI/文案要让用户知道：CLI 的 Claude Code / Codex 是 P0 必装，GUI 桌面端是推荐增强入口。

官方跟踪入口：

- Claude Code Desktop: `https://code.claude.com/docs/en/desktop`
- Claude Desktop download: `https://claude.ai/download`
- Codex app: `https://openai.com/codex/`
- Codex docs: `https://developers.openai.com/codex/`

## 真实测试规则

产品负责人已经明确同意：可以在当前这台电脑上进行本机受控真实安装测试。这条授权已经成立，不允许后续再把“是否同意本机真实安装”当成 blocker。

本机真实测试用于辅助验证、复现问题和修复项目代码，不能替代最终客户机证据。真实系统修改必须通过项目受控链路发生：

- 桌面端一键安装/修复流程。
- 受控 sidecar 执行器。
- 项目内明确命名的本机真实安装 smoke 脚本，例如 `RUN-LOCAL-REAL-INSTALL-SMOKE.cmd` 或 `scripts/run-local-real-install-smoke.js --execute`。

不能绕过项目受控链路用零散手工命令真实安装。

最终 P0 有效证据必须来自干净 VM / 另一台真实客户机。没有外部证据回来时，不能原地等待；要继续做能减少测试失败和用户折腾的改进，例如：

- 固化 latest handoff，避免旧包误测。
- 补双击入口。
- 补诊断自动导入分析。
- 补旧残留清理和校验。
- 补失败日志摘要。
- 补本机受控 smoke 辅助验证。

## 每次醒来第一动作

先短复盘，不允许把复盘变成一轮工作的主体：

1. 确认目录是 `C:\Users\MSI\Desktop\aiAIgzx`。
2. 查看 Git 状态。
3. 读取 `PROJECT_CONTROL.md`。
4. 读取本文件。
5. 读取 `docs/development-progress.md` 最新顶部记录。
6. 检查核心文件：`env/manifest.json`、`sidecar-src/dev-sidecar.js`、`src/app/app.js`、`frontend/dist/src/app/app.js`、关键验证脚本。
7. 查看已有对话状态。不能正确绑定到本项目目录时，本轮派发 0 个对话，由总控直接推进。
8. 汇总当前最大缺口，然后立刻进入实现、验证或交付动作。

## 对话管理

可以并且应该主动管理 Codex 对话，但必须创建到正确项目目录。需要时主动：

- 创建新对话。
- 给已有对话发短任务。
- 读取进度。
- 追问结果。
- 要求跑偏或冲突的对话停止。
- 归档完成、跑偏、重复、无效或冲突的对话。

子对话默认不允许开长时间追求目标。子对话只是帮手，最终判断、验收、提交、推送责任在总控。

## 推进纪律

- 默认工作是实现、验证、交付。
- 禁止把“只看代码、写状态、原地等用户、原地等 Git、原地等 VM”当作默认工作方式。
- 不能只看代码、只汇报、只总结、只等 Git、只等 VM、只等用户。
- Git push 堵塞时，记录 blocker，但继续推进本地可完成层。
- 临时“只看不改”只对用户指定的临时参考目录生效，不得写入长期目标。
- 用户临时要求“只看代码”“不要改某个参考目录”时，只在该次临时任务内生效。
- 不能只说“需要 VM”；当 VM evidence 还没回来时，必须继续减少测试摩擦、刷新 handoff、补证据收集或给出可执行下一步。
- 出现失败后，先读最新包生成的最新 `desktop-diagnostics-*`，再定位、修复、重建、验证。
- 不使用 `git add -A`，除非用户明确确认整个工作树范围。

## P0 完成标准

1. 桌面端默认打开环境检测页，而不是登录页。
2. 能正确显示已安装、未安装、需修复、失败、安装中、已验证。
3. 一键安装/修复能按顺序处理必装项。
4. 国内源优先，失败自动 fallback。
5. 每项安装后必须重新校验。
6. 有进度、日志、失败原因、重试/恢复路径。
7. 环境未通过前不能进入登录/API/启动工具页面。
8. 环境通过后进入登录。
9. 登录后进入主软件。
10. 诊断导出包含 SUMMARY、runtime-artifacts、install-runs、command-logs、handler-transactions 和 app.log。
11. 最新客户包通过包级验证，且用户只需要测试一个明确版本。
12. 干净 VM / 另一台真实客户机真实安装 smoke 有完整证据。
13. 稳定代码提交并推送。
14. 所有临时开发对话已完成或归档。
15. P1/P2 后续计划整理清楚。


