# AI 工具箱 / AI Code Hub

AI 工具箱当前主线是 **Windows 桌面端环境检测 + 一键自动安装**。

旧的“API / 启动器优先”说法已经不是主开发路线。API 线路、余额用量、配置恢复、工具启动都放在环境通过之后。

## 当前目标

```text
用户下载软件
→ 双击打开
→ 第一屏进入环境检测
→ 软件扫描 Node.js / npm / Git / Python / Claude Code / Codex / WebView2
→ 已安装显示“已安装”
→ 缺失显示“未安装”
→ 用户点击“一键安装”
→ 后台优先国内源
→ 国内源失败自动切国外源
→ 按顺序自动安装缺失项
→ 每项安装后校验
→ 全部完成后重新检测
→ 环境通过后进入登录
→ 登录后进入启动工具、API 线路、余额用量等后续页面
```

## 技术路线

```text
Wails / WebView2 桌面壳
→ env-sidecar.exe 本地能力服务
→ env/manifest.json 同源环境清单
→ SQLite + app.log 本地状态和日志
→ NSIS Windows 安装器
```

桌面端不是后续可选项，是当前 P0。

## 开工入口

唯一当前项目根目录是：

```text
C:\Users\MSI\Desktop\aiAIgzx
```

所有代码、脚本、构建、诊断、runtime、handoff 和 AI/子对话工作都必须围绕这个目录。桌面快捷方式只是测试入口，目标必须指回 `runtime\desktop-test-entry\app\AI-Toolbox.exe`。详细边界见 `docs/project-boundary.md`。

先确认方向，但不要把阅读当成交付。默认读 `AGENTS.md`、当前任务相关段落，以及 `docs/development-progress.md` 最新尾部；需要更多上下文时再按相关性读取：

1. `AGENTS.md`
2. `docs/project-boundary.md`
3. `docs/project-framework.md`
4. `docs/desktop-development-plan.md`
5. `docs/modules/env-checker.md`
6. `docs/development-progress.md` 最新尾部

除非用户明确要求只讨论或只看，否则开工后必须产出代码、脚本、验证结果、VM transfer 刷新、证据收集改进或下一步可执行动作。

## 当前项目状态

