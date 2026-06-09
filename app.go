package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"sync"
	"time"
)

type App struct {
	ctx                 context.Context
	startedAt           time.Time
	token               string
	sidecarProcess      *exec.Cmd
	sidecarConfig       SidecarConfig
	sidecarResolveError string
	sidecarLogFiles     []*os.File
	sidecarMu           sync.Mutex
	sidecarAttempted    bool
}

type DesktopBootstrap struct {
	AppName            string        `json:"appName"`
	Shell              string        `json:"shell"`
	DefaultView        string        `json:"defaultView"`
	Stage              string        `json:"stage"`
	EnvironmentFirst   bool          `json:"environmentFirst"`
	InstallMode        string        `json:"installMode"`
	RealInstallEnabled bool          `json:"realInstallEnabled"`
	DevFallbackAllowed bool          `json:"devFallbackAllowed"`
	Sidecar            SidecarConfig `json:"sidecar"`
	StartedAt          string        `json:"startedAt"`
}

type SidecarConfig struct {
	Reserved           bool   `json:"reserved"`
	Enabled            bool   `json:"enabled"`
	ManagedByShell     bool   `json:"managedByShell"`
	Host               string `json:"host"`
	Port               int    `json:"port"`
	BaseURL            string `json:"baseUrl"`
	Token              string `json:"token"`
	TokenRequired      bool   `json:"tokenRequired"`
	HealthPath         string `json:"healthPath"`
	Mode               string `json:"mode"`
	InstallMode        string `json:"installMode"`
	RuntimeDir         string `json:"runtimeDir"`
	AppRoot            string `json:"appRoot"`
	ManifestPath       string `json:"manifestPath"`
	Error              string `json:"error"`
	DiagnosticsPath    string `json:"diagnosticsPath"`
	StdoutLogPath      string `json:"stdoutLogPath"`
	StderrLogPath      string `json:"stderrLogPath"`
	DevFallbackAllowed bool   `json:"devFallbackAllowed"`
}

type SidecarLaunchSpec struct {
	Command string
	Args    []string
	Dir     string
	Mode    string
	AppRoot string
}

type SidecarHealthResponse struct {
	OK            bool `json:"ok"`
	ManifestReady bool `json:"manifestReady"`
}

func NewApp() *App {
	app := &App{
		startedAt: time.Now(),
		token:     newRuntimeToken(),
	}
	app.sidecarConfig = app.buildReservedSidecarConfig()
	return app
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	a.ensureSidecarStarted()
}

func (a *App) shutdown(ctx context.Context) {
	if a.sidecarProcess != nil && a.sidecarProcess.Process != nil {
		_ = a.sidecarProcess.Process.Kill()
		a.sidecarProcess = nil
	}
	a.closeSidecarLogFiles()
}

func (a *App) GetDesktopBootstrap() DesktopBootstrap {
	sidecar := a.GetSidecarConfig()
	return DesktopBootstrap{
		AppName:            "AI工具箱",
		Shell:              "wails-webview2",
		DefaultView:        "env",
		Stage:              "stage-1-desktop-shell",
		EnvironmentFirst:   true,
		InstallMode:        "real-install",
		RealInstallEnabled: true,
		DevFallbackAllowed: false,
		Sidecar:            sidecar,
		StartedAt:          a.startedAt.Format(time.RFC3339),
	}
}

func (a *App) GetSidecarConfig() SidecarConfig {
	a.ensureSidecarStarted()
	return a.sidecarConfig
}

func (a *App) ensureSidecarStarted() {
	a.sidecarMu.Lock()
	defer a.sidecarMu.Unlock()
	if a.sidecarAttempted {
		return
	}
	a.sidecarAttempted = true
	a.sidecarConfig = a.startSidecarIfAvailable()
}

func (a *App) buildReservedSidecarConfig() SidecarConfig {
	return SidecarConfig{
		Reserved:           true,
		Enabled:            false,
		ManagedByShell:     false,
		Host:               "127.0.0.1",
		Port:               0,
		BaseURL:            "",
		Token:              a.token,
		TokenRequired:      true,
		HealthPath:         "/health",
		Mode:               "reserved-dev-sidecar",
		InstallMode:        "real-install",
		RuntimeDir:         appRuntimeDir(),
		AppRoot:            "",
		ManifestPath:       "",
		DiagnosticsPath:    desktopStartupDiagnosticsPath(appRuntimeDir()),
		DevFallbackAllowed: false,
	}
}

