import { expect, test } from "@playwright/test";

test("closes the mobile drawer after selection and when tapping outside it", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Open algorithm list" });
    const drawer = page.locator(".sidebar-wrap");
    const backdrop = page.locator(".drawer-backdrop");

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await drawer.getByRole("button", { name: "Bubble Sort", exact: true }).tap();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(backdrop).toBeHidden();
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);

    await toggle.tap();
    await expect(backdrop).toBeVisible();
    await backdrop.tap({ position: { x: 380, y: 40 } });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(backdrop).toBeHidden();
});

test("moves focus into the drawer on open, back to the toggle on close, and skips it while closed", async ({
    page,
}) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Open algorithm list" });
    const drawer = page.locator(".sidebar-wrap");
    const close = drawer.getByRole("button", { name: "Close list" });

    // A closed drawer is hidden from the accessibility tree, so it is not tabbable.
    await expect(drawer).toHaveCSS("visibility", "hidden");
    await expect(close).toHaveCount(0);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(close).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(drawer).toHaveCSS("visibility", "hidden");
    await expect(toggle).toBeFocused();

    await page.keyboard.press("Tab");
    expect(
        await page.evaluate(() => document.activeElement?.closest(".sidebar-wrap") !== null),
    ).toBe(false);
});
