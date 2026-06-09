# sidecars

发布版 sidecar 放在这个目录。

目标文件：

```text
sidecars/env-sidecar.exe
```

Wails 主程序启动时会尝试查找并启动它。启动参数通过环境变量传入：

```text
HOST=127.0.0.1
PORT=<随机本地端口>
AI_TOOLBOX_SIDECAR_TOKEN=<每次启动生成的临时 token>
AI_TOOLBOX_RUNTIME_DIR=<用户配置目录下的 AI 工具箱 runtime>
AI_TOOLBOX_APP_ROOT=<桌面程序所在目录或开发项目根目录；sidecars/env-sidecar.exe 发布布局下仍指向上一级应用根目录>
AI_TOOLBOX_MANIFEST_PATH=<同源环境清单 env/manifest.json 的绝对路径>
```

当前仓库里的 `sidecar-src/dev-sidecar.js` 仍是 Node 开发原型，不是最终发布 exe；但它已经可以作为独立本地服务进程启动，方便后续打包成 `env-sidecar.exe`：

```powershell
$env:HOST="127.0.0.1"
$env:PORT="0"
$env:AI_TOOLBOX_SIDECAR_TOKEN="dev-token"
$env:AI_TOOLBOX_RUNTIME_DIR="C:\tmp\ai-toolbox-runtime"
$env:AI_TOOLBOX_APP_ROOT=(Get-Location).Path
$env:AI_TOOLBOX_MANIFEST_PATH=(Join-Path (Get-Location).Path "env\manifest.json")
node sidecar-src/dev-sidecar.js
```

启动后会输出一行 JSON，包含 `baseUrl`、`manifestPath`、`runtimeDir`、`realInstallEnabled` 和 `tokenRequired`。当前仍是 dry-run 阶段，`realInstallEnabled` 必须保持 `false`。

当前发布版 sidecar 通过本机 Node SEA 生成，不需要下载依赖，也不会安装软件或修改系统环境：

```powershell
node scripts\build-sidecar-sea.js
node scripts\verify-release-sidecar.js
```

`verify-release-sidecar.js` 会启动 `sidecars/env-sidecar.exe`，检查 `/health` 返回 `ok: true` 与 `manifestReady: true`，并确认 `realInstallEnabled` 仍为 `false`。

开发期没有 `env-sidecar.exe` 时，Wails / WebView2 桌面壳会尝试查找 `sidecar-src/dev-sidecar.js`，并通过本机 `node` 启动它，模式标记为 `managed-dev-node-sidecar`。这只用于开发联调“桌面壳 → sidecar → 环境页”链路。

如果既没有 `env-sidecar.exe`，也无法启动开发版 Node sidecar，Wails / WebView2 桌面壳会降级为“sidecar 预留模式”，但不能把前端 fallback 模拟结果当作环境通过证据，也不能放行登录、API 或启动器。

浏览器预览原型可以使用 `devFallbackAllowed` 模拟流程；发布桌面壳必须等 `env-sidecar.exe` 启动，并且 `/health` 返回 `ok: true` 与 `manifestReady: true` 后，才向前端暴露 `sidecar.baseUrl`。只有端口活着不算环境服务可用；必须确认同源 `env/manifest.json` 可读，才能触发环境检测和后续放行判断。