func (a *App) startSidecarIfAvailable() SidecarConfig {
	config := a.buildReservedSidecarConfig()
	writeDesktopStartupDiagnostic(config, "resolving-sidecar", map[string]interface{}{
		"candidatePaths": sidecarPathCandidateStatuses(),
	})
	spec, ok := a.resolveSidecarLaunchSpec()
	if !ok {
		config.Error = "sidecar executable not found"
		if a.sidecarResolveError != "" {
			config.Error = a.sidecarResolveError
		}
		writeDesktopStartupDiagnostic(config, "sidecar-not-found", map[string]interface{}{
			"candidatePaths": sidecarPathCandidateStatuses(),
		})
		return config
	}
	config.Mode = spec.Mode
	config.AppRoot = spec.AppRoot
	config.ManifestPath = filepath.Join(spec.AppRoot, "env", "manifest.json")
	writeDesktopStartupDiagnostic(config, "sidecar-resolved", map[string]interface{}{
		"command": spec.Command,
		"args":    spec.Args,
		"dir":     spec.Dir,
	})

	port, err := pickLocalPort()
	if err != nil {
		config.Error = "local port unavailable: " + err.Error()
		writeDesktopStartupDiagnostic(config, "local-port-unavailable", nil)
		return config
	}

	cmd := exec.Command(spec.Command, spec.Args...)
	cmd.Env = append(os.Environ(),
		"HOST=127.0.0.1",
		"PORT="+strconv.Itoa(port),
		"AI_TOOLBOX_SIDECAR_TOKEN="+a.token,
		"AI_TOOLBOX_RUNTIME_DIR="+config.RuntimeDir,
		"AI_TOOLBOX_APP_ROOT="+spec.AppRoot,
		"AI_TOOLBOX_MANIFEST_PATH="+filepath.Join(spec.AppRoot, "env", "manifest.json"),
	)
	cmd.Dir = spec.Dir
	cmd.SysProcAttr = hiddenWindowSysProcAttr()
	stdoutLog, stderrLog := openSidecarLogFiles(config.RuntimeDir)
	if stdoutLog != nil {
		cmd.Stdout = stdoutLog
		config.StdoutLogPath = stdoutLog.Name()
		a.sidecarLogFiles = append(a.sidecarLogFiles, stdoutLog)
	}
	if stderrLog != nil {
		cmd.Stderr = stderrLog
		config.StderrLogPath = stderrLog.Name()
		a.sidecarLogFiles = append(a.sidecarLogFiles, stderrLog)
	}

	if err := cmd.Start(); err != nil {
		a.closeSidecarLogFiles()
		config.Error = "sidecar start failed: " + err.Error()
		writeDesktopStartupDiagnostic(config, "sidecar-start-failed", map[string]interface{}{
			"command": spec.Command,
			"args":    spec.Args,
			"dir":     spec.Dir,
		})
		return config
	}

	a.sidecarProcess = cmd
	baseURL := "http://127.0.0.1:" + strconv.Itoa(port)
	if !waitForSidecarHealth(baseURL, config.HealthPath, a.token) {
		_ = cmd.Process.Kill()
		a.sidecarProcess = nil
		a.closeSidecarLogFiles()
		config.Error = "sidecar health check timed out"
		writeDesktopStartupDiagnostic(config, "sidecar-health-timeout", map[string]interface{}{
			"baseUrl":        baseURL,
			"sidecarPid":     cmd.Process.Pid,
			"stdoutLogPath":  config.StdoutLogPath,
			"stderrLogPath":  config.StderrLogPath,
			"manifestExists": fileExists(config.ManifestPath),
		})
		return config
	}

	config.Enabled = true
	config.ManagedByShell = true
	config.Port = port
	config.BaseURL = baseURL
	config.Mode = spec.Mode
	config.AppRoot = spec.AppRoot
	config.ManifestPath = filepath.Join(spec.AppRoot, "env", "manifest.json")
	writeDesktopStartupDiagnostic(config, "sidecar-ready", map[string]interface{}{
		"baseUrl":        baseURL,
		"sidecarPid":     cmd.Process.Pid,
		"stdoutLogPath":  config.StdoutLogPath,
		"stderrLogPath":  config.StderrLogPath,
		"manifestExists": fileExists(config.ManifestPath),
	})
	return config
}

func (a *App) closeSidecarLogFiles() {
	for _, file := range a.sidecarLogFiles {
		if file != nil {
			_ = file.Close()
		}
	}
	a.sidecarLogFiles = nil
}

