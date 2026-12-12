/**
 * minimum-cost-cut-stick.test.ts - Minimum Cost to Cut a Stick.
 *
 * The oracle is a memoized interval recursion written directly from the
 * problem statement, independent of the module's bottom-up table.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-cost-cut-stick";

function oracle(length: number, cuts: number[]): number {
    const positions = [0, ...[...cuts].sort((a, b) => a - b), length];
    const memo = new Map<string, number>();
    const solve = (i: number, j: number): number => {
        if (j - i <= 1) {
            return 0;
        }
        const key = `${i},${j}`;
        const cached = memo.get(key);
        if (cached !== undefined) {
            return cached;
        }
        let best = Number.POSITIVE_INFINITY;
        for (let k = i + 1; k < j; k += 1) {
            best = Math.min(
                best,
                solve(i, k) + solve(k, j) + (positions[j] ?? 0) - (positions[i] ?? 0),
            );
        }
        memo.set(key, best);
        return best;
    };
    return solve(0, positions.length - 1);
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("MinimumCostCutStick", () => {
    it("matches the memoized oracle", () => {
        for (const input of [
            mod.defaultInput,
            { length: 9, cuts: [5, 6, 1, 4, 2] },
            { length: 2, cuts: [1] },
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const task = input as { length: number; cuts: number[] };
            expect(last?.meta.answer).toBe(oracle(task.length, task.cuts));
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
