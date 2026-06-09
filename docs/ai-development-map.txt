# AI 工具箱开发地图

**最后更新：2026-06-07**  
**当前路线：Windows 桌面端环境检测 + 一键自动安装。**

> 重要：本地图覆盖旧路线。旧的“API 线路管家 / 一键启动器优先”不能再作为开发方向。API 线路、启动工具、余额用量、配置恢复都是环境通过后的配套能力。

## 1. 当前唯一目标

```text
做一个 Windows 桌面端环境管家：
用户打开软件后，第一眼看到环境检测；
缺什么环境，点一次“一键安装”；
软件自动使用国内源优先、国外源兜底；
逐项安装、逐项校验；
全部通过后再进入登录、启动工具、API 线路和余额用量。
```

## 2. 必读入口

后续 AI 或开发者必须先读：

```text
AGENTS.md
docs/ai-workflow-prompt.md
docs/desktop-development-plan.md
docs/modules/env-checker.md
docs/ai-development-map.md
docs/project-strategy-notes.md
docs/development-progress.md
```

## 3. 目标架构

```text
aiAIgzx/
├── AGENTS.md
├── README.md
├── wails.json                    # 已创建：Wails 桌面端配置
├── main.go                       # 已创建：Wails 主程序入口
├── frontend/                     # 已创建：桌面端嵌入资源目录
│   ├── index.html
│   ├── src/
│   └── assets/
├── src/                          # 桌面 UI 开发源，与 frontend/dist 保持同步；不是网页优先路线
│   ├── app/
│   ├── styles/
│   └── assets/
├── sidecars/
│   └── env-sidecar.exe           # 后续发布版：本地环境能力服务
├── sidecar-src/                  # 已创建：canonical 开发版 sidecar 源码
├── env/
│   ├── manifest.json             # 同源环境清单
│   ├── installers/
│   ├── cache/
│   └── logs/
├── docs/
│   ├── desktop-development-plan.md
│   ├── ai-development-map.md
│   ├── development-progress.md
│   ├── project-strategy-notes.md
│   └── modules/
└── server.js                     # 旧兼容预览包装，不是 canonical sidecar
```

## 4. 分层规则

```text
桌面主程序 Wails
  → 管窗口、单实例、sidecar 生命周期、安装器集成

前端 UI
  → 管页面展示、按钮、进度、状态、日志折叠

sidecar 本地服务
  → 管真实检测、下载、安装、校验、日志、诊断报告

env/manifest.json
  → 统一定义检测什么、安装什么、校验什么

SQLite / app.log
  → 管本地状态、安装历史、诊断记录
```

禁止页面直接执行系统命令、直接安装软件、直接写配置文件。

## 5. P0 模块

### desktop-shell

职责：

- 搭建 Wails / WebView2 桌面端。
- 启动后默认进入环境检测窗口。
- 启动并管理 `env-sidecar.exe`。
- 生成本地临时 token，保护 sidecar API。
- 最终打包为 Windows 安装器。

对应文档：

```text
docs/desktop-development-plan.md
```

### env-checker

职责：

- 读取 `env/manifest.json`。
- 检测 Node.js、npm、Git、Python、Claude Code、Codex、WebView2。
- 展示已安装 / 未安装 / 检测中 / 安装中 / 安装完成 / 安装失败。
- 一键安装缺失项。
- 国内源优先，失败自动切换国外源。
- 每项安装后校验。
- 全部完成后重新检测。
- 环境通过后进入登录。

对应文档：

```text
docs/modules/env-checker.md
```

## 6. P1/P2 配套模块

这些模块可以做，但不能抢在环境检测和一键安装之前。

```text
auth-account
  环境通过后的登录、账号状态、余额用量。

api-channel
  环境通过后的 API 线路选择、自定义 BaseURL / API Key。

process-launcher
  环境通过后的 Claude / Codex 启动和运行状态。

config-injector
  带备份、校验、恢复的配置写入。真实写入必须晚于恢复方案。
```

## 7. 历史参考使用边界

旧 `ai-workbench` 只能作为历史零件参考，不能作为当前项目入口、工作目录或脚本执行目录。默认不要进入外部旧目录；只有用户明确要求做有边界的参考检查时，才允许只读查看。

