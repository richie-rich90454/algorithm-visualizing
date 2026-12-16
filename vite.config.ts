/**
 * vite.config.ts – Build tool configuration.
 *
 * Registers the Vue plugin and the devtools plugin, maps the `@` import alias
 * to `src/`, and carries the Vitest unit-test configuration. Vitest is
 * executed through `bun test` (see package.json) and shares the same `@`
 * alias so tests can import modules exactly like application code does.
 */

import { fileURLToPath, URL } from "node:url";

import vue from "@vitejs/plugin-vue";
import vueDevTools from "vite-plugin-vue-devtools";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
    base: "/algorithm-visualizing/",
    // Devtools only exist while serving; keeping them out of the production
    // build removes their config hooks and any injected code.
    plugins: [vue(), ...(mode === "production" ? [] : [vueDevTools()])],
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
        },
    },
    define: {
        // No component uses the Options API; dropping it removes that runtime
        // branch from the Vue build (-4.3 KB raw, -1.5 KB gzip in vendor).
        __VUE_OPTIONS_API__: false,
    },
    // Prebundle the two runtime dependencies once so dev starts do not re-scan.
    optimizeDeps: {
        include: ["vue", "pinia"],
    },
    test: {
        // Tests are plain Node unit tests; no DOM is needed.
        environment: "node",
        include: ["src/**/*.test.ts"],
        // Heavy algorithm tests (large streams, long simulations) can exceed
        // the 5s default when thousands of files run in parallel on CI, and
        // coverage instrumentation roughly triples their time.
        testTimeout: 120000,
        coverage: {
            provider: "v8",
            reporter: ["text-summary", "json-summary", "lcov"],
            include: ["src/**/*.ts"],
            exclude: [
                "src/**/*.test.ts",
                "src/core/manifest.ts",
                "src/core/catalog/**",
                "src/core/algo/**",
                "src/types/**",
            ],
            // Floors set just below the current numbers so coverage can rise
            // but never silently regress. UI components are covered by the
            // Playwright suite rather than unit tests.
            thresholds: {
                statements: 50,
                branches: 35,
                functions: 48,
                lines: 50,
            },
        },
    },
    build: {
        // Gzip every emitted chunk just to print a table is wasted work with
        // thousands of lazy chunks; the bundle-budget script measures sizes
        // itself when it needs them.
        reportCompressedSize: false,
        // Lightning CSS is faster than esbuild and emits smaller, spec-correct
        // output for the same declarations.
        cssMinify: "lightningcss",
        rollupOptions: {
            output: {
                // Framework code changes rarely; splitting it off keeps the
                // entry chunk small and lets browsers cache vendor separately.
                manualChunks(id: string): string | undefined {
                    if (id.includes("node_modules")) {
                        return "vendor";
                    }
                    // The generated manifest is large but changes only when the
                    // catalog grows. Splitting it from the app shell lets the
                    // frequently-changing UI code stay small in the browser
                    // cache while the catalog caches independently.
                    if (id.replace(/\\/g, "/").endsWith("/core/manifest.ts")) {
                        return "catalog";
                    }
                    return undefined;
                },
            },
        },
    },
}));
