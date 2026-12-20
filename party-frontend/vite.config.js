import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const { VITE_API_URL } = loadEnv(mode, process.cwd());
  return {
    plugins: [react()],
    optimizeDeps: { include: ["mediabunny"] },
    server: {
      host: true,
      port: 5173,
      // Keep local invite edits working with stacks predating PUT in API CORS.
      proxy: VITE_API_URL
        ? {
            "/api/parties": {
              target: VITE_API_URL,
              changeOrigin: true,
              rewrite: (path) => path.replace(/^\/api/, ""),
            },
          }
        : undefined,
    },
  };
});
