# AI 工具箱桌面端开发计划与技术路线

**最后更新：2026-06-07**  
**当前结论：优先走 Wails / WebView2 + sidecar + 本地数据库 + 安装器路线。**

## 1. 产品定位

AI 工具箱的核心价值不是 API 线路管理，而是让小白用户在 Windows 电脑上快速拥有 Claude / Codex 可运行环境。

用户不需要懂 Node、npm、Git、Python、环境变量、镜像源、命令行，也不需要选择国内源或国外源。用户只需要下载软件、双击打开、点击一次“一键安装”，剩下由软件自动完成。

后续的登录账号、API 线路、启动 Claude / Codex、查看余额用量，都是环境准备完成之后的配套能力。

## 2. 第一主线流程

```text
用户下载软件到桌面
→ 双击安装包或桌面快捷方式
→ 软件启动后第一屏进入环境检测窗口
→ 前端自动开始第一次环境检测
→ 软件读取自身内置环境目录和环境清单
→ 扫描电脑里哪些环境已经有、哪些没有
→ 已安装的显示“已安装”
→ 未安装的显示“未安装”
→ 用户点击“一键安装”
→ 软件后台优先使用国内安装源
→ 国内源失败或超时时自动切换国外源
→ 按顺序自动安装缺失项
→ 用户能看到当前正在安装哪一项
→ 每装完一项立即校验是否安装成功
→ 全部完成后自动重新检测
→ 环境通过后自动跳到登录界面
→ 登录后进入工具启动、API 线路、余额用量等后续页面
→ 后续配置出问题时，可从设置页恢复或重新检测
```

第一屏必须是环境检测，不是登录页，不是 API 线路页，也不是营销介绍页。

## 3. 技术选型结论

### 推荐路线：Wails / WebView2

推荐使用 Wails 作为桌面端外壳，底层使用 Windows 自带 WebView2 渲染前端页面。

选择原因：

- 安装包比 Electron 更轻，用户下载速度更快。
- Windows 上 WebView2 普及度高，桌面体验接近原生软件。
- 可以继续使用前端技术写 UI，不需要全部改成原生桌面控件。
- 可以由桌面主程序管理 sidecar、窗口、日志、安装目录、系统托盘、单实例启动。
- 对手软件也高度符合“Wails / WebView2 主程序 + sidecar”的结构。

### Electron 作为备选

Electron 开发最快，和当前 Node 后端衔接最简单，但缺点是安装包大、运行体积大、用户第一感受不够轻。

如果 Wails 工具链短期卡住，可以先用 Electron 做过渡版本，但最终商业发布建议回到 Wails / WebView2。

### Tauri 作为备选

Tauri 也很轻，但需要 Rust 工具链，Windows 下打包、sidecar、权限和命令执行的工程成本更高。当前项目更适合 Wails。

## 4. 总体架构

```text
AI工具箱.exe
  桌面主程序
  负责窗口、启动顺序、单实例、菜单、托盘、WebView2、sidecar 生命周期

frontend/
  桌面 UI
  第一屏环境检测
  后续登录、API 线路、启动工具、余额用量、设置恢复

sidecars/env-sidecar.exe
  本地能力服务
  负责环境检测、一键安装、国内源优先、国外源兜底、校验、日志、诊断报告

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

核心原则：前端只负责展示和交互，真正涉及系统环境、下载、安装、校验、日志的动作都交给 sidecar。

## 5. Sidecar 技术路线

sidecar 是软件的精髓。它不应该只是简单执行几条命令，而应该是一个完整的“环境管家”。

建议路线：

```text
开发期：
  先使用 `sidecar-src/dev-sidecar.js` 验证检测、安装、日志流程
  `server.js` 只保留为旧兼容预览包装，不再作为 canonical sidecar

打包期：
  将 sidecar 编译成独立 exe
  可选方案 A：Bun compile，把 JS/TS sidecar 打成 exe
  可选方案 B：Go sidecar，直接和 Wails 技术栈统一

发布期：
  sidecars/env-sidecar.exe 随桌面主程序一起安装
  用户电脑不需要提前安装 Node 或 Bun 才能运行 sidecar
