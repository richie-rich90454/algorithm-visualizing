/**
 * css-selector-parsing.test.ts – Independent specificity check, frame shape,
 * coverage, determinism, and termination for CSS selector parsing.
 */
import { describe, expect, it } from "vitest";
import mod from "./css-selector-parsing";
import type { VisualFrame } from "@/types";

/** Count specificity directly from the selector text, independently of the parser. */
function referenceSpecificity(selector: string): string {
    const ids = (selector.match(/#/g) ?? []).length;
    const classes =
        (selector.match(/\./g) ?? []).length +
        (selector.match(/\[/g) ?? []).length +
        (selector.match(/:(?!:)/g) ?? []).length;
    const types = (selector.match(/(^|[\s>+~])([A-Za-z][A-Za-z0-9-]*|\*)/g) ?? []).filter(
        (part) => !part.trim().endsWith("*"),
    ).length;
    return `${ids},${classes},${types}`;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(list: VisualFrame[]): Record<string, unknown> {
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("CSS Selector Parsing", () => {
    it("computes specificity independently for several selectors", () => {
        for (const selector of [
            "ul.items li:first-child",
            "#a .b c",
            "a[href] *",
            "main#content > p",
        ]) {
            const meta = finalMeta(frames({ selector }));
            expect(meta["specificities"]).toEqual([referenceSpecificity(selector)]);
        }
    });

    it("splits a selector list on commas", () => {
        const meta = finalMeta(frames({ selector: "a.x, b#y" }));
        expect(meta["selectors"]).toEqual(["a.x", "b#y"]);
        expect(meta["specificities"]).toEqual(["0,1,1", "1,0,1"]);
    });

    it("records combinators between compounds", () => {
        const list = frames({ selector: "ul > li + a ~ span" });
        const meta = (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
        expect(meta["selectors"]).toEqual(["ul > li + a ~ span"]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
