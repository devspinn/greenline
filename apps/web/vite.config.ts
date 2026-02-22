import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import path from "path";

export default defineConfig({
  plugins: [TanStackRouterVite({ quoteStyle: "double" }), react(), tailwindcss()],
  resolve: {
    alias: {
      "~": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    allowedHosts: ["localhost", "d-townsend-4mqf.tailfa0380.ts.net"],
    proxy: {
      "/trpc": {
        target: "http://localhost:3002",
        changeOrigin: true,
      },
    },
  },
});