```

sidecar 启动后只监听本机地址：

```text
http://127.0.0.1:随机端口
```

桌面主程序启动 sidecar 后，必须先访问 `/health` 等待服务真正就绪。只有 `/health` 返回 `ok: true` 且 `manifestReady: true`，才把端口和本次 token 交给前端。端口能访问但 manifest 不可读时，不能暴露 `sidecar.baseUrl`，不能触发真实环境检测，也不能放行登录、API 或启动器。前端请求 sidecar 时必须带 token，避免其他程序误调用。

发布版桌面壳不能用前端 fallback 模拟环境通过。只有浏览器预览原型可以用 `devFallbackAllowed` 模拟流程；Wails / WebView2 桌面壳如果没有拿到 `sidecar.baseUrl`，必须提示环境服务未启动，并停留在环境检测页。

## 6. 环境清单 manifest

所有检测、安装、校验必须来自同一份环境清单，避免出现“检测一套、安装一套、校验又一套”的问题。

建议结构：

```json
{
  "version": "1.0.0",
  "items": [
    {
      "id": "node",
      "name": "Node.js",
      "description": "JavaScript runtime",
      "required": true,
      "order": 10,
      "detect": {
        "command": "node --version",
        "versionPattern": "v(\\d+\\.\\d+\\.\\d+)"
      },
      "install": {
        "domestic": {
          "type": "download",
          "source": "npmmirror",
          "url": "https://npmmirror.com/mirrors/node/"
        },
        "global": {
          "type": "download",
          "source": "official",
          "url": "https://nodejs.org/dist/"
        }
      },
      "verify": {
        "commands": ["node --version", "npm --version"]
      }
    }
  ]
}
```

第一批环境项：

- Node.js
- npm
- Git
- Python
- Claude Code
- Codex
- WebView2 Runtime

建议安装顺序：

```text
WebView2 Runtime
→ Git
→ Python
→ Node.js
→ npm
→ Claude Code
→ Codex
```

实际顺序可以按依赖调整。比如 Claude Code 和 Codex 依赖 npm，所以必须在 Node.js / npm 之后安装。

## 7. 国内源和国外源

用户界面不展示源选择。

后台默认规则：

```text
优先国内源
→ 国内源失败或超时
→ 自动切换国外源
→ 国外源仍失败
→ 记录失败原因
→ 前端显示小白能理解的错误提示
→ 允许下次继续修复
```

建议源配置：

```text
Node.js
  国内：npmmirror.com/mirrors/node
  国外：nodejs.org/dist

npm 包
  国内：registry.npmmirror.com
  国外：registry.npmjs.org

Git for Windows
  国内：npmmirror.com/mirrors/git-for-windows
  国外：git-scm.com/downloads/win

Python
  国内：npmmirror.com/mirrors/python
  国外：python.org

Claude Code
  npm install -g @anthropic-ai/claude-code

Codex
  npm install -g @openai/codex
```

安装版本建议写死在 manifest 里，避免用户今天安装和明天安装得到不同结果。后续需要升级时，通过 manifest 版本升级。

## 8. 安装任务队列

一键安装不是同时乱装，而是按顺序执行任务队列。

```text
读取 manifest
→ 重新检测当前环境
→ 找出 missing 项
→ 按 order 排序
→ 跳过已安装且校验通过的项
→ 下载当前项安装包或执行安装命令
→ 安装
→ 校验
→ 写入日志
→ 更新 UI 状态
→ 继续下一项
→ 全部完成后重新检测
```

每一项状态：

```text
checking          检测中
installed         已安装
missing           未安装
queued            等待安装
downloading       下载中
installing        安装中
verifying         校验中
installed_verified 安装完成
failed            安装失败
skipped           已跳过
```

用户可见文案要简单：

```text
正在安装 Git，请不要关闭窗口
Git 安装完成，正在校验
正在安装 Claude Code
国内源连接失败，已自动切换备用源
全部环境已准备好，即将进入登录
```

不要把复杂命令、英文错误、路径细节直接丢给小白用户。详细内容放在“查看详情”里。

## 9. 本地数据和日志

建议使用 SQLite 保存本地状态。

目录：

```text
%APPDATA%/AI工具箱/
  data.db
  app.log
  install-logs/
  cache/
  diagnostics/
```

建议表：

```text
app_settings
  软件设置、当前版本、是否首次启动

env_items
  每个环境项最近一次检测结果

env_install_runs
  每次一键安装任务

env_install_logs
  每项安装日志

accounts
  登录账号信息

api_lines
  API 线路配置

usage_cache
  余额和用量缓存

recovery_points
  配置恢复点
