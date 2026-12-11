import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end smoke tests against the real app.
 *
 * The Vite dev server is started on a fixed port with the same base path the
 * production build uses, so relative links and the router behave identically.
 */
export default defineConfig({
    testDir: "./e2e",
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 2 : 0,
    reporter: process.env.CI ? "github" : "list",
    use: {
        baseURL: "http://127.0.0.1:4319/algorithm-visualizing/",
        trace: "on-first-retry",
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
            testIgnore: "**/mobile-sidebar.spec.ts",
        },
        {
            name: "mobile-chromium",
            testMatch: "**/mobile-sidebar.spec.ts",
            use: {
                ...devices["Desktop Chrome"],
                viewport: { width: 390, height: 844 },
                hasTouch: true,
            },
        },
    ],
    webServer: {
        // Test the production build, not the dev server: it is what users get,
        // and it has none of the dev-only overlays that pollute an axe scan.
        command:
            "bun run build-only && bun run preview -- --port 4319 --strictPort --host 127.0.0.1",
        url: "http://127.0.0.1:4319/algorithm-visualizing/",
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
    },
});
