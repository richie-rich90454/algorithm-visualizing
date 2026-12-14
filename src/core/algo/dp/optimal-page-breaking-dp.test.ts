/**
 * optimal-page-breaking-dp.test.ts - Exhaustive break search as an independent
 * oracle, plus frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./optimal-page-breaking-dp";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function layoutCost(heights: number[], pageHeight: number, starts: number[]): number | null {
    let cost = 0;
    for (let page = 0; page < starts.length; page += 1) {
        const start = starts[page] as number;
        const end = page + 1 < starts.length ? (starts[page + 1] as number) : heights.length;
        const sum = heights.slice(start, end).reduce((total, height) => total + height, 0);
        if (sum > pageHeight && end - start > 1) return null;
        if (page + 1 < starts.length) cost += (pageHeight - sum) ** 2;
    }
    return cost;
}

/** Enumerate every subset of break positions. */
function brute(heights: number[], pageHeight: number): number {
    const n = heights.length;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << Math.max(0, n - 1); mask += 1) {
        const starts = [0];
        for (let position = 1; position < n; position += 1) {
            if ((mask & (1 << (position - 1))) !== 0) starts.push(position);
        }
        const cost = layoutCost(heights, pageHeight, starts);
        if (cost !== null) best = Math.min(best, cost);
    }
    return best;
}

describe("Optimal Page Breaking (DP)", () => {
    it("matches exhaustive break search and reports a valid layout", () => {
        const cases = [
            { heights: [3, 2, 4, 1, 2, 3, 2, 1], pageHeight: 6 },
            { heights: [2, 2, 2, 2, 2], pageHeight: 5 },
            { heights: [7, 1, 1], pageHeight: 4 },
            { heights: [1, 2, 3], pageHeight: 10 },
        ];
        for (const settings of cases) {
            const last = frames(settings).at(-1);
            const answer = Number(last?.meta.answer);
            expect(answer).toBeCloseTo(brute(settings.heights, settings.pageHeight), 9);
            const starts = last?.meta.breaks as number[];
            expect(starts[0]).toBe(0);
            expect(starts.every((start, index) => index === 0 || start > (starts[index - 1] as number))).toBe(true);
            expect(layoutCost(settings.heights, settings.pageHeight, starts)).toBeCloseTo(answer, 9);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
