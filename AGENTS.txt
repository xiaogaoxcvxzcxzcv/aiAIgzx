# AGENTS.md - AI 工具箱开发入口规则

> 强制规则：任何 AI 或开发者进入本项目后，必须先读本文件。  
> 当前开发路线已经改为：**Windows 桌面端环境检测 + 一键自动安装**。  
> 旧的“API / 启动器优先”写法已经降级为后续配套能力，不能再作为主开发路线。

## 0. 快速入口

唯一当前项目根目录是：

```text
C:\Users\MSI\Desktop\aiAIgzx
```

所有代码、脚本、构建、诊断、runtime、handoff 和 AI/子对话工作都必须围绕这个目录。不要把旧项目路径、桌面父目录或 projectless 对话当成项目根。详细边界见 `docs/project-boundary.md`。

先确认方向，但不要把阅读当成交付。默认只读本文件、当前任务相关文档段落，以及 `docs/development-progress.md` 最新尾部。

需要更多上下文时，按相关性读取：

1. `AGENTS.md`
2. `docs/project-boundary.md`
3. `docs/project-framework.md`
4. `docs/desktop-development-plan.md`
5. `docs/modules/env-checker.md`
6. `docs/development-progress.md` 最新尾部

快速读取是为了立刻推进当前任务；阅读只能定位方向，不能成为本轮交付。除非用户明确临时限制为外部参考或安全边界内的阅读，否则开工后必须交付代码、脚本、验证结果、文档证据、VM transfer 刷新、证据收集改进或下一步可执行动作。

## 1. 当前唯一主线

```text
项目名称：AI 工具箱 / AI Code Hub
项目类型：Windows 桌面端环境管家
核心目标：帮小白用户自动检测并一键安装 Claude / Codex 所需电脑环境。
技术路线：Wails / WebView2 桌面壳 + env-sidecar.exe + env/manifest.json + 本地 SQLite/日志。
第一屏：环境检测窗口。
第一主按钮：一键安装。
```

产品真正精髓：

```text
用户下载软件
→ 双击打开
→ 自动进入环境检测
→ 显示哪些已安装、哪些未安装
→ 用户点击“一键安装”
→ 后台优先国内源
→ 国内源失败自动切国外源
→ 按顺序安装缺失项
→ 每项安装后校验
→ 全部完成后重新检测
→ 环境通过后进入登录
→ 登录后才进入启动工具、API 线路、余额用量等页面
```

## 2. 已废弃的旧路线

以下理解不能再作为主线：

- 把 API、启动器、余额、配置写入提前到 P0。
- 把桌面端当成可选外壳。
- 把技术选型当成未确定状态。
- 把旧后端结构当成当前平台架构。

正确理解：

- 桌面端不是后续可选项，桌面端是 P0。
- 环境检测和一键安装不是附属功能，是产品主价值。
- API 线路、余额、配置恢复、启动 Claude / Codex 都是环境通过后的配套能力。
- 技术路线已经优先定为 Wails / WebView2 + sidecar。

## 3. 产品边界

允许做：

- Windows 桌面端壳。
- 首次启动自动环境检测。
- 内置环境清单 `env/manifest.json`。
- Node.js、npm、Git、Python、Claude Code、Codex、WebView2 检测。
- 一键自动安装缺失环境。
- 国内源优先、国外源兜底。
- 安装进度、安装日志、安装后校验。
- 断点续装、失败重试、诊断报告。
- 环境通过后的登录、API 线路、余额用量、工具启动、配置恢复。

禁止做：

- 禁止把第一屏做成登录页、API 线路页、启动器页或营销页。
- 禁止让小白用户选择安装源、版本、命令、镜像、路径。
- 禁止把 API 线路当成当前主线。
- 禁止把项目做成 AI Workbench、软件库、工作流画布、通用软件创建平台。
- 禁止搬旧 `ai-workbench` 的 `WorkbenchShell`、`WorkflowCanvas`、`SoftwareLibrary`、`CreateSoftware` 等产品结构。
- 禁止为了复用旧代码而复制旧产品方向。
- 禁止发布版桌面壳在没有 `env-sidecar.exe` / `sidecar.baseUrl` 时用前端模拟结果放行登录或后续页面。
- 禁止桌面壳在 sidecar `/health` 未返回 `ok: true` 和 `manifestReady: true` 前暴露 `sidecar.baseUrl` 或进入环境放行判断。
- 禁止在开发主机私自触发真实下载安装。真实安装开关已进入 enabled-but-gated 状态，但只能从桌面环境页一键授权路径进入；首次端到端实测必须在干净 Windows VM 或一次性机器完成。

## 4. 当前架构方向

```text
AI工具箱.exe
  Wails / WebView2 桌面主程序
  负责窗口、单实例、启动顺序、sidecar 生命周期

frontend/
  桌面 UI
  第一屏环境检测
  后续登录、API 线路、启动工具、余额用量、设置恢复

sidecars/env-sidecar.exe
  本地能力服务
  负责检测、下载、安装、校验、日志、诊断报告

env/manifest.json
  同源环境清单
  负责定义检测什么、安装什么、校验什么、依赖顺序是什么

AppData/AI工具箱/
  app.log
  data.db
  install-logs/
  cache/
  diagnostics/
```

核心原则：

```text
前端只展示和交互
sidecar 负责真实系统能力
manifest 统一检测、安装、校验
用户只点“一键安装”
```

## 5. 模块优先级

### P0：desktop-shell

桌面端壳是当前必须做的第一层。

- Wails / WebView2 桌面窗口。
- 启动后默认进入环境检测。
- 启动和管理 `env-sidecar.exe`。
- 生成本地 token，只允许前端安全调用 sidecar。
- 后续打包成 Windows 安装器。

