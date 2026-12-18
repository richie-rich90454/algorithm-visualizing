import { expect, test } from "@playwright/test";

test("a stale algorithm deep link shows a notice and clears the parameters", async ({ page }) => {
    await page.goto("/?algo=not-a-real-algorithm&step=2");
    await expect(page.locator(".description-bar")).toContainText(
        'Algorithm "not-a-real-algorithm" was not found.',
    );
    await expect(page.locator(".step-counter")).toHaveText("0 / 0");
    await expect.poll(() => new URL(page.url()).searchParams.get("algo")).toBeNull();
    await expect.poll(() => new URL(page.url()).searchParams.get("step")).toBeNull();
});

test("an out-of-range or non-numeric step without an algorithm is ignored", async ({ page }) => {
    for (const step of ["999999", "abc", "-3", "1e3"]) {
        await page.goto(`/?step=${step}`);
        await expect(page.locator(".step-counter")).toHaveText("0 / 0");
        await page
            .locator(".category-list")
            .getByRole("button", { name: "Bubble Sort", exact: true })
            .click();
        await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    }
});