```

日志要支持客服排障：

```text
检测了什么
缺什么
用了哪个源
下载地址是什么
安装命令是什么
安装结果是什么
校验命令是什么
失败原因是什么
```

前端默认不展示完整日志，只提供“查看详情”和“导出诊断报告”。

## 10. 前端 UI 规划

### 第一屏：环境检测窗口

页面内容：

- 顶部显示软件名和当前状态
- 中间显示环境列表
- 每一项显示名称、用途、状态、版本
- 底部显示当前任务进度
- 主按钮只有“一键安装”
- 次按钮是“重新检测”
- 详情折叠区显示安装日志

环境列表：

```text
Node.js       JavaScript runtime
npm           Node.js package manager
Git           Version control tool
Python        Python runtime
Claude Code   @anthropic-ai/claude-code
Codex         @openai/codex
WebView2      Windows WebView runtime
```

状态要让用户一眼看懂：

```text
已安装
未安装
检测中
安装中
安装完成
安装失败
```

### 第二屏：登录

环境全部通过后自动进入登录。

登录页不承担环境安装职责，只处理账号身份。

### 第三屏：工具启动

显示 Claude、Codex 等工具启动入口。

如果环境突然失效，启动前提示用户回到环境检测修复。

### 第四屏：API 线路

API 线路是后续配置能力，不抢第一屏。

### 第五屏：余额用量和恢复

余额用量、配置备份、恢复默认配置、导出诊断报告都放到后续页面。

## 11. 本地 API 设计

桌面主程序和前端通过 sidecar API 通信。

当前开发版 canonical API 使用 `/api/...` 前缀；`/env/...`、`/logs/latest`、`/diagnostics/export` 可作为兼容别名保留，但前端和验证脚本优先调用 `/api/...`。

建议接口：

```text
GET /health
  sidecar 健康检查；必须返回 ok: true 和 manifestReady: true，桌面壳才允许暴露 baseUrl

GET /api/env/manifest
  返回当前环境清单

GET /api/env/check
  触发环境检测

GET|POST /api/env/install/preflight
  一键安装前预检；返回将处理哪些环境项、依赖展开、国内/国外源尝试、跳过项和 guarded real install 门控状态，不创建安装任务

GET|POST /api/env/install/plan
  真实安装执行计划；返回下载、hash 校验、静默安装、安装后验证等结构化步骤。普通 API/本地验证必须返回 willExecute: false；只有桌面环境页一键授权、run lock、fresh check、checksum/integrity、日志准备和命令 allowlist 全部满足时，才允许进入真实执行路径
  可接收 authorizationPreview: true 做“授权后仍会被哪些闸门挡住”的计划预览；这不是执行授权，不能触发真实下载、安装器、npm install 或 PATH 修改

POST /api/env/install
  开始一键安装任务；浏览器/开发默认仍是 dry-run
  裸 realInstall: true / mode: real-install / 伪造 authorizationPreview / 伪造 userAuthorized / 伪造 executorEnabled 必须返回 403 或 blocked
  真实安装只能来自桌面环境页的一键授权 payload，并且首次端到端 smoke 必须在干净 Windows VM 或一次性机器里完成

GET /api/env/jobs/:jobId
  查看安装任务状态

GET /api/env/jobs/:jobId/events
  SSE 推送安装进度

POST /api/env/recheck
  重新检测

GET /api/logs/latest
  查看最近日志

POST /api/diagnostics/export
  导出诊断报告
