# api-channel - API 线路模块

> 当前优先级：P1。  
> 本模块只能在环境检测和一键安装主流程稳定后开发。  
> 不允许把 API 线路页重新变成第一屏或第一主线。

> 类型：大功能模块  
> 状态：规划中  
> 创建：2026-06-06

## 1. 解决什么问题

让用户为 Claude / Codex 选择可用 API 线路，查看 BaseURL、模型、余额、延迟，并支持自定义线路。

## 2. 用户入口

| 入口 | 说明 |
|---|---|
| API 线路页 | 选择 Claude/Codex 线路 |
| 启动台工具卡 | 展示当前线路状态 |
| 设置页 | 管理自定义 API Key/BaseURL |

## 3. 输入

```text
目标工具：Claude / Codex
线路 ID
API Key
BaseURL
默认模型
是否设为默认线路
```

## 4. 输出

```text
线路列表
当前启用线路
余额/用量/延迟
可用模型
自定义线路保存结果
启用结果
```

## 5. 不能越界

- 不直接写 `~/.claude/settings.json` 或 `~/.codex/config.toml`。
- 不直接启动进程。
- 不做余额扣费逻辑。
- 只把“选择了什么线路”交给 config-injector。

## 6. 后续可搬旧代码

可以迁移旧项目 API Key/BaseURL CRUD 和 SQLite 存储方案。迁移时必须改成 AI Code Hub 的线路模型，不能搬旧 API 配置 UI 样式和 Workbench 结构。
