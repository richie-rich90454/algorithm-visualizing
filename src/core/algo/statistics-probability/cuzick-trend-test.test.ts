/**
 * cuzick-trend-test.test.ts - Exact permutation mean and variance, frames, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./cuzick-trend-test";
import type { VisualFrame } from "@/types";

/** All distinct permutations of a multiset. */
function permutations(values: number[]): number[][] {
    const sorted = [...values].sort((a, b) => a - b);
    const result: number[][] = [];
    const used = new Array(sorted.length).fill(false);
    const current: number[] = [];
    const walk = (): void => {
        if (current.length === sorted.length) {
            result.push([...current]);
            return;
        }
        for (let i = 0; i < sorted.length; i += 1) {
            if (used[i]) continue;
            if (i > 0 && sorted[i] === sorted[i - 1] && !used[i - 1]) continue;
            used[i] = true;
            current.push(sorted[i]!);
            walk();
            current.pop();
            used[i] = false;
        }
    };
    walk();
    return result;
}

/** Exact mean and variance of T over every pairing of scores with fixed ranks. */
function exactMoments(scores: number[], ranks: number[]): { mean: number; variance: number } {
    const perms = permutations(scores);
    const totals = perms.map((perm) => perm.reduce((acc, score, index) => acc + score * ranks[index]!, 0));
    const mean = totals.reduce((a, b) => a + b, 0) / totals.length;
    const variance = totals.reduce((acc, value) => acc + (value - mean) ** 2, 0) / totals.length;
    return { mean, variance };
}

function checkFrames(frames: VisualFrame[], n: number, pseudoLength: number): void {
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudoLength);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < pseudoLength; line += 1) expect(seen.has(line)).toBe(true);
}

describe("CuzickTrendTest", () => {
    it("matches exact permutation moments without ties", () => {
        const input = { groups: [[1, 2], [3, 4], [6, 7]], scores: [1, 2, 3] };
        const frames = [...mod.run(input)];
        checkFrames(frames, 6, mod.pseudocode?.length ?? 0);
        const momentFrame = frames.find((frame) => frame.codeLineNumber === 5)!;
        const { mean, variance } = exactMoments([1, 1, 2, 2, 3, 3], [1, 2, 3, 4, 5, 6]);
        expect(Number(momentFrame.meta["expected"])).toBeCloseTo(mean, 12);
        expect(Number(momentFrame.meta["variance"])).toBeCloseTo(variance, 12);
        expect(Number(momentFrame.meta["T"])).toBe(50);
    });

    it("matches exact permutation moments with tied ranks", () => {
        const input = { groups: [[1, 2, 2], [3, 3, 4]], scores: [1, 2] };
        const frames = [...mod.run(input)];
        checkFrames(frames, 6, mod.pseudocode?.length ?? 0);
        const momentFrame = frames.find((frame) => frame.codeLineNumber === 5)!;
        const ranks = [1, 2.5, 2.5, 4.5, 4.5, 6];
        const { mean, variance } = exactMoments([1, 1, 1, 2, 2, 2], ranks);
        expect(Number(momentFrame.meta["expected"])).toBeCloseTo(mean, 12);
        expect(Number(momentFrame.meta["variance"])).toBeCloseTo(variance, 12);
    });

    it("flags a strong monotone trend and not a flat one", () => {
        const strong = [...mod.run({ groups: [[1, 2], [3, 4], [6, 7]], scores: [1, 2, 3] })];
        expect(Number(strong[strong.length - 1]?.meta["pValue"])).toBeLessThan(0.1);
        const flat = [...mod.run({ groups: [[1, 6], [3, 4], [2, 5]], scores: [1, 2, 3] })];
        expect(Number(flat[flat.length - 1]?.meta["pValue"])).toBeGreaterThan(0.1);
    });

    it("produces identical frames on repeated runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