func waitForSidecarHealth(baseURL string, healthPath string, token string) bool {
	client := http.Client{Timeout: 800 * time.Millisecond}
	deadline := time.Now().Add(30 * time.Second)
	for time.Now().Before(deadline) {
		request, err := http.NewRequest(http.MethodGet, baseURL+healthPath, nil)
		if err == nil {
			if token != "" {
				request.Header.Set("X-AI-Toolbox-Token", token)
			}
			response, err := client.Do(request)
			if err == nil {
				if response.StatusCode >= 200 && response.StatusCode < 300 {
					var health SidecarHealthResponse
					if err := json.NewDecoder(response.Body).Decode(&health); err == nil && health.OK && health.ManifestReady {
						_ = response.Body.Close()
						return true
					}
				}
				_ = response.Body.Close()
			}
		}
		time.Sleep(120 * time.Millisecond)
	}
	return false
}

func appRuntimeDir() string {
	if runtimeDir := os.Getenv("AI_TOOLBOX_RUNTIME_DIR"); runtimeDir != "" {
		return runtimeDir
	}
	if configDir, err := os.UserConfigDir(); err == nil && configDir != "" {
		return filepath.Join(configDir, "AI工具箱")
	}
	return filepath.Join(os.TempDir(), "AI工具箱")
}

func (a *App) resolveSidecarLaunchSpec() (SidecarLaunchSpec, bool) {
	a.sidecarResolveError = ""
	if exePath := a.resolvePackagedSidecarPath(); exePath != "" {
		return SidecarLaunchSpec{
			Command: exePath,
			Dir:     filepath.Dir(exePath),
			Mode:    "managed-env-sidecar",
			AppRoot: appRootForSidecar(exePath),
		}, true
	}

	if exePath, err := a.materializeEmbeddedReleaseSidecar(); exePath != "" {
		return SidecarLaunchSpec{
			Command: exePath,
			Dir:     filepath.Dir(exePath),
			Mode:    "managed-embedded-env-sidecar",
			AppRoot: appRootForSidecar(exePath),
		}, true
	} else if err != nil {
		a.sidecarResolveError = "embedded sidecar materialization failed: " + err.Error()
	}

	if devPath := a.resolveDevSidecarPath(); devPath != "" {
		if nodePath, err := exec.LookPath("node"); err == nil && nodePath != "" {
			return SidecarLaunchSpec{
				Command: nodePath,
				Args:    []string{devPath},
				Dir:     filepath.Dir(devPath),
				Mode:    "managed-dev-node-sidecar",
				AppRoot: filepath.Dir(filepath.Dir(devPath)),
			}, true
		}
	}

	return SidecarLaunchSpec{}, false
}

func appRootForSidecar(exePath string) string {
	sidecarDir := filepath.Dir(exePath)
	if filepath.Base(sidecarDir) == "sidecars" {
		return filepath.Dir(sidecarDir)
	}
	return sidecarDir
}

func (a *App) resolvePackagedSidecarPath() string {
	candidates := []string{
		filepath.Join(".", "sidecars", "env-sidecar.exe"),
		filepath.Join("sidecars", "env-sidecar.exe"),
	}

	if exe, err := os.Executable(); err == nil {
		base := filepath.Dir(exe)
		candidates = append(candidates,
			filepath.Join(base, "sidecars", "env-sidecar.exe"),
			filepath.Join(base, "env-sidecar.exe"),
		)
	}

	for _, candidate := range candidates {
		if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
			if abs, err := filepath.Abs(candidate); err == nil {
				return abs
			}
			return candidate
		}
	}
	return ""
}

func (a *App) materializeEmbeddedReleaseSidecar() (string, error) {
	releaseHash, err := embeddedReleaseHash()
	if err != nil {
		return "", err
	}
	appRoot := filepath.Join(appRuntimeDir(), "embedded-release", releaseHash[:16])
	manifestPath := filepath.Join(appRoot, "env", "manifest.json")
	sidecarPath := filepath.Join(appRoot, "sidecars", "env-sidecar.exe")

	if err := writeEmbeddedReleaseFile("env/manifest.json", manifestPath, 0o600); err != nil {
		return "", err
	}
	if err := writeEmbeddedReleaseFile("sidecars/env-sidecar.exe", sidecarPath, 0o700); err != nil {
		return "", err
	}
	return sidecarPath, nil
}