参考文档：`docs/desktop-development-plan.md`

### P0：env-checker

这是产品主模块。

- 读取 `env/manifest.json`。
- 检测 Node.js、npm、Git、Python、Claude Code、Codex、WebView2。
- 显示已安装 / 未安装 / 安装中 / 安装完成 / 安装失败。
- 一键安装缺失项。
- 国内源优先、国外源兜底。
- 每项安装后校验。
- 全部完成后重新检测。

参考文档：`docs/modules/env-checker.md`

### P1：auth-account

环境通过后才进入。

- 登录账号。
- 账号状态。
- 余额和用量展示。

### P1：api-channel

环境通过后才进入。

- API 线路选择。
- 自定义 BaseURL / API Key。
- 线路状态、延迟、余额。

### P1：process-launcher

环境通过后才进入。

- 启动 Claude / Codex。
- 启动前检查环境是否仍然可用。
- 运行状态展示。

### P2：config-injector

必须在备份、验证、恢复机制完成后再做真实写入。

- Claude / Codex 配置写入。
- 写入前备份。
- 写入后校验。
- 一键恢复。

## 6. 历史参考使用规则

旧 `ai-workbench` 只能作为历史零件参考，不能作为当前项目入口、工作目录或脚本执行目录。默认不要进入外部旧目录；只有用户明确要求做有边界的参考检查时，才允许只读查看。

可以参考：

- 本地 SQLite 存储思路。
- 进程检测思路。
- 端口和健康检查思路。
- 下载、安装、启动的底层函数。
- API Key / BaseURL CRUD 的底层能力。

不能搬：

- Workbench 总壳。
- 软件库。
- 工作流画布。
- 软件创建器。
- 无关页面和无关产品概念。

## 7. 编码前必须确认

每次改代码前，先确认：

```text
本次任务属于哪个模块？
是否服务“环境检测 + 一键安装”主线？
是否会让 API 线路重新变成第一主线？
是否需要更新 manifest？
是否需要更新 desktop-development-plan 或 env-checker 文档？
是否涉及真实安装、写配置、启动进程等高风险动作？
是否有日志、校验、失败恢复？
```

如果答案不清楚，立刻读取最相关的文档或代码，把问题拆成可验证的小步骤；能安全推进的先推进。不能把“不清楚”当作停工理由，必须交付修复、验证结果或明确 blocker。

## 8. UI 原则

第一屏必须是环境检测窗口。

环境检测页必须包含：

- 环境项列表。
- 已安装 / 未安装状态。
- 当前正在安装哪一项。
- 一个主按钮：`一键安装`。
- 一个次按钮：`重新检测`。
- 可折叠的查看详情 / 日志区域。

环境通过后才出现：

- 登录。
- 启动工具。
- API 线路。
- 余额用量。
- 设置恢复。

## 9. 完成后必须收口

每次完成代码或文档改动后，必须按影响范围收口，不要为了收口制造无关文档 churn：

1. 更新 `docs/development-progress.md`。
2. 如果改变桌面端路线，更新 `docs/desktop-development-plan.md`。
3. 如果改变环境检测/安装规则，更新 `docs/modules/env-checker.md`。
4. 如果改变目录、架构或总控规则，更新对应控制文档。
5. 能跑就跑 build/test/lint 或静态检查。
6. 不能验证的地方写清楚原因。

当前至少要优先跑这些本地验证：

```powershell
node scripts/verify-ui.js
node scripts/verify-environment-gate.js
node scripts/verify-desktop-toolchain.js
node scripts/write-desktop-readiness-report.js
node scripts/verify-desktop-shell.js
node scripts/verify-release-layout.js
node scripts/verify-real-install-readiness.js
node scripts/verify-sidecar.js
```

含义：
- `verify-ui.js`：验证第一屏环境检测、一键安装、安装进度、安装结果列表、失败后继续修复结果展示、诊断/继续修复入口，以及前端会先走 `/api/env/install/preflight`，再走 `/api/env/install` job。
- `verify-environment-gate.js`：验证环境未通过前不能绕过登录、API、账户、启动器等后续入口。
- `verify-desktop-toolchain.js`：只检查 Go、gofmt、Wails CLI、Node.js 和发布版 sidecar 是否可用；不会安装软件，缺 Go/Wails 时只输出 INFO。
- `write-desktop-readiness-report.js`：生成 `runtime/desktop-readiness/desktop-readiness.json`，汇总桌面运行 ready 状态、阻塞项和下一步动作；不安装软件。
- `verify-desktop-shell.js`：验证 Wails 桌面壳契约、`frontend/dist` 嵌入、默认环境页、sidecar token/baseUrl/runtimeDir 注入预留、manifest-ready health 门槛，并验证桌面发布壳不允许开发 fallback 放行。
- `verify-release-layout.js`：验证发布包前置布局，确保 `frontend/dist`、`env/manifest.json`、sidecar 源、sidecars 目录和 Wails 嵌入配置齐全；缺少发布版 `sidecars/env-sidecar.exe` 时只提示 INFO，不假装发布完成。
- `verify-real-install-readiness.js`：验证真实安装元数据和执行器已进入 enabled-but-gated 状态；普通/本地验证仍不能执行，只有桌面一键授权、run lock、fresh check、checksum、日志和 VM 烟测条件满足后才允许真实路径。
- `verify-sidecar.js`：验证开发版 sidecar dry-run API、token、安装 preflight、安装队列、日志、诊断和恢复接口。

## 10. 最后提醒

当前不是做 API 线路管家，也不是先做启动器。  
当前是做一个 **Windows 桌面端环境管家**：打开就检测，缺什么就一键安装，装完再登录和启动工具。
