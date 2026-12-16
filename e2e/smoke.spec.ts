import { expect, test } from "@playwright/test";

test("keeps hovered entity metadata within the canvas at its edges", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("./?algo=bubble-sort");
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    const viewport = page.locator(".visual-container");
    const bounds = (await viewport.boundingBox())!;
    await page.mouse.move(bounds.x + bounds.width * 0.93, bounds.y + bounds.height - 24);
    const tooltip = viewport.locator(".tooltip");
    await expect(tooltip.locator("dt")).toHaveText(["value", "state", "index"]);
    await expect(tooltip.locator("dd").last()).toHaveText("5");

    await expect
        .poll(async () => {
            const card = await tooltip.boundingBox();
            return (
                card !== null &&
                card.x >= bounds.x &&
                card.y >= bounds.y &&
                card.x + card.width <= bounds.x + bounds.width &&
                card.y + card.height <= bounds.y + bounds.height
            );
        })
        .toBe(true);
});

test("shows the keyboard shortcuts and restores focus when dismissed", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    const canvas = page.locator(".visual-canvas");
    const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await canvas.focus();
    await page.keyboard.press("?");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Open the command palette")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(canvas).toBeFocused();

    await page.keyboard.press("?");
    await expect(dialog).toBeVisible();
    await page.mouse.click(2, 2);
    await expect(dialog).toBeHidden();
    await expect(canvas).toBeFocused();

    const search = page.locator(".sidebar input.search-input");
    await search.focus();
    await page.keyboard.press("?");
    await expect(search).toHaveValue("?");
    await expect(dialog).toBeHidden();
});

test("returns to system colors and respects an explicit theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const html = page.locator("html");
    const color = page.locator('meta[name="theme-color"]');
    const choose = (name: string) =>
        page.getByRole("button", { name: `Switch to ${name} theme` }).click();

    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(color).toHaveAttribute("content", "#ffffff");
    await choose("Dark");
    await expect(color).toHaveAttribute("content", "#0f172a");
    await choose("Contrast");
    await expect(color).toHaveAttribute("content", "#000000");
    await choose("System");
    await expect(html).toHaveAttribute("data-theme", "light");

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(color).toHaveAttribute("content", "#0f172a");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await choose("Light");
    await page.emulateMedia({ colorScheme: "light" });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(color).toHaveAttribute("content", "#ffffff");
});

test("copies the active step link and announces the result", async ({ context, page }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    const copyButton = page.getByRole("button", { name: "Copy step link" });
    await expect(copyButton).toBeDisabled();

    await page.getByRole("button", { name: "Bubble Sort", exact: true }).click();
    await expect(copyButton).toBeEnabled();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".step-counter")).toHaveText(/^2 \//);
    await copyButton.click();
    await expect(page.locator(".controls-bar").getByRole("status")).toHaveText("Step link copied.");

    const copied = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    expect(copied.origin).toBe(new URL(page.url()).origin);
    expect(copied.pathname).toBe(new URL(page.url()).pathname);
    expect(copied.searchParams.get("algo")).toBe("bubble-sort");
    expect(copied.searchParams.get("step")).toBe("1");
});

test("shows the five latest algorithms and loads them from the sidebar", async ({ page }) => {
    await page.goto("/");
    const history = page.getByRole("region", { name: "Recently viewed" });
    await expect(history).toBeHidden();

    const names = [
        "Bubble Sort",
        "Insertion Sort",
        "Selection Sort",
        "Merge Sort (Top-Down)",
        "Heap Sort",
        "Quick Sort (Hoare)",
    ];
    const items = history.getByRole("button");
    for (const name of names) {
        await page.locator(".category-list").getByRole("button", { name, exact: true }).click();
        await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
        await expect(items.first()).toHaveText(name);
    }

    await expect(items).toHaveText(names.slice(1).reverse());
    await history.getByRole("button", { name: "Insertion Sort" }).click();
    await expect(page).toHaveURL(/algo=insertion-sort/);
    await expect(items.first()).toHaveText("Insertion Sort");
    await expect(items).toHaveCount(5);

    await page.evaluate(() => localStorage.clear());
    await page.goto("/");
    await expect(history).toBeHidden();
});

