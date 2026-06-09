package main

import (
	"embed"
	"encoding/json"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed env/manifest.json sidecars/env-sidecar.exe
var embeddedReleaseFiles embed.FS

func main() {
	app := NewApp()
	if isSmokeBootstrapMode(os.Args[1:]) {
		app.runSmokeBootstrap()
		return
	}

	err := wails.Run(&options.App{
		Title:            "AI工具箱",
		Width:            1180,
		Height:           760,
		MinWidth:         1100,
		MinHeight:        700,
		AssetServer:      &assetserver.Options{Assets: assets},
		BackgroundColour: &options.RGBA{R: 251, G: 251, B: 252, A: 1},
		OnStartup:        app.startup,
		OnShutdown:       app.shutdown,
		Bind: []interface{}{
			app,
		},
	})
	if err != nil {
		println("Error:", err.Error())
	}
}

func isSmokeBootstrapMode(args []string) bool {
	for _, arg := range args {
		if arg == "--smoke-bootstrap" {
			return true
		}
	}
	return false
}

func (a *App) runSmokeBootstrap() {
	a.ensureSidecarStarted()
	defer a.shutdown(nil)
	payload, err := json.Marshal(a.GetDesktopBootstrap())
	if err != nil {
		println(`{"ok":false,"error":"desktop bootstrap marshal failed"}`)
		os.Exit(1)
	}
	os.Stdout.Write(append(payload, '\n'))
	if keepAliveMs := smokeKeepAliveMs(os.Args[1:]); keepAliveMs > 0 {
		time.Sleep(time.Duration(keepAliveMs) * time.Millisecond)
	}
}

func smokeKeepAliveMs(args []string) int {
	for _, arg := range args {
		if strings.HasPrefix(arg, "--smoke-keepalive-ms=") {
			value := strings.TrimPrefix(arg, "--smoke-keepalive-ms=")
			ms, err := strconv.Atoi(value)
			if err == nil && ms > 0 && ms <= 30000 {
				return ms
			}
		}
	}
	return 0
}
