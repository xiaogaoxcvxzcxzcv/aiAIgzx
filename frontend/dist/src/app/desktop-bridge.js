(function () {
  const fallbackBootstrap = {
    appName: "AI工具箱",
    shell: "web-prototype",
    defaultView: "env",
    stage: "stage-1-desktop-shell",
    environmentFirst: true,
    realInstallEnabled: false,
    devFallbackAllowed: true,
    sidecar: {
      reserved: true,
      enabled: false,
      devFallbackAllowed: true,
      host: "127.0.0.1",
      port: 0,
      baseUrl: "",
      token: "",
      healthPath: "/health",
    },
  };

  async function invokeWails(method) {
    const fn = window.go?.main?.App?.[method];
    if (typeof fn !== "function") return null;
    return fn();
  }

  async function waitForWailsMethod(method, timeoutMs = 5000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      const fn = window.go?.main?.App?.[method];
      if (typeof fn === "function") return fn;
      await new Promise((resolve) => window.setTimeout(resolve, 80));
    }
    return null;
  }

  async function invokeWailsWhenReady(method) {
    const fn = await waitForWailsMethod(method);
    if (typeof fn !== "function") return null;
    return fn();
  }

  window.desktopBridge = {
    async getBootstrap() {
      return (await invokeWailsWhenReady("GetDesktopBootstrap")) || fallbackBootstrap;
    },
    async getDefaultView() {
      return (await invokeWails("GetDefaultView")) || fallbackBootstrap.defaultView;
    },
    async getSidecarConfig() {
      return (await invokeWails("GetSidecarConfig")) || fallbackBootstrap.sidecar;
    },
  };
})();