当前目录已经进入桌面端 P0 收尾：
- 已创建 Wails / WebView2 基础骨架：`go.mod`、`main.go`、`app.go`、`wails.json`。
- 已创建桌面端前端资源目录：`frontend/dist/`。
- 已创建同源环境清单：`env/manifest.json`。
- 已创建 sidecar 开发原型：`sidecar-src/dev-sidecar.js`。
- `sidecar-src/dev-sidecar.js` 是当前 canonical 开发 sidecar；`server.js` 只作为旧兼容预览包装。
- 已跑通 sidecar dry-run 队列：manifest 检测、token 校验、job 轮询、日志文件、诊断报告导出。
- 已新增 `scripts/verify-desktop-toolchain.js`：只检查 Go / gofmt / Wails CLI / Node / release sidecar 是否可用，不安装任何软件；当前缺 Go/Wails 时输出 INFO。
- 已新增 `scripts/write-desktop-readiness-report.js`：生成 `runtime/desktop-readiness/desktop-readiness.json`，汇总桌面运行工具链、sidecar、manifest 和真实安装阻塞项。
- 已新增 `scripts/build-sidecar-sea.js`：使用本机 Node SEA 生成 `sidecars/env-sidecar.exe`，不下载依赖、不安装软件、不修改系统环境。
- 已新增 `scripts/verify-release-sidecar.js`：启动发布版 sidecar，验证 `/health` 返回 `ok: true` 与 `manifestReady: true`，确认 direct sidecar startup/health 不会自行执行真实安装，并确认 manifest real install switch 已开启到桌面一键授权路径。
- 当前已生成并验证 `sidecars/env-sidecar.exe`，桌面壳可以优先使用发布版 sidecar；开发期 Node sidecar 仍作为 fallback。
- 已新增 `scripts/build-desktop.js`：隔离 Go build cache / module cache，避免 `runtime/` 缓存目录干扰 Wails 构建；当前已生成 `build/bin/AI-Toolbox.exe`，并把 `env/manifest.json` 与 `sidecars/env-sidecar.exe` 复制到 `build/bin` 发布目录。
- 已新增 `scripts/verify-desktop-bootstrap.js`：从 `build/bin` 运行 `AI-Toolbox.exe --smoke-bootstrap`，验证桌面 exe 能启动发布版 sidecar、默认第一屏为 `env`、读取 `build/bin/env/manifest.json`，并暴露 gated real-install bootstrap。
- 已新增 `scripts/verify-desktop-env-check.js`：从 `build/bin` 启动桌面 exe 和发布版 sidecar，实际调用 `/health`、`/api/env/manifest`、`/api/env/check`，验证发布目录里的环境检测链路可用。
- 已新增 `scripts/verify-desktop-install-dry-run.js`：从 `build/bin` 启动桌面 exe 和发布版 sidecar，实际调用 `/api/env/install/preflight`、`/api/env/install` 和 job 轮询，验证发布目录里的一键安装 dry-run 队列可用。
- 已新增 `scripts/verify-desktop-install-recovery.js`：从 `build/bin` 启动桌面 exe 和发布版 sidecar，模拟 `codex` dry-run 安装失败，再通过 `/api/env/jobs/:runId/resume` 继续修复，验证发布目录里的失败恢复链路可用。
- 已新增 `scripts/write-real-install-gap-report.js`：读取同源 `env/manifest.json` 和 `readinessMatrix`，输出 `runtime/real-install-gap/real-install-gap.json` 与 `.md`，用于确认真实安装资料和 provenance 仍保持完整。
- `env/manifest.json` 已升级为真实安装清单：包含安装策略、超时、安装范围、版本、下载源、校验、恢复策略等字段，并已开启 guarded real install。
- 已有 `/api/env/manifest/validate` 安全校验接口，用来确认真实安装资料、依赖顺序、下载源、checksum/integrity、静默安装参数和 provenance 完整。
- `/api/env/manifest/validate` 现在还返回 `readinessMatrix`：按每个环境项列出 `targetVersion`、国内/国外 `directUrl`、`fileName`、`checksum`、静默安装参数、npm `packageVersion`、npm integrity、来源证据和安装后校验是否齐全；真实路径会硬性要求 http(s) 直链、安全文件名、64 位 sha256、sha256/sha384/sha512 npm integrity 格式，以及每个安装源的 `provenance.referenceUrl`、`provenance.verifiedAt`、`provenance.verificationMethod`。
- 已有 `/api/env/install/preflight` 安装前预检接口：返回将处理哪些环境项、依赖展开、国内/国外源尝试和 guarded real install 计划；它只做预检，不创建安装任务。
- 已有 `/api/env/install/plan` 真实安装执行计划接口：生成下载、hash、安装、校验的结构化计划。普通 API/本地验证仍为 `willExecute: false`；只有桌面一键授权、run lock、fresh check、checksum、日志准备和命令 allowlist 全部满足后，真实 runner 才能进入可执行路径。
- 已有真实 runner 的源兜底决策计划：`fallbackPlan` 会把国内源标为 primary，国外源标为 fallback，并规定只有 primary 失败、下载失败、checksum 失败、安装失败或安装后校验失败时才进入 fallback；开发主机验证不执行真实安装。
- 已有离线缓存与 hash 校验执行原语：可以把本地 fixture 原子写入缓存路径并校验 sha256，用于验证后续下载器的落盘和校验链路。
- 已有受控 HTTP 下载底座：会生成 URL、缓存路径、临时文件、超时、重定向次数、尝试次数和 checksum 计划；默认不下载，外网下载默认关闭，只有显式传入下载开关并通过安全检查后才会把文件落到缓存并校验 sha256。
- 已有 fixture-only 安装器 spawn 壳：只允许显式启用后运行 fixture 目录内的假安装脚本，用来验证 spawn、退出码和日志链路；真实安装器、npm install 和 PATH 修改仍被禁止。
- 已有本地 fixture-only 安装流水线：只验证 `download → checksum → fixture spawn → marker verify`，用于证明一键安装底层链路顺序正确；它不运行真实安装器、不执行 `npm install`、不修改 PATH。
- 真实安装执行器已切到 implemented-but-gated：只有桌面一键授权、run lock、fresh environment check、checksum、日志准备和执行开关全部满足时才进入真实路径；普通 API 或缺少桌面一键来源的请求仍会 403。
- `/api/env/install` 如果收到裸 `realInstall: true` 等非桌面一键真实安装请求，会返回 403 和阻塞原因，不会创建真实安装任务。
- 前端“一键安装”按钮已接入 preflight：先展示缺失项、依赖展开和国内源优先/国外源兜底计划，再创建 dry-run 安装 job；不让小白用户选择源、版本、路径或命令。
- 环境页一键安装面板已有结果列表：每个环境项会显示当前状态、安装源和校验结果，用户不用读完整日志也能看懂安装进度。
- 上次任务失败或未完成时，环境页会直接显示可继续修复的环境项，已成功项不会重复处理。
- dry-run 安装任务已有 `runId` 和持久化快照，诊断报告会带上最近安装任务，为后续失败恢复打底。
- 已有 dry-run 继续修复接口和前端入口：最近任务存在失败/未完成项时，可从环境页继续修复。
- Wails 主程序已预留 `sidecars/env-sidecar.exe` 生命周期管理，并会把 sidecar runtime 目录指向用户配置目录。
- Wails 主程序启动 sidecar 后，会先访问 `/health`；只有 `ok: true` 且 `manifestReady: true` 时，才把 `baseUrl` 暴露给前端。
- Wails 主程序在开发期没有 `sidecars/env-sidecar.exe` 时，会尝试用本机 Node 启动 `sidecar-src/dev-sidecar.js`，模式为 `managed-dev-node-sidecar`。
- 前端一键安装完成后会自动重新检测；复检通过后才放行登录和后续页面。
- 前端进入环境页后会自动触发第一次环境检测；按钮保留为后续“重新检测”入口。
- 浏览器预览可以使用开发期 fallback 模拟环境流程；Wails / WebView2 桌面壳不允许靠 fallback 模拟通过，缺少 sidecar 时必须停留在环境检测页。
- 默认第一屏仍然是环境检测。
- 当前机器 Go / gofmt / Wails CLI / Node 已可用，Wails 桌面程序已编译为 `build/bin/AI-Toolbox.exe`，发布运行文件已同步到 `build/bin/env/manifest.json` 和 `build/bin/sidecars/env-sidecar.exe`；已通过 bootstrap smoke、发布版环境检测 smoke、发布版一键安装 dry-run smoke 和发布版失败恢复 smoke：桌面 exe 能启动发布版 sidecar，默认第一屏配置为环境检测页，并能从发布目录完成 manifest、环境检测、一键安装 preflight、dry-run job、模拟失败和继续修复调用。
- 真实安装开关已开启到 guarded desktop one-click 路径；当前最后 blocker 是干净 Windows VM 里的一键真实安装烟测，不能在开发主机上直接跑真实安装。

