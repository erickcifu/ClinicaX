import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)), "CLINICAX_");

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      allowedHosts: ["s5chn1xc-5173.use2.devtunnels.ms"],
      proxy: {
        "^/api(?:/|$)": {
          target: env.CLINICAX_API_PROXY_TARGET || "http://127.0.0.1:3000",
          changeOrigin: true,
          configure(proxy) {
            proxy.on("error", (_error, _request, response) => {
              if (!response || typeof response.writeHead !== "function" || response.headersSent || response.writableEnded) return;
              response.writeHead(503, {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
              });
              response.end(JSON.stringify({
                success: false,
                error: {
                  code: "API_UNAVAILABLE",
                  message: "No se pudo conectar con la API de la clínica. Comprueba que esté ejecutándose.",
                },
              }));
            });
          },
        },
      },
    },
  };
});
