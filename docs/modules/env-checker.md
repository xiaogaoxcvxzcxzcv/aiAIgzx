# env-checker - 环境检测模块

> 类型：大功能模块  
> 状态：P0 收尾；dry-run / preflight / guarded real install 已有，最后 blocker 是干净 Windows VM 真实一键安装 smoke evidence
> 创建：2026-06-06

## 1. 解决什么问题

帮助用户确认本机是否具备运行 Claude / Codex 的必要环境，并通过“一键安装 / 自动修复”把缺失环境装好。

本模块是当前产品第一主线。用户下载软件到桌面并双击打开后，第一屏应自动弹出环境检测窗口。登录、API 线路、余额和启动台都排在环境通过之后。

## 2. 用户入口

| 入口 | 说明 |
|---|---|
| 环境检测页 | 首次启动的第一屏，也可从设置页手动重新检测 |
| 环境通过后的前置校验 | 登录后启动 Claude/Codex 前可以复检环境，但不能替代首次环境检测主流程 |

## 3. 检测范围

- Node.js
- npm
- Git
- Python
- Claude Code
- Codex
- WebView2
- npm 镜像源

P0 只检测和修复电脑运行环境。网络/API 线路连通性、余额、账号状态和启动器可用性属于环境通过后的 P1 配套检查，不能混回第一主线。

## 4. 同源环境目录

软件内部必须维护一套环境目录/环境清单，作为检测、安装和校验的统一标准。

```text
检测什么
  ↓
安装什么
  ↓
校验什么
```

三者必须同源，不能检测一套、安装另一套、校验再用第三套。

建议后续结构：

```text
env/
  manifest.json              # 环境清单：名称、版本、检测命令、安装源、校验规则
  installers/
    domestic/                # 国内安装源或国内下载配置
    global/                  # 国外安装源或国外下载配置
  cache/                     # 已下载包缓存
  logs/                      # 安装日志
```

## 5. 输出

```text
检测项列表
每项状态：checking / installed / missing / installing / installed_verified / failed
失败原因
建议操作
是否允许继续进入登录
安装日志入口
诊断报告入口
```

## 6. 一键安装规则

以下是最终 P0 规则。当前真实安装执行器和 `realInstallEnabled` 已进入 enabled-but-gated 状态；开发主机仍只能做非破坏性验证，真实执行只能来自桌面环境页的一键授权 payload，并且首次端到端验收必须在干净 Windows VM 或一次性机器完成。

真实安装资料必须持续以 `/api/env/manifest/validate` 的 `readinessMatrix` 和 `scripts/write-real-install-gap-report.js` 输出为准。每个国内源/国外源都必须保留 `provenance.referenceUrl`、`provenance.verifiedAt`、`provenance.verificationMethod`，证明版本、下载地址、hash 和安装参数来自可信来源；补 `env/manifest.json` 时必须按报告里的 `manifestPath` 填，不要凭感觉改 JSON。

`authorizationPreview: true` 只允许用于 `/api/env/install/plan` 的授权预览，帮助开发者看到“假设用户已授权，真实安装仍会被哪些闸门阻止”。它不是执行授权，不能让裸 API 真正下载、运行安装器、执行 npm install 或修改 PATH。真实安装只能来自桌面环境页一键授权、run lock、fresh check、checksum/integrity、日志准备和命令 allowlist 全部满足后的受控路径。

用户只看到一个主按钮：`一键安装`。

用户不能被要求选择：

- 国内源 / 国外源
- npm 镜像
- 安装版本
- 安装命令
- 安装路径

后台自动规则：

```text
读取环境清单
  ↓
跳过已安装且校验通过的项目
  ↓
按顺序安装缺失项
  ↓
默认优先国内安装源
  ↓
国内源失败或超时，自动切换国外源
  ↓
每安装完一项立刻校验
  ↓
失败项记录原因并允许下次断点续装
  ↓
全部完成后自动重新检测
  ↓
检测通过后自动跳到登录界面
```

检测通过必须来自 sidecar 返回的环境检测 summary，并经过桌面壳门禁确认。Wails / WebView2 桌面壳必须拿到 sidecar `baseUrl`，且该 `baseUrl` 只能在 `/health` 返回 `ok: true` 与 `manifestReady: true` 后暴露；不能把前端 fallback 模拟结果当作放行证据。

## 7. 用户可见状态

每一项环境都要让用户看得懂：

```text
Node.js        已安装 / 未安装 / 安装中 / 安装完成 / 安装失败
npm            已安装 / 未安装 / 安装中 / 安装完成 / 安装失败
Git            已安装 / 未安装 / 安装中 / 安装完成 / 安装失败
Python         已安装 / 未安装 / 安装中 / 安装完成 / 安装失败
Claude Code    已安装 / 未安装 / 安装中 / 安装完成 / 安装失败
Codex          已安装 / 未安装 / 安装中 / 安装完成 / 安装失败
```

安装时底部应显示当前任务，例如：

```text
正在安装 Git，请不要关闭窗口
Git 安装完成，正在校验
正在安装 Claude Code
全部环境已就绪，即将进入登录
```

## 8. 待开发任务

1. 维护现有 `env/manifest.json` 清单格式，继续保证名称、版本、检测命令、国内源、国外源、校验命令和依赖顺序同源。
2. 维护现有首次启动环境检测页和环境未通过门禁，防止登录/API/启动器绕过。
3. 继续完善逐项检测：Node.js、npm、Git、Python、Claude Code、Codex、WebView2。
4. 继续完善状态展示：已安装、未安装、需修复、检测中、安装中、安装完成、安装失败。
5. 维护现有 dry-run 一键安装任务队列：已安装跳过，缺失项按顺序安装。
6. 维护国内源优先和国外源自动兜底，用户不需要选择安装源。
7. 将 dry-run 校验结果升级为真实安装后的命令/注册表/文件校验。
8. 将现有 dry-run 继续修复升级为真实失败恢复和断点续装。
9. 继续完善安装日志、“查看详情”和“一键导出诊断报告”。
10. 维护 `/api/env/install/plan` 真实安装执行计划接口：只生成下载、hash、安装、校验步骤，当前不执行。
11. 继续确保显式真实安装请求被安全闸门拒绝，直到用户授权且 manifest 补齐真实安装字段。
12. 在用户明确授权后，补齐真实下载、hash 校验、静默安装参数、来源证据和安装后复检。
13. 生成发布版 `sidecars/env-sidecar.exe`，并在真实 Wails 桌面窗口验证 sidecar 启动、manifest-ready health、baseUrl/token 注入。
14. 安装完成后自动重新检测，全部通过后自动跳转登录界面。

## 9. 不能越界

- 不直接写 Claude/Codex 配置。
- 不直接启动官方软件。
- 不处理账号余额。
- 不保存 API Key。
- 不让小白用户选择安装源、版本、命令或复杂路径。

## 10. 后续可搬旧代码

可参考旧项目中的进程检测、端口检测、桌面软件检测思路，但必须改成 Claude/Codex 目标。
