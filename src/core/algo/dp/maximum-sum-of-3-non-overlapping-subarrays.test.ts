/**
 * maximum-sum-of-3-non-overlapping-subarrays.test.ts - Triple enumeration
 * oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-sum-of-3-non-overlapping-subarrays";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every triple of disjoint length-k windows. */
function brute(nums: number[], k: number): number {
    const n = nums.length;
    let best = Number.NEGATIVE_INFINITY;
    const window = (s: number): number => {
        let total = 0;
        for (let i = s; i < s + k; i += 1) total += nums[i] ?? 0;
        return total;
    };
    for (let a = 0; a + k <= n; a += 1) {
        for (let b = a + k; b + k <= n; b += 1) {
            for (let c = b + k; c + k <= n; c += 1) {
                best = Math.max(best, window(a) + window(b) + window(c));
            }
        }
    }
    return best;
}

describe("Maximum Sum of 3 Non-Overlapping Subarrays", () => {
    it("matches brute force on several arrays", () => {
        const cases: Array<{ nums: number[]; k: number }> = [
            { nums: [1, 2, 1, 2, 6, 7, 5, 1], k: 2 },
            { nums: [4, 5, 1, 2, 9, 3, 8, 2], k: 1 },
            { nums: [1, 1, 1, 1, 1, 1], k: 2 },
            { nums: [-1, -2, -3, -4, -5, -6], k: 2 },
        ];
        for (const { nums, k } of cases) {
            const frames = collect({ nums, k });
            const last = frames[frames.length - 1];
            expect(last?.meta.best).toBe(brute(nums, k));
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