下一步不是继续深挖 API 线路页，而是：

```text
1. 在干净 Windows 10/11 VM 快照里安装/打开发布版桌面程序
2. 确认第一屏就是环境检测页，并从桌面一键按钮触发真实安装
3. 观察国内源优先、国外源 fallback、下载/hash/安装/日志/失败恢复/复检
4. 只有环境最终复检通过后才进入登录
5. 记录 VM 烟测结果，然后继续安装器、代码签名和发布包
```

## 本地开发运行

首选先启动开发版 sidecar。它会读取 `env/manifest.json`，提供环境检测、一键安装 dry-run、日志、诊断和继续修复接口：

```powershell
$env:HOST="127.0.0.1"
$env:PORT="18777"
$env:AI_TOOLBOX_SIDECAR_TOKEN="dev-token"
$env:AI_TOOLBOX_RUNTIME_DIR="C:\tmp\ai-toolbox-runtime"
$env:AI_TOOLBOX_APP_ROOT=(Get-Location).Path
$env:AI_TOOLBOX_MANIFEST_PATH=(Join-Path (Get-Location).Path "env\manifest.json")
node sidecar-src/dev-sidecar.js
```

然后访问前端预览：

```text
http://127.0.0.1:18777/
```

桌面端嵌入资源副本在：