func embeddedReleaseHash() (string, error) {
	hash := sha256.New()
	for _, source := range []string{"env/manifest.json", "sidecars/env-sidecar.exe"} {
		data, err := embeddedReleaseFiles.ReadFile(source)
		if err != nil {
			return "", fmt.Errorf("read embedded %s: %w", source, err)
		}
		_, _ = hash.Write([]byte(source))
		_, _ = hash.Write([]byte{0})
		_, _ = hash.Write(data)
		_, _ = hash.Write([]byte{0})
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}

func writeEmbeddedReleaseFile(source string, target string, perm fs.FileMode) error {
	data, err := embeddedReleaseFiles.ReadFile(source)
	if err != nil {
		return fmt.Errorf("read embedded %s: %w", source, err)
	}
	if existing, err := os.ReadFile(target); err == nil && string(existing) == string(data) {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
		return fmt.Errorf("create embedded release dir for %s: %w", source, err)
	}
	if err := os.WriteFile(target, data, perm); err != nil {
		return fmt.Errorf("write embedded %s: %w", source, err)
	}
	return nil
}

func desktopStartupDiagnosticsPath(runtimeDir string) string {
	return filepath.Join(runtimeDir, "desktop-startup-diagnostics.json")
}

func writeDesktopStartupDiagnostic(config SidecarConfig, stage string, extra map[string]interface{}) {
	payload := map[string]interface{}{
		"stage":          stage,
		"writtenAt":      time.Now().Format(time.RFC3339),
		"enabled":        config.Enabled,
		"managedByShell": config.ManagedByShell,
		"mode":           config.Mode,
		"baseUrl":        config.BaseURL,
		"runtimeDir":     config.RuntimeDir,
		"appRoot":        config.AppRoot,
		"manifestPath":   config.ManifestPath,
		"error":          config.Error,
		"stdoutLogPath":  config.StdoutLogPath,
		"stderrLogPath":  config.StderrLogPath,
		"exePath":        currentExecutablePath(),
		"workingDir":     currentWorkingDir(),
	}
	for key, value := range extra {
		payload[key] = value
	}

	data, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		return
	}
	if err := os.MkdirAll(config.RuntimeDir, 0o755); err != nil {
		return
	}
	_ = os.WriteFile(config.DiagnosticsPath, data, 0o600)
}

func sidecarPathCandidateStatuses() []map[string]interface{} {
	candidates := []string{
		filepath.Join(".", "sidecars", "env-sidecar.exe"),
		filepath.Join("sidecars", "env-sidecar.exe"),
	}
	if exe, err := os.Executable(); err == nil {
		base := filepath.Dir(exe)
		candidates = append(candidates,
			filepath.Join(base, "sidecars", "env-sidecar.exe"),
			filepath.Join(base, "env-sidecar.exe"),
		)
	}

	statuses := make([]map[string]interface{}, 0, len(candidates))
	for _, candidate := range candidates {
		abs, err := filepath.Abs(candidate)
		if err != nil {
			abs = candidate
		}
		info, statErr := os.Stat(candidate)
		status := map[string]interface{}{
			"path":   candidate,
			"abs":    abs,
			"exists": statErr == nil && !info.IsDir(),
		}
		if statErr != nil {
			status["error"] = statErr.Error()
		} else {
			status["isDir"] = info.IsDir()
			status["size"] = info.Size()
		}
		statuses = append(statuses, status)
	}
	return statuses
}

func openSidecarLogFiles(runtimeDir string) (*os.File, *os.File) {
	logDir := filepath.Join(runtimeDir, "desktop-sidecar-logs")
	if err := os.MkdirAll(logDir, 0o755); err != nil {
		return nil, nil
	}
	stamp := time.Now().Format("20060102-150405")
	stdoutLog, _ := os.OpenFile(filepath.Join(logDir, "sidecar-"+stamp+".stdout.log"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	stderrLog, _ := os.OpenFile(filepath.Join(logDir, "sidecar-"+stamp+".stderr.log"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	return stdoutLog, stderrLog
}

func fileExists(path string) bool {
	if path == "" {
		return false
	}
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

func currentExecutablePath() string {
	exe, err := os.Executable()
	if err != nil {
		return ""
	}
	return exe
}

func currentWorkingDir() string {
	dir, err := os.Getwd()
	if err != nil {
		return ""
	}
	return dir
}

func (a *App) resolveDevSidecarPath() string {
	candidates := []string{
		filepath.Join(".", "sidecar-src", "dev-sidecar.js"),
		filepath.Join("sidecar-src", "dev-sidecar.js"),
	}

	if exe, err := os.Executable(); err == nil {
		base := filepath.Dir(exe)
		candidates = append(candidates,
			filepath.Join(base, "sidecar-src", "dev-sidecar.js"),
			filepath.Join(base, "..", "sidecar-src", "dev-sidecar.js"),
		)
	}

	for _, candidate := range candidates {
		if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
			if abs, err := filepath.Abs(candidate); err == nil {
				return abs
			}
			return candidate
		}
	}
	return ""
}

func pickLocalPort() (int, error) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer listener.Close()
	return listener.Addr().(*net.TCPAddr).Port, nil
}

func (a *App) GetDefaultView() string {
	return "env"
}

func newRuntimeToken() string {
	var bytes [16]byte
	if _, err := rand.Read(bytes[:]); err != nil {
		return "dev-sidecar-token"
	}
	return hex.EncodeToString(bytes[:])
}
