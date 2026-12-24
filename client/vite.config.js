import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.VITE_DEV_API_TARGET || "http://127.0.0.1:5000";
  const wsPath = env.VITE_WS_PATH || "/ws";

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        "/api": {
          target,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("error", (_err, _req, res) => {
              if (res && typeof res.writeHead === "function" && !res.headersSent) {
                res.writeHead(503, { "Content-Type": "application/json" });
                res.end(
                  JSON.stringify({
                    error: "Backend server is unreachable. Check that server/ is running.",
                  })
                );
              }
            });
          },
        },
        [wsPath]: {
          target: target.replace(/^http/, "ws"),
          ws: true,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("error", () => {
              // Avoid noisy unhandled proxy errors while backend restarts
            });
          },
        },
      },
    },
  };
});
