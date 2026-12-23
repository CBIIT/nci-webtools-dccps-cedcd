// Shared Playwright `test`: every spec fails on an uncaught page error or a console error, so modal,
// tooltip, tour, select, datepicker and snackbar interactions are proven not to throw (React 19
// removed findDOMNode, and React reports render errors through the console).
import { test as base, expect } from "@playwright/test";
import { wasBlockedByMock } from "./apiRoutes";

// Errors that are expected in the mocked environment.
const ignoredPageErrors = [
  // index.html calls _satellite.pageBottom(), which throws because Adobe Launch is blocked.
  /_satellite/,
];
const ignoredConsoleErrors = [
  // mockBackend aborts third-party requests (CDN scripts, analytics, web fonts).
  /^Failed to load resource: net::ERR_FAILED$/,
];

// Firefox reports both CORS and integrity errors for the aborted Font Awesome script.
const fontAwesome = "https://use.fontawesome.com/releases/v5.1.0/js/all.js";

export const test = base.extend({
  pageGuard: [
    async ({ page, browserName }, use) => {
      const pageErrors = [];
      const consoleErrors = [];
      page.on("pageerror", (error) => {
        if (!ignoredPageErrors.some((pattern) => pattern.test(error.message))) pageErrors.push(error.message);
      });
      page.on("console", (message) => {
        if (message.type() !== "error") return;
        const text = message.text();
        if (ignoredConsoleErrors.some((pattern) => pattern.test(text))) return;
        if (
          browserName === "firefox" &&
          text.includes(fontAwesome) &&
          wasBlockedByMock(page, fontAwesome) &&
          (text.includes("CORS request did not succeed") || text.includes("hashes in the integrity attribute"))
        ) return;
        consoleErrors.push(text);
      });
      await use({ pageErrors, consoleErrors });
      expect(pageErrors, "uncaught page errors").toEqual([]);
      expect(consoleErrors, "console errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
