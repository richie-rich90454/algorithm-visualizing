/**
 * memory-compaction.test.ts - Independent filter-and-pad oracle, layout
 * properties, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./memory-compaction";
import type { VisualFrame } from "@/types";

type Cell = string | null;

/** Compact by filtering the allocated pages and padding the tail. */
function reference(layout: Cell[]): { expected: Cell[]; moved: number } {
    const pages = layout.filter((page): page is string => page !== null);
    const expected: Cell[] = [...pages, ...Array(layout.length - pages.length).fill(null)];
    let write = 0;
    let moved = 0;
    layout.forEach((page, index) => {
        if (page !== null) {
            if (write !== index) {
                moved += 1;
            }
            write += 1;
        }
    });
    return { expected, moved };
}

function checkFrames(frames: VisualFrame[], size: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(size);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(1);
        expect(frame.meta["cols"]).toBe(size);
        expect((frame.meta["layout"] as string[]).length).toBe(size);
    });
}

describe("Memory Compaction", () => {
    const layouts: Cell[][] = [
        ["A", null, null, "B", "C", null, "D", null, "E", null],
        [null, "X", null, null, "Y", null],
        ["P", "Q", "R"],
    ];

    it("matches an independent filter-and-pad oracle", () => {
        for (const layout of layouts) {
            const frames = [...mod.run({ layout })];
            checkFrames(frames, layout.length);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(layout);
            expect(final?.["layout"]).toEqual(expected.expected.map((page) => page ?? "-"));
            expect(final?.["moved"]).toBe(expected.moved);
        }
    });

    it("preserves the page multiset and removes every hole before a page", () => {
        const layout = layouts[0]!;
        const frames = [...mod.run({ layout })];
        const final = frames[frames.length - 1]?.meta;
        const result = final?.["layout"] as string[];
        const original = layout.filter((page): page is string => page !== null);
        expect(result.filter((page) => page !== "-")).toEqual(original);
        const firstFree = result.indexOf("-");
        if (firstFree >= 0) {
            expect(result.slice(firstFree).every((page) => page === "-")).toBe(true);
        }
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...mod.run({ layout: layouts[0] })];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run({ layout: layouts[1] })];
        const second = [...mod.run({ layout: layouts[1] })];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