可以参考：

- SQLite 存储。
- 进程检测。
- 端口检测。
- 下载和安装思路。
- API Key / BaseURL CRUD 的底层能力。

不能搬：

- Workbench 总壳。
- 软件库。
- 工作流画布。
- 软件创建器。
- 无关页面、无关产品概念。

## 8. 第一阶段开发顺序

```text
1. 维护已创建的 Wails / WebView2 桌面壳，继续保持默认进入环境检测
2. 维护已接入的 frontend/dist 桌面 UI，避免登录/API/启动器抢在环境页前面
3. 维护已创建的 env/manifest.json，补齐真实安装数据
4. 维护 canonical 开发版 sidecar：sidecar-src/dev-sidecar.js
5. 验证 Wails 真实窗口启动，并确认 sidecar /health 必须 ok:true + manifestReady:true 才注入 baseUrl
6. 选择 sidecar 打包路线，生成 sidecars/env-sidecar.exe
7. 在用户明确授权后实现真实下载、hash 校验、安装和安装后复检
8. 完善日志、缓存、诊断报告和失败继续修复
9. 环境通过后接登录和后续页面
10. 打包 Windows 安装器
```

## 9. 最终真实 P0 验收标准（当前未完成）

下面是真实 P0 的最终验收，不是当前完成状态。当前已经验证 dry-run / preflight / real-install-plan；真实下载、hash 校验、安装执行、安装后复检和发布版 sidecar 仍需继续开发。

```text
干净 Windows 电脑
→ 打开软件
→ 第一屏显示环境检测
→ 缺失项显示未安装
→ 点击一键安装
→ 软件按顺序安装缺失项
→ 每项安装后校验
→ 国内源失败时自动切国外源
→ 全部完成后重新检测
→ 环境通过后进入登录
```

部分环境已安装时：

```text
已安装项跳过
缺失项自动安装
失败项可继续修复
```

## 10. 禁止误读

如果看到旧文档、旧 UI 或旧代码里把 P1/P2 配套模块放到 P0 前面，必须按废弃路线处理。

废弃路线的典型特征：

```text
先做 API、登录、启动器、余额或配置写入
把桌面端当成可选外壳
把旧后端结构当成当前平台架构
绕开 env/manifest.json 做检测或安装
```

当前正确路线只有一句：

```text
Wails / WebView2 桌面壳 + env-sidecar.exe + env/manifest.json，先做环境检测和一键安装。
```

## 11. Stage 1 当前落地状态

截至 2026-06-07，第一阶段已经开始落地，后续 AI 不要再把这些内容当成“尚未创建”的空白任务。

已创建：
- `go.mod`
- `main.go`
- `app.go`
- `wails.json`
- `frontend/dist/`
- `frontend/dist/index.html`
- `frontend/dist/src/app/app.js`
- `frontend/dist/src/app/desktop-bridge.js`
- `env/manifest.json`

