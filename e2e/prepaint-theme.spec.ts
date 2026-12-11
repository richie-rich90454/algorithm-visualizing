import { expect, test, type Page } from "@playwright/test";

async function expectPrepaintTheme(page: Page, theme: string, color: string): Promise<void> {
    let releaseModule!: () => void;
    const blocked = new Promise<void>((resolve) => {
        releaseModule = resolve;
    });
    let moduleRequested = false;
    await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => {
        moduleRequested = true;
        await blocked;
        await route.continue();
    });

    try {
        await page.goto("./", { waitUntil: "commit" });
        await expect.poll(() => moduleRequested).toBe(true);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", color);
        await expect(page.locator(".app-header")).toHaveCount(0);
    } finally {
        releaseModule();
    }

    await expect(page.locator(".app-header")).toBeVisible();
}

test("applies the saved theme before the app module can run", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", contrast: "more" });
    await page.addInitScript(() => localStorage.setItem("algoviz-theme", "dark"));
    await expectPrepaintTheme(page, "dark", "#0f172a");
});

test("applies system contrast before the app module and follows later changes", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", contrast: "more" });
    await expectPrepaintTheme(page, "contrast", "#000000");

    const html = page.locator("html");
    await page.emulateMedia({ contrast: "no-preference" });
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({ contrast: "more" });
    await expect(html).toHaveAttribute("data-theme", "contrast");

    await page.getByRole("button", { name: "Switch to system theme" }).click();
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({ colorScheme: "dark", contrast: "no-preference" });
    await expect(html).toHaveAttribute("data-theme", "light");
});

test.describe("system contrast without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("applies the shared high-contrast palette in CSS", async ({ page }) => {
        await page.emulateMedia({ contrast: "more" });
        await page.goto("./");
        const root = page.locator("html");
        await expect(root).not.toHaveAttribute("data-theme");
        await expect(root).toHaveCSS("--color-bg-canvas", /^#(?:000|000000)$/i);
        await expect(root).toHaveCSS("--color-text-primary", /^#(?:fff|ffffff)$/i);
        await expect(root).toHaveCSS("--state-active-bg", /^#(?:ff0|ffff00)$/i);
        await expect(root).toHaveCSS("color-scheme", "dark");
    });
});
