/**
 * cramers-v.test.ts - Independent chi-square oracle, frame shape, boundary
 * cases, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./cramers-v";
import type { VisualFrame } from "@/types";

/** Recompute chi-square and V from the raw table without module helpers. */
function oracle(table: number[][]): { chiSquare: number; v: number } {
    const rows = table.length;
    const cols = table[0]?.length ?? 0;
    let n = 0;
    const rowTotals = new Array<number>(rows).fill(0);
    const colTotals = new Array<number>(cols).fill(0);
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < cols; j += 1) {
            const value = table[i]?.[j] ?? 0;
            n += value;
            rowTotals[i] = (rowTotals[i] ?? 0) + value;
            colTotals[j] = (colTotals[j] ?? 0) + value;
        }
    }
    let chiSquare = 0;
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < cols; j += 1) {
            const expected = ((rowTotals[i] ?? 0) * (colTotals[j] ?? 0)) / n;
            if (expected > 0) {
                chiSquare += ((table[i]?.[j] ?? 0) - expected) ** 2 / expected;
            }
        }
    }
    const dimension = Math.min(rows - 1, cols - 1);
    return { chiSquare, v: Math.sqrt(chiSquare / (n * dimension)) };
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Cramer's V", () => {
    it("matches a direct chi-square computation on several tables", () => {
        const tables: number[][][] = [
            [[20, 30, 10], [10, 20, 30]],
            [[50, 10], [10, 50]],
            [[12, 8, 5], [3, 9, 11], [7, 2, 6]],
        ];
        for (const table of tables) {
            const frames = [...mod.run({ table })];
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const expected = oracle(table);
            expect(Number(final?.meta["chiSquare"])).toBeCloseTo(expected.chiSquare, 5);
            expect(Number(final?.meta["v"])).toBeCloseTo(expected.v, 5);
        }
    });

    it("returns zero for a table with proportional rows and one for perfect association", () => {
        const independent = [...mod.run({ table: [[10, 20], [20, 40]] })];
        expect(Number(independent[independent.length - 1]?.meta["v"])).toBeCloseTo(0, 10);
        const perfect = [...mod.run({ table: [[50, 0], [0, 50]] })];
        expect(Number(perfect[perfect.length - 1]?.meta["v"])).toBeCloseTo(1, 10);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
