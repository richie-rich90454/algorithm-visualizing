import { expect, test } from "@playwright/test";

test("the command palette restores focus to its opener on close", async ({ page }) => {
    await page.goto("/");
    const search = page.locator(".sidebar input.search-input");
    await search.focus();
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "Search algorithms" });
    await expect(palette).toBeVisible();
    await expect(page.locator(".palette-input")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);
    await expect(search).toBeFocused();
});

test("compare mode steps both runs together", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await page.getByLabel("Second algorithm").selectOption({ label: "Insertion Sort" });
    await expect(page.getByRole("heading", { name: "B: Insertion Sort" })).toBeVisible();
    await expect(page.locator(".visual-canvas")).toHaveCount(2);

    const columns = page.locator(".compare-column");
    await expect(columns.nth(0)).toContainText("Step 1 of");
    await expect(columns.nth(1)).toContainText("Step 1 of");

    // Leave the select so the arrow key reaches the global step shortcut.
    await page.locator(".description-bar").click();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".step-counter")).toHaveText(/^2 \//);
    await expect(columns.nth(0)).toContainText("Step 2 of");
    await expect(columns.nth(1)).toContainText("Step 2 of");
});

test("runs an algorithm with edited JSON input", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    await page
        .locator(".header-actions")
        .getByRole("button", { name: "Input", exact: true })
        .click();
    await page.getByRole("button", { name: "Advanced JSON" }).click();
    await page.locator("#input-json").fill("[5, 1, 4, 2]");
    await page.getByRole("button", { name: "Run algorithm" }).click();
    await expect(
        page.getByRole("status").filter({ hasText: "Input applied." }),
    ).toBeVisible();
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
});

test("reports a semantic input error without restarting the run", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    await page
        .locator(".header-actions")
        .getByRole("button", { name: "Input", exact: true })
        .click();
    const values = page.locator("#input-values");
    await expect(values).toBeVisible();
    await values.fill("3, nope, 5");
    await page.getByRole("button", { name: "Run algorithm" }).click();
    await expect(page.getByRole("alert")).toHaveText(
        "Values: Use numbers separated by commas, like 3, 1, 4.",
    );
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
});