```

安全要求：

- 只监听 `127.0.0.1`
- 每次启动生成临时 token
- 所有写入和安装接口必须校验 token
- 不接受外部网络直接调用
- 不在日志里明文保存 API Key

## 12. 安装器路线

最终用户下载的是一个 Windows 安装包：

```text
AI-Toolbox-Setup-x64.exe
```

安装器负责：

- 安装主程序
- 安装 sidecar
- 写入卸载信息
- 创建桌面快捷方式
- 创建开始菜单入口
- 首次安装后自动启动软件

推荐使用：

```text
Wails 打包
→ NSIS 安装器
→ 后续补代码签名
```

是否需要管理员权限：

- 软件自身安装可以走用户目录，减少权限弹窗。
- 安装 Git / Python / Node 时，如果系统级安装需要管理员权限，应由软件统一弹一次清晰提示。
- 能做用户级安装的环境优先用户级安装，减少小白用户被权限吓到。

## 13. 开发阶段计划

### 阶段 0：路线确认和文档落地

目标：

- 明确第一主线是环境检测和一键安装。
- 明确桌面端路线是 Wails / WebView2 + sidecar。
- 明确 API 线路、余额、启动器是后续能力。

交付：

- 本开发计划文档。
- 环境检测模块文档。
- 待开发任务清单。

### 阶段 1：桌面端壳和第一屏（骨架已创建，待真实运行）

目标：

- 维护已创建的 Wails 桌面端工程。
- 保持既有前端 UI / 桌面前端资源通过 `frontend/dist` 进入桌面窗口。
- 启动后默认进入环境检测页面。
- 后续在真实 Wails 窗口里验证窗口大小、居中、单实例、防重复启动。

交付：

- 已有桌面壳代码骨架和第一屏环境检测 UI。
- 待 Go / Wails CLI 可用后，交付可双击启动的桌面开发版。
- 当前不做真实安装，只做 dry-run 检测、任务队列、进度和校验结果展示。

### 阶段 2：manifest 驱动的环境检测（开发版已跑通）

目标：

- 维护现有 `env/manifest.json`。
- 维护 sidecar 按 manifest 检测 Node、npm、Git、Python、Claude Code、Codex、WebView2。
- 继续完善前端真实检测结果展示。
- 桌面壳必须等 `/health` 返回 `ok: true` 与 `manifestReady: true` 后才暴露 `sidecar.baseUrl`。

交付：

- 开发版检测结果来自 manifest 驱动命令。
- 已安装 / 未安装 / 需修复状态继续保持准确。
- 检测失败有可读提示。

### 阶段 3：一键安装任务队列（dry-run 已有，真实安装待授权）

目标：

- 维护现有按顺序处理缺失项的 dry-run job 队列。
- 维护国内源优先，失败后自动切国外源。
- 维护每项安装后校验结果展示。
- 用户明确授权后，升级为真实下载、hash 校验、静默安装和安装后复检。
- 前端实时显示当前安装项。

交付：

- dry-run 一键安装能跑通 WebView2 / Git / Python / Node / npm / Claude Code / Codex 队列。
- 真实安装阶段需要补齐固定版本、直链、sha256、静默安装参数和 npm 包完整性。
- 安装失败继续修复当前为 dry-run，后续升级为真实失败恢复。

### 阶段 4：日志、缓存和诊断报告

目标：

- 安装日志写入本地。
- 下载文件进入 cache。
- 支持断点续装。
- 支持导出诊断报告。

交付：

- `AppData/AI工具箱/app.log`
- `AppData/AI工具箱/data.db`
- `install-logs/`
- 一键导出诊断报告。

### 阶段 5：登录和后续页面接入

目标：

- 环境通过后进入登录。
- 登录后进入启动工具页。
- API 线路页、余额用量页、恢复配置页接入桌面端。

交付：

- 环境未通过不能直接启动 Claude / Codex。
- 环境通过后流程自然进入登录和工具启动。

### 阶段 6：打包、安装器和发布

目标：

- Wails 打包主程序。
- sidecar 编译成 exe。
- NSIS 生成安装包。
- 支持卸载。
- 后续加入代码签名和自动更新。

交付：

- `AI-Toolbox-Setup-x64.exe`
- 安装后桌面快捷方式。
- 卸载入口。
- 发布版日志和版本号。

### 阶段 7：测试和验收

目标：

- 在干净 Windows 机器上测试。
- 在已有部分环境的电脑上测试。
- 在国内网络、国外网络、断网、弱网下测试。
- 测试失败后继续修复。

交付：

- 验收报告。
- 问题清单。
- 修复记录。

## 14. 最终真实安装验收标准

当前尚未通过该验收；真实下载、hash 校验、安装执行、发布版 `env-sidecar.exe` 和真实 Wails 窗口验证仍是缺口。

必须通过以下场景：

```text
干净电脑，无 Node / npm / Git / Python / Claude / Codex
→ 打开软件显示这些项目未安装
→ 点击一键安装
→ 软件按顺序安装
→ 每项安装后校验
→ 全部通过后自动进入登录
```

```text
电脑已有 Node / Git，但没有 Claude / Codex
→ 已有环境显示已安装
→ 缺失项显示未安装
→ 一键安装只安装缺失项
```

```text
国内源失败
→ 后台自动切换国外源
→ 用户只看到“备用源安装中”
→ 不要求用户选择
```

```text
安装中断
→ 下次打开软件能继续检测
→ 已成功项目不重复安装
→ 失败项目允许继续修复
```

```text
安装失败
→ 用户看到能理解的失败提示
→ 详情里能看到日志
→ 可导出诊断报告
```

## 15. 风险和处理方式

### WebView2 缺失

处理：

- 检测 WebView2 Runtime。
- 缺失时由安装器或首次启动流程自动安装。

### 安装权限不足

处理：

- 优先用户级安装。
- 必须管理员权限时，只弹一次清晰提示。

### 国内源不可用

处理：

- 每个源设置超时。
- 自动切换备用源。
- 记录源切换日志。

### npm 全局安装路径异常

处理：

- 检测 npm prefix。
- 校验 PATH。
- 必要时修复用户级 PATH。

### 用户已有旧版本环境

处理：

- manifest 定义最低版本。
- 满足最低版本则通过。
- 不强制覆盖用户已有环境。

### 安装包安全

处理：

- 下载文件做 hash 校验。
- 后续版本加入代码签名。
- 日志记录来源和版本。

## 16. 当前项目下一步

当前项目已经创建 Stage 1 桌面壳基础：
- `go.mod`
- `main.go`
- `app.go`
- `wails.json`
- `frontend/dist/`
- `env/manifest.json`
- `sidecar-src/dev-sidecar.js`
- `scripts/verify-ui.js`
- `scripts/verify-environment-gate.js`
- `scripts/verify-desktop-toolchain.js`
- `scripts/write-desktop-readiness-report.js`
- `scripts/verify-desktop-shell.js`
- `scripts/verify-sidecar.js`

当前桌面 P0 已进入收尾：Go / gofmt / Wails CLI / Node 可用，`build/bin/AI-Toolbox.exe`、`build/bin/env/manifest.json`、`build/bin/sidecars/env-sidecar.exe` 已生成并通过本地非破坏性 smoke。不要再把“安装 Go/Wails、生成 sidecar、编译桌面 exe、新建 env-sidecar 开发版接口”当作未开始任务重复做。

当前已完成：manifest 驱动检测、manifest 依赖完整性校验、sidecar API、token 校验、安装 preflight、安装 job 队列、按 `dependsOn` 自动展开依赖、国内源优先/国外源兜底的结构化 `sourceAttempts`、日志、诊断报告、失败恢复、前端安装进度展示、环境前置门禁、发布版 sidecar、发布版桌面 bootstrap/env-check/dry-run/recovery smoke。真实安装执行器和 manifest 开关已经进入 enabled-but-gated 状态；普通 API 或缺少桌面一键来源的请求仍会 403/blocked，开发主机验证不跑真实安装。

真实安装资料必须持续保持完整：`/api/env/manifest/validate` 的 `readinessMatrix` 和 `scripts/write-real-install-gap-report.js` 必须继续覆盖版本、直链、checksum/integrity、静默参数、安装后校验和来源证据。每个国内源/国外源都必须保留 `provenance.referenceUrl`、`provenance.verifiedAt`、`provenance.verificationMethod`，证明下载地址、版本、hash 和安装参数来自可信来源。

当前唯一 P0 blocker 是干净 Windows VM 里的一键真实安装 smoke。`runtime/vm-real-install-smoke-transfer` 是当前 VM 交付文件夹，VM 返回 evidence 后用 `node scripts\collect-vm-real-install-smoke-evidence.js` 导入，P0 才能从 9/10 变成 10/10。

当前 canonical 开发 sidecar 是 `sidecar-src/dev-sidecar.js`，可以独立运行；`server.js` 只作为旧兼容预览包装，不要再围绕它扩展环境能力。

继续开发前至少跑：

```powershell
node scripts/verify-ui.js
node scripts/verify-environment-gate.js
node scripts/verify-desktop-toolchain.js
node scripts/write-desktop-readiness-report.js
node scripts/write-real-install-gap-report.js
node scripts/verify-real-install-gap-report.js
node scripts/verify-desktop-shell.js
node scripts/verify-release-layout.js
node scripts/verify-real-install-readiness.js
node scripts/verify-sidecar.js
node scripts/verify-desktop-install-dry-run.js
node scripts/verify-desktop-install-recovery.js
```

下一步应该按这个顺序做：

```text
1. 运行 `node scripts\verify-vm-real-install-smoke-ready.js`，重新生成并验证 VM 交付文件夹。
2. 把 `runtime\vm-real-install-smoke-transfer` 整个复制到干净 Windows 10/11 VM 或一次性机器。
3. 在 VM 里运行 `.\VERIFY-AND-EXTRACT-VM-SMOKE.ps1`，确认 zip 和包内文件 hash 通过。
4. 在 VM 里手动启动 `vm-real-install-smoke-package\release\AI-Toolbox.exe`。
5. 从桌面环境页点击一键安装/修复，观察真实下载、checksum/integrity、国内源优先、国外源兜底、安装日志、失败恢复、逐项复检和登录解锁。
6. 在 VM 里运行 evidence 写入和自检脚本。
7. 把 `vm-real-install-smoke.json` 或整个 transfer 文件夹带回项目。
8. 在项目里运行 `node scripts\collect-vm-real-install-smoke-evidence.js`。
9. 如果 evidence 通过，再运行 `node scripts\verify-vm-real-install-smoke-evidence.js`，确认 P0 10/10。
10. 然后继续安装器、代码签名、发布包和 P1/P2。
```

不要先继续深挖 API 线路，也不要先做余额页。第一阶段必须把环境检测和一键安装做成软件的门面和主价值。
