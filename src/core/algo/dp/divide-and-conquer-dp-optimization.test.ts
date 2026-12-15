/**
 * divide-and-conquer-dp-optimization.test.ts - Brute-force partition oracle,
 * frame shape, pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./divide-and-conquer-dp-optimization";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Exhaustively try every way to cut the array into k nonempty groups. */
function bruteForce(arr: number[], k: number): number {
    const n = arr.length;
    if (n === 0) return 0;
    const groups = Math.max(1, Math.min(k, n));
    let best = Infinity;
    const prefix = [0];
    for (const value of arr) prefix.push((prefix[prefix.length - 1] ?? 0) + value);
    const cut = (start: number, left: number, cost: number): void => {
        if (left === 1) {
            const sum = (prefix[n] ?? 0) - (prefix[start] ?? 0);
            best = Math.min(best, cost + sum * sum);
            return;
        }
        for (let end = start + 1; end <= n - (left - 1); end += 1) {
            const sum = (prefix[end] ?? 0) - (prefix[start] ?? 0);
            cut(end, left - 1, cost + sum * sum);
        }
    };
    cut(0, groups, 0);
    return best;
}

describe("Divide and Conquer DP Optimization", () => {
    it("matches the exhaustive partition oracle", () => {
        const cases: Array<{ array: number[]; groups: number }> = [
            { array: [3, 1, 4, 1, 5, 9, 2], groups: 3 },
            { array: [1, 2, 3, 4, 5], groups: 2 },
            { array: [5, 5, 5, 5], groups: 4 },
            { array: [2, 7, 1, 8, 2, 8, 1], groups: 1 },
            { array: [9, 1, 9, 1, 9, 1], groups: 5 },
        ];
        for (const { array, groups } of cases) {
            const frames = collect({ array, groups });
            const last = frames[frames.length - 1];
            expect(last?.meta["answer"]).toBe(bruteForce(array, groups));
        }
    });

    it("handles an empty array and too many groups", () => {
        expect(collect({ array: [], groups: 3 }).at(-1)?.meta["answer"]).toBe(0);
        const frames = collect({ array: [4, 6], groups: 9 });
        expect(frames.at(-1)?.meta["answer"]).toBe(16 + 36);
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
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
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
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
