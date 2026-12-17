import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";

const apiProxy = {
  "/api": { target: "http://localhost:8221" },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: apiProxy,
  },
  preview: {
    port: 3000,
    proxy: apiProxy,
  },
  build: {
    outDir: "build",
  },
  css: {
    preprocessorOptions: {
      scss: {
        // Bootstrap 4 SCSS triggers many Dart Sass deprecation warnings
        quietDeps: true,
        silenceDeprecations: ["import", "global-builtin", "color-functions", "slash-div", "if-function"],
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.js",
    css: false,
    // Playwright specs run with `npm run test:visual`.
    exclude: [...configDefaults.exclude, "tests/visual/**"],
  },
});