```text
http://127.0.0.1:18777/frontend/dist/index.html
```

注意：这是过渡原型，不代表最终技术路线。最终发布形态必须是桌面端安装包。

`server.js` 只保留为旧兼容包装，后续开发不要再把它当成主 sidecar 或主架构入口。

## 本地原型验证

当前环境检测和一键安装 dry-run API 可以用下面命令验证：

```powershell
node scripts/verify-ui.js
node scripts/verify-environment-gate.js
node scripts/verify-desktop-toolchain.js
node scripts/write-desktop-readiness-report.js
node scripts/write-real-install-gap-report.js
node scripts/verify-desktop-shell.js
node scripts/verify-release-layout.js
node scripts/verify-real-install-readiness.js
node scripts/verify-sidecar.js
```

通过时会输出：

```text
PASS environment-first UI gate verified
INFO desktop toolchain not ready for Wails run/build; keep using static desktop contract checks until Go/Wails are installed
PASS desktop shell contract verified
PASS desktop release layout inputs verified
PASS real install readiness gate verified
PASS sidecar dev API dry-run verified
```

`verify-ui.js` 会确认第一屏是环境检测、会自动触发首次检测、存在一键安装、7 个环境项、安装进度、安装结果列表、诊断和继续修复入口，并确认前端会先调用 `/api/env/install/preflight`，再使用 `/api/env/install` job 流程。

`verify-environment-gate.js` 会确认环境未通过前，登录、保存账号登录、测试账号、API 设置、历史 session 恢复都不能绕过环境检测，并确认桌面壳缺少 sidecar 时不能模拟通过环境。

`verify-desktop-toolchain.js` 只检查当前机器是否具备运行真实 Wails 桌面窗口的工具链：Go、gofmt、Wails CLI、Node.js 和 `sidecars/env-sidecar.exe`。缺 Go/Wails 时输出 INFO，不会下载安装，也不会把桌面运行误判为完成。

`write-desktop-readiness-report.js` 会把同一批桌面运行状态写入 `runtime/desktop-readiness/desktop-readiness.json`，包括 `desktopRunReady`、`devSidecarReady`、`releaseSidecarReady`、`realInstallReady`、阻塞项和下一步动作。`runtime/` 已忽略，不作为发布产物。

`write-real-install-gap-report.js` 会把真实安装资料缺口写入 `runtime/real-install-gap/real-install-gap.json` 和 `.md`，按环境项列出还缺哪些版本、直链、文件名、sha256、静默参数、npm 包版本、npm integrity 或来源证据。报告现在还会生成 `workstreams`、`actionItems` 和 Markdown `Workstreams` / `Action Items` 表；可以按 `version-pinning`、`source-provenance`、`download-installer`、`npm-package` 四条线并行补资料。每个缺口都有明确的 `manifestPath` 和期望值格式；补真实安装资料时必须按这些路径逐项填 `env/manifest.json`，不要凭感觉改 JSON。

`verify-real-install-gap-report.js` 会重新生成 gap report，并验证 `actionItems` 与缺口一一对应、关键路径如 `items[webview2].install.domestic.directUrl`、`items[claude].install.global.integrity` 都存在，防止真实安装任务单退化成只有统计数字。

`/api/env/install/plan` 支持 `authorizationPreview: true` 作为计划预览字段：它只会让返回结果显示 `userAuthorized` / `executorEnabled` 的预览状态，用来审计“即使授权后还会被哪些闸门挡住”。它不是执行授权，不能让真实下载、安装器、npm install 或 PATH 修改发生。`/api/env/install` 收到裸 `realInstall: true`、`authorizationPreview: true`、`userAuthorized: true`、`executorEnabled: true` 等非桌面一键请求时仍必须返回 403 或 blocked；真实执行只能来自桌面环境页的一键授权 payload。

