// Exercise the same flows in Firefox and WebKit without using Chromium screenshots.
const { defineConfig } = require("@playwright/test");
const visual = require("./playwright.config");

module.exports = defineConfig({
  ...visual,
  ignoreSnapshots: true,
  projects: ["firefox", "webkit"].flatMap((browserName) =>
    visual.projects.map(({ name, use }) => ({
      name: `${browserName}-${name}`,
      use: { browserName, viewport: use.viewport },
    })),
  ),
});
