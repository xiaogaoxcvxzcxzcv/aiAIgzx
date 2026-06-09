const { createDevSidecar } = require("./sidecar-src/dev-sidecar");

const sidecar = createDevSidecar({
  root: __dirname,
  host: process.env.HOST || "127.0.0.1",
  port: Number(process.env.PORT || 18777),
  serveStatic: true,
});

sidecar.listen(() => {
  console.log(`AI工具箱 dev sidecar running at http://${sidecar.ctx.host}:${sidecar.ctx.port}/`);
});
