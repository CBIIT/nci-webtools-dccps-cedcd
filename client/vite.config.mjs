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
        // Bootstrap 5.3's own SCSS still uses deprecated Sass features (@import, global color functions);
        // quietDeps hides those. Our src/styles partials (BS4 ports) and index.scss still use @import, global
        // built-ins and the old if() syntax, so those three are silenced too. Sass 2 removes the global color
        // functions Bootstrap 5.3 calls, so we stay on Sass 1.x (see docs/react-19-upgrade.md).
        quietDeps: true,
        silenceDeprecations: ["import", "global-builtin", "if-function"],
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
