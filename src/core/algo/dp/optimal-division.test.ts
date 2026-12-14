/**
 * optimal-division.test.ts - Exhaustive parenthesization oracle, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./optimal-division";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Every value reachable by parenthesizing [i..j], computed directly. */
function values(nums: number[], i: number, j: number): number[] {
    if (i === j) return [nums[i] ?? 0];
    const out: number[] = [];
    for (let k = i; k < j; k += 1) {
        for (const a of values(nums, i, k)) {
            for (const b of values(nums, k + 1, j)) out.push(a / b);
        }
    }
    return out;
}

describe("Optimal Division", () => {
    it("matches exhaustive parenthesization", () => {
        const cases = [
            [1000, 100, 10, 2],
            [2, 3, 4],
            [7, 2],
            [5, 2, 3, 4, 6],
        ];
        for (const nums of cases) {
            const frames = collect({ nums });
            const last = frames[frames.length - 1];
            const expected = Math.max(...values(nums, 0, nums.length - 1));
            expect(last?.meta.answer).toBeCloseTo(expected, 6);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
