/**
 * quicksort-expected-comparisons-dp.test.ts - Closed form and exhaustive
 * permutation average, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./quicksort-expected-comparisons-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function harmonic(n: number): number {
    let sum = 0;
    for (let i = 1; i <= n; i += 1) sum += 1 / i;
    return sum;
}

/** Count pivot comparisons made by quicksort with the first element as pivot. */
function comparisons(items: number[]): number {
    if (items.length <= 1) return 0;
    const pivot = items[0] ?? 0;
    const left = items.slice(1).filter((x) => x < pivot);
    const right = items.slice(1).filter((x) => x >= pivot);
    return items.length - 1 + comparisons(left) + comparisons(right);
}

function permutations(n: number): number[][] {
    if (n === 0) return [[]];
    const result: number[][] = [];
    for (const rest of permutations(n - 1)) {
        for (let slot = 0; slot <= rest.length; slot += 1) {
            const next = [...rest.slice(0, slot), n - 1, ...rest.slice(slot)];
            result.push(next);
        }
    }
    return result;
}

describe("QuicksortExpectedComparisons", () => {
    it("matches the closed form 2(n+1)H_n - 4n", () => {
        for (let n = 0; n <= 16; n += 1) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.value).toBeCloseTo(2 * (n + 1) * harmonic(n) - 4 * n, 9);
        }
    });

    it("matches the average over every permutation for small n", () => {
        for (let n = 0; n <= 6; n += 1) {
            const all = permutations(n);
            const average =
                all.reduce((sum, perm) => sum + comparisons(perm), 0) / all.length;
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.value).toBeCloseTo(average, 9);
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