`verify-desktop-shell.js` 会静态验证 Wails / WebView2 桌面壳契约：嵌入 `frontend/dist`、默认进入 `env`、绑定 `GetDesktopBootstrap` / `GetSidecarConfig`、预留 `sidecars/env-sidecar.exe` 生命周期、注入 `baseUrl` / `token` / `runtimeDir`，并确认发布桌面壳默认禁止开发 fallback 放行。它还会确认桌面壳必须等 sidecar `/health` 返回 `ok: true` 和 `manifestReady: true` 后才暴露 `baseUrl`。

`verify-release-layout.js` 会检查桌面发布包前置布局：`frontend/dist`、`env/manifest.json`、`sidecar-src/dev-sidecar.js`、`sidecars/README.md`、Wails 嵌入配置和 sidecar 启动路径都必须存在。当前如果还没有 `sidecars/env-sidecar.exe`，脚本会输出 INFO，而不是把真实发布包误判为完成。

`verify-real-install-readiness.js` 会检查真实安装前置闸门：manifest 和 executor 已进入 enabled-but-gated 状态，但本地验证不执行真实安装；它会确认裸真实安装仍被授权/桌面一键门控挡住，并验证国内源仍排第一、国外源仍作为兜底。

`verify-sidecar.js` 会启动带 token 的 sidecar 原型，确认无 token 的安装请求会被拒绝，带 `X-AI-Toolbox-Token` 后 dry-run 安装队列可以完成。它还会验证安装项记录 `sourceAttempts`：国内源优先，国外源兜底。裸真实安装请求仍会被 403 拦截，桌面一键授权路径另走 gated real-install。
它还会验证 `/api/env/install/plan` 只返回 `willExecute: false` 的执行计划，以及显式 `realInstall: true` 请求会被 403 拒绝。

`verify-desktop-install-recovery.js` 会从发布目录启动桌面 exe，模拟 `codex` dry-run 失败，确认失败任务进入 `retryable`，再调用 `/api/env/jobs/:runId/resume` 修复失败项；它证明发布版失败恢复接口链路可用，但仍不代表真实安装恢复已经完成。

安装队列还会按 `env/manifest.json` 的 `dependsOn` 自动展开依赖。例如只修复 `codex` 时，后台会自动把 `node`、`npm` 按顺序加入队列，用户不需要理解依赖关系。

`/api/env/install/preflight` 会在创建安装任务前返回同样的依赖展开和源计划，例如只预检 `codex` 时会返回 `node → npm → codex`，并标出国内源优先、国外源兜底和 guarded real install 门控状态。

`/api/env/manifest/validate` 还会校验依赖关系：依赖项必须存在、依赖项顺序必须在被依赖项前面，并且不能出现循环依赖。

这条验证只证明开发版 dry-run sidecar 没退化，不证明真实 P0 安装验收已经完成。真实验收必须在 Windows 桌面壳、发布版 `env-sidecar.exe`、真实下载、hash 校验和安装后复检都完成后再算通过。

## 历史参考规则

旧 `ai-workbench` 只能作为历史零件参考，不能作为当前项目入口、工作目录或脚本执行目录。默认不要进入外部旧目录；只有用户明确要求做有边界的参考检查时，才允许只读查看。

可以参考底层能力：

- SQLite 存储。
- 进程检测。
- 下载和安装思路。
- API Key / BaseURL CRUD。

不能搬旧产品结构：

- Workbench 总壳。
- 软件库。
- 工作流画布。
- 软件创建器。
- 无关页面。

## 当前主模块

- `desktop-shell`：Wails / WebView2 桌面端壳，P0。
- `env-checker`：环境检测和一键安装，P0。
- `auth-account`：环境通过后的登录和账户状态，P1。
- `api-channel`：环境通过后的 API 线路配置，P1。
- `process-launcher`：环境通过后的 Claude / Codex 启动，P1。
- `config-injector`：带备份、校验、恢复的配置写入，P2。

## 最重要的一句话

这个软件第一价值是：**用户打开后看到缺什么环境，点一次“一键安装”，软件自动装好并校验。**