test("restores the sidebar search and keeps it while stepping an algorithm", async ({ page }) => {
    await page.goto("./?q=bubble&view=demo#catalog");
    const search = page.getByRole("textbox", { name: "Search algorithms" });
    await expect(search).toHaveValue("bubble");
    await expect(page.getByRole("button", { name: "Insertion Sort", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Bubble Sort", exact: true }).click();
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".step-counter")).toHaveText(/^2 \//);

    const stepped = new URL(page.url());
    expect(stepped.searchParams.get("q")).toBe("bubble");
    expect(stepped.searchParams.get("view")).toBe("demo");
    expect(stepped.hash).toBe("#catalog");

    await search.fill("Insertion");
    await expect(page).toHaveURL(/q=Insertion/);
    await page.reload();
    await expect(search).toHaveValue("Insertion");
    await expect(page.getByRole("button", { name: "Insertion Sort", exact: true })).toBeVisible();
    await search.clear();
    await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBeNull();
});

test("category icons fit in the 280-pixel sidebar and leave category names accessible", async ({
    page,
}) => {
    await page.goto("./");
    const sidebar = page.locator(".sidebar");
    await expect(sidebar.locator(".category-header").first()).toBeVisible();
    const headers = sidebar.locator(".category-header");
    await expect(headers).toHaveCount(30);
    const icons = await headers.evaluateAll((buttons) =>
        buttons.map((button) => {
            const icon = button.querySelector("svg");
            return {
                path: icon?.querySelector("path")?.getAttribute("d"),
                hidden: icon?.getAttribute("aria-hidden"),
                width: icon?.getBoundingClientRect().width,
                height: icon?.getBoundingClientRect().height,
                overflows: button.scrollWidth > button.clientWidth,
            };
        }),
    );
    expect(new Set(icons.map((icon) => icon.path)).size).toBe(icons.length);
    for (const icon of icons) {
        expect(icon).toMatchObject({ hidden: "true", width: 16, height: 16, overflows: false });
    }
});

test("loads the gallery and opens an algorithm", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".app-title")).toContainText("Algorithmic Visualization Engine");
    await page.getByRole("button", { name: "Bubble Sort", exact: true }).click();
    await expect(page.locator(".step-counter")).not.toHaveText("0 / 0");
});

test("marks the canvas busy while loading an algorithm chunk", async ({ page }) => {
    // Delay the category shard a deep link needs. Unlike a specific module
    // chunk, it is guaranteed to be requested on a fresh page, so the busy
    // state is observable regardless of timing.
    let resume = () => {};
    const delayed = new Promise<void>((resolve) => {
        resume = resolve;
    });
    await page.route(/sorting-.*\.js$/, async (route) => {
        await delayed;
        await route.continue();
    });
    await page.goto("/?algo=bubble-sort");

    const canvas = page.locator(".visual-container");
    const status = page.locator(".loading-status");
    try {
        await expect(canvas).toHaveAttribute("aria-busy", "true");
        await expect(status).toHaveText("Loading algorithm…");
    } finally {
        resume();
    }
    await expect(canvas).toHaveAttribute("aria-busy", "false");
    await expect(status).toBeEmpty();
    await page.keyboard.press("ArrowRight");
    await expect(status).toBeEmpty();
});

test("steps forward and backward with the keyboard", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    const counter = page.locator(".step-counter");
    // The catalog is sharded, so wait for the module before stepping.
    await expect(counter).not.toHaveText("0 / 0");
    const first = await counter.textContent();
    await page.keyboard.press("ArrowRight");
    await expect(counter).not.toHaveText(first ?? "");
    await page.keyboard.press("ArrowLeft");
    await expect(counter).toHaveText(first ?? "");
});

test("restores a deep link to a specific step", async ({ page }) => {
    await page.goto("/?algo=bubble-sort&step=3");
    await expect(page.locator(".step-counter")).toHaveText(/^4 \//);
});

test("offers an X share link for the active algorithm step", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.getByRole("link", { name: "Share on X" })).toHaveCount(0);
    await page.getByRole("button", { name: "Bubble Sort", exact: true }).click();
    const link = page.getByRole("link", { name: "Share on X" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    const intent = new URL((await link.getAttribute("href"))!);
    expect(intent.origin + intent.pathname).toBe("https://twitter.com/intent/tweet");
    expect(intent.searchParams.get("text")).toContain("Bubble Sort");
    const deepLink = new URL(intent.searchParams.get("url")!);
    expect(deepLink.searchParams.get("algo")).toBe("bubble-sort");
    expect(deepLink.searchParams.get("step")).toBe("0");
});

test("jumps to an algorithm from the command palette", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Control+k");
    const input = page.locator(".palette-input");
    await expect(input).toBeFocused();
    await input.fill("dijkstra");
    await page.getByRole("option", { name: /Dijkstra \(Heap\)/ }).click();
    await expect(page.locator(".info-table")).toContainText("Dijkstra (Heap)");
});

