/**
 * linear-partition-dp.test.ts - Linear Partition.
 *
 * The oracle enumerates every composition into k contiguous parts and keeps
 * the smallest heaviest part, independently of the module's DP.
 */

import { describe, expect, it } from "vitest";
import mod from "./linear-partition-dp";

function oracle(nums: number[], k: number): number {
    const n = nums.length;
    let best = Number.POSITIVE_INFINITY;
    const recurse = (index: number, left: number, heaviest: number): void => {
        if (left === 1) {
            let sum = 0;
            for (let i = index; i < n; i += 1) {
                sum += nums[i] ?? 0;
            }
            best = Math.min(best, Math.max(heaviest, sum));
            return;
        }
        let sum = 0;
        for (let end = index; end <= n - left; end += 1) {
            sum += nums[end] ?? 0;
            recurse(end + 1, left - 1, Math.max(heaviest, sum));
        }
    };
    recurse(0, k, 0);
    return best;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("LinearPartition", () => {
    it("matches the brute-force oracle", () => {
        for (const input of [
            mod.defaultInput,
            { nums: [1, 2, 3, 4, 5], parts: 3 },
            { nums: [10], parts: 1 },
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const task = input as { nums: number[]; parts: number };
            expect(last?.meta.answer).toBe(oracle(task.nums, task.parts));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? lines.length).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(second).toEqual(first);
    });
});