当前 Stage 1 能力：
- Wails / WebView2 桌面壳结构已存在。
- 桌面壳嵌入资源目录为 `frontend/dist`。
- 默认入口是环境检测页 `env`。
- 前端已预留 Wails 调用：`GetDesktopBootstrap`、`GetDefaultView`、`GetSidecarConfig`。
- 已有 `scripts/verify-desktop-shell.js` 可静态验证 Wails 桌面壳契约：`frontend/dist` 嵌入、默认环境页、sidecar token/baseUrl/runtimeDir 注入预留和 `env-sidecar.exe` 生命周期。
- 已有 `scripts/verify-desktop-toolchain.js` 可检查 Go / gofmt / Wails CLI / Node / release sidecar 是否可用；它只输出 PASS/INFO，不安装任何软件。
- 已有 `scripts/write-desktop-readiness-report.js` 可生成 `runtime/desktop-readiness/desktop-readiness.json`，汇总桌面运行 ready 状态、阻塞项和下一步动作。
- UI 已展示 Node.js、npm、Git、Python、Claude Code、Codex、WebView2。
- 环境未通过前，登录、API 线路、账户、启动器等后续页面不能作为主路径进入。
- 前端已新增统一门禁 `ensureEnvironmentReady`，登录完成、保存账号登录、测试账号、注册登录、API 设置、历史 session 恢复都必须等待环境通过。
- `env/manifest.json` 已定义国内源优先、国外源兜底、安装顺序，并已开启 guarded real install。
- `env/manifest.json` 已升级为真实安装清单，包含全局安装策略、超时、安装范围、最低版本、目标版本、下载源、checksum、安装参数、verify、recovery、provenance 等字段。
- `server.js` 仍是旧兼容预览包装；真实环境能力以 `sidecar-src/dev-sidecar.js` 和发布版 `sidecars/env-sidecar.exe` 为准。
- `sidecar-src/dev-sidecar.js` 已读取 `env/manifest.json`，不再硬编码环境项。
- sidecar 检测已支持 `minimumVersion` 判断：命令存在但版本低于最低要求时会返回 `repair`，不会误判为通过。
- `server.js` 现在只是开发期启动包装。
- 已有开发版 sidecar API：`/health`、`/api/env/manifest`、`/api/env/check`、`/api/env/install`、`/api/env/jobs/:jobId`、`/api/logs/latest`。
- 已新增 `/api/env/manifest/validate`，作为真实安装资料和依赖完整性安全闸门；当前应确认 manifest 已具备版本、直链、checksum/integrity、静默参数、provenance 和安装后校验。
- 已新增 `scripts/verify-real-install-readiness.js`，作为本地非破坏性 readiness 验证；当前正确结果是 enabled-but-gated，裸真实安装仍被授权/桌面一键门控挡住。
- 已新增 `/api/env/install/preflight`，作为一键安装前的计划预检接口；它返回依赖展开、源尝试、跳过/安装项和 guarded real install 门控状态，不创建 job。
- 已新增 `/api/env/install/plan`，作为真实安装执行计划接口；它生成下载、hash、安装、校验步骤。普通 API/本地验证仍 `willExecute: false`；只有桌面环境页一键授权 payload 才能进入真实路径。
- `/api/env/install` 对裸真实安装、伪造授权或缺少桌面一键来源的请求会返回 403/blocked，不创建真实安装任务。
- 前端“一键安装”按钮已接入 `/api/env/install/preflight`；用户点击后先看到软件自动确认的缺失项、依赖顺序、国内源优先和国外源兜底计划，再进入 dry-run job。
- 环境页安装面板已有结构化结果列表，会按环境项显示状态、安装源和校验结果，避免用户只能读日志。
- 最近安装任务失败或未完成时，环境页会把可继续修复项同步显示到结果列表，已成功项不会重复处理。
- 一键安装已有 dry-run job 队列，能展示排队、准备下载、安装中、校验中、安装完成、已跳过等状态。
- dry-run job item 已记录 `sourceAttempts`，明确国内源优先、国外源兜底，以及当前源的真实安装门控状态。
- 前端安装日志会把带 `source` 的事件显示为“国内源 / 国外源”，让用户能看到后台自动切换源。
- 安装队列已支持按 `dependsOn` 自动展开依赖，例如只修复 `codex` 时会自动加入 `node`、`npm`，并继续按 manifest `order` 执行。
- manifest 验证已包含依赖完整性检查：依赖项必须存在、依赖顺序必须正确、不能循环依赖。
- 安装 job 已提供 `currentItemName`，前端安装标题优先显示产品名，避免只显示 `codex` 这类内部 id。
- dry-run job 保留真实安装门控说明，但开发主机 dry-run 不代表真实安装成功。
- 环境页已有安装进度面板和安装日志区域。
- 已有 `scripts/verify-sidecar.js` 可验证 sidecar dry-run API。
- 已有 `scripts/verify-ui.js` 可验证环境优先 UI 结构、安装结果列表、失败后继续修复结果展示、前端先调用 `/api/env/install/preflight` 再进入 `/api/env/install` job 流程、诊断/继续修复入口和旧 `/api/env/repair` 前端调用未回流。
- 已有 `scripts/verify-environment-gate.js` 可验证环境未通过前，登录/API/账户/启动器等后续入口不能绕过环境检测。
- 已有 `scripts/verify-real-install-readiness.js` 可验证真实安装已进入 enabled-but-gated 状态，并确认裸真实安装仍被授权/桌面一键门控挡住。
- `scripts/verify-real-install-readiness.js` 和 `scripts/verify-sidecar.js` 现在还验证普通 API/本地验证不执行真实安装，并验证裸真实安装请求被拒绝。
- sidecar 原型支持可选 token 校验，写入和私有接口可通过 `X-AI-Toolbox-Token` 保护。
- 前端已通过 `sidecarFetch` 使用桌面桥接注入的 `sidecar.baseUrl` 和 `sidecar.token`。
- Wails `GetSidecarConfig` 已预留 `baseUrl`、`tokenRequired`、`managedByShell`、`mode`、`runtimeDir` 字段。
- Wails 主程序已预留 `sidecars/env-sidecar.exe` 生命周期管理：查找 exe、随机端口、注入 token、注入 `AI_TOOLBOX_RUNTIME_DIR`、关闭时 kill 进程。
- 新增 `sidecars/README.md` 记录发布版 sidecar 放置位置和环境变量契约。
- sidecar 开发原型默认 runtime 已切到用户配置目录；测试脚本仍可显式指定项目内 `runtime/verify-sidecar`。
- sidecar 开发原型已支持本地 `app.log`。
- Wails 主程序启动 sidecar 后不会立刻暴露 `baseUrl`；必须等 `/health` 返回 `ok: true` 且 `manifestReady: true`，确认 `env/manifest.json` 可读后，才把 `sidecar.baseUrl` 交给前端。
- dry-run 安装任务已支持 `runId`、`resumeState` 和 `install-runs/*.json` 快照持久化。
- 已新增 `/api/env/jobs/latest`，可读取最近安装任务快照，为后续失败恢复打底。
- 已新增 `/api/env/jobs/:runId/resume` dry-run 继续修复接口，会根据快照只重试失败或未完成项。
- `/api/diagnostics/export` 已能生成 `diagnostics/diagnostics-*.json`。
- 诊断报告会包含 `installRunsDir` 和最近 `installRuns`。
- 环境页已提供“导出诊断报告”入口。
- 环境页已提供“上次安装任务 / 继续修复”入口，并会列出将继续修复的具体环境项。
- 一键安装 job 完成后，前端会自动重新检测；复检通过后才进入登录。
- `.gitignore` 已忽略 runtime、缓存、日志和 sidecar exe 产物。
- `runtime/desktop-readiness/desktop-readiness.json` 是本机生成报告，不是发布产物。