test("print media hides the app chrome", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    await expect(page.locator(".step-counter")).not.toHaveText("0 / 0");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".app-header")).toBeHidden();
    await expect(page.locator(".sidebar-wrap")).toBeHidden();
    await expect(page.locator(".visual-canvas")).toBeVisible();
});

test("the mobile drawer opens, selects, and closes", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Open algorithm list" }).click();
    await page.getByRole("button", { name: "Bubble Sort", exact: true }).click();
    await expect(page.locator(".step-counter")).not.toHaveText("0 / 0");
    await expect(page.locator(".sidebar-wrap")).not.toHaveClass(/open/);
});

test("moves through the command palette in ten-result jumps and keeps the active row visible", async ({
    page,
}) => {
    await page.goto("/");
    await page.keyboard.press("Control+k");
    const input = page.locator(".palette-input");
    const active = page.locator(".palette-item.active");
    await expect(input).toBeFocused();
    // The catalog streams in; wait for the full result page before jumping.
    await expect(page.locator('[data-index="49"]')).toBeAttached();
    await input.press("PageDown");
    await expect(active).toHaveAttribute("data-index", "10");
    await input.press("End");
    await expect(active).toHaveAttribute("data-index", "49");
    await expect(active).toBeInViewport();
    await input.press("PageUp");
    await expect(active).toHaveAttribute("data-index", "39");
    await input.press("Home");
    await expect(active).toHaveAttribute("data-index", "0");
    await expect(active).toBeInViewport();
});

test("cycles through the available themes", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const before = await html.getAttribute("data-theme");
    await page.getByRole("button", { name: /Switch to .* theme/ }).click();
    await expect(html).not.toHaveAttribute("data-theme", before ?? "");
});

test("embed mode drops the app chrome", async ({ page }) => {
    await page.goto("/?algo=bubble-sort&embed=1");
    await expect(page.locator(".embed-header")).toBeVisible();
    await expect(page.locator(".app-header")).toHaveCount(0);
    await expect(page.locator(".info-area")).toHaveCount(0);
    await expect(page.locator(".visual-canvas")).toBeVisible();
});

test("opens the palette in an input without triggering playback", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    await page
        .locator(".header-actions")
        .getByRole("button", { name: "Input", exact: true })
        .click();
    const textarea = page.locator(".input-form textarea").first();
    if (await textarea.count()) {
        await textarea.focus();
    }
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Search algorithms" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Search algorithms" })).toHaveCount(0);
});

// Each layout engine should actually paint something: more than one distinct
// sampled color means the canvas is not just the background.
for (const id of ["bubble-sort", "bfs", "dsu", "knapsack-01"]) {
    test(`paints the canvas for ${id}`, async ({ page }) => {
        await page.goto(`/?algo=${id}`);
        await expect(page.locator(".visual-canvas")).toBeVisible();
        // Wait for the sharded catalog and module to load before sampling.
        await expect(page.locator(".step-counter")).not.toHaveText("0 / 0");
        // The counter updates before the next animation frame paints, so poll
        // the pixels instead of sampling once (slow CI runners need the retry).
        await expect
            .poll(
                async () =>
                    page.evaluate(() => {
                        const canvas = document.querySelector<HTMLCanvasElement>(".visual-canvas");
                        const ctx = canvas?.getContext("2d");
                        if (!canvas || !ctx) {
                            return 0;
                        }
                        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                        const seen = new Set<string>();
                        for (let i = 0; i < data.length; i += 4 * 13) {
                            seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
                        }
                        return seen.size;
                    }),
                { timeout: 15_000 },
            )
            .toBeGreaterThan(1);
    });
}

test("the sidebar Docs link points at the documentation site", async ({ page }) => {
    await page.goto("/");
    const docs = page.locator(".sidebar-footer").getByRole("link", { name: "Docs", exact: true });
    await expect(docs).toHaveAttribute(
        "href",
        "https://richie-rich90454.github.io/algorithm-visualizing/docs/",
    );
});
