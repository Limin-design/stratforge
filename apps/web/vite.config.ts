import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { cspString } from "./csp";

/** Adds the Content-Security-Policy meta tag to the built index.html only (see csp.ts). */
function cspMeta(): Plugin {
  return {
    name: "stratforge-csp",
    apply: "build",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: cspString() }, injectTo: "head-prepend" },
      { tag: "meta", attrs: { name: "referrer", content: "no-referrer" }, injectTo: "head-prepend" },
    ],
  };
}

export default defineConfig({
  plugins: [react(), cspMeta()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("react")) return "vendor-react";
          if (id.includes("dockview")) return "vendor-dockview";
          if (id.includes("lightweight-charts")) return "vendor-charts";
          return "vendor";
        },
      },
    },
  },
});