尚未完成：
- P0 还差干净 Windows VM 里的真实桌面一键安装 smoke evidence。
- `runtime/p0-status/vm-real-install-smoke.json` 还不存在，所以 P0 状态仍是 `blocked-by-vm-real-install-smoke` / `9/10`。
- 尚未把 VM evidence 导入项目并通过 `scripts/verify-vm-real-install-smoke-evidence.js`。
- 安装器、代码签名、发布渠道和 P1/P2 功能仍在 VM smoke 之后。

当前验收边界：
- `node scripts/verify-vm-real-install-smoke-ready.js` 通过，只证明 VM 交付包和本地验证链路就绪，不代表真实安装已经跑过。
- `node scripts/verify-sidecar.js`、`node scripts/verify-desktop-bootstrap.js`、`node scripts/verify-desktop-env-check.js`、`node scripts/verify-desktop-install-dry-run.js` 和 `node scripts/verify-desktop-install-recovery.js` 通过，只证明开发主机非破坏性链路没有退化。
- 真实 P0 完成必须覆盖干净 Windows VM 中的桌面窗口、发布版 sidecar、真实下载、hash/integrity 校验、逐项安装、安装后复检、失败恢复和登录解锁。
- 返回的 VM evidence 必须由 `node scripts\collect-vm-real-install-smoke-evidence.js` 导入，并由 `node scripts\verify-vm-real-install-smoke-evidence.js` 验证到 P0 10/10。

