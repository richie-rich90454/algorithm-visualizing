/**
 * moses-test.test.ts - independent span-sum oracle, exactness bound,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./moses-test";
import type { VisualFrame } from "@/types";

function combinations(n: number, k: number): number[][] {
    const out: number[][] = [];
    const walk = (start: number, current: number[]): void => {
        if (current.length === k) {
            out.push([...current]);
            return;
        }
        for (let i = start; i < n; i += 1) {
            current.push(i);
            walk(i + 1, current);
            current.pop();
        }
    };
    walk(0, []);
    return out;
}

function spanSum(values: number[]): number {
    const h = Math.min(values.length, Math.max(2, values.length - 2));
    let total = 0;
    for (const subset of combinations(values.length, h)) {
        const picked = subset.map((index) => values[index] ?? 0);
        total += Math.max(...picked) - Math.min(...picked);
    }
    return total;
}

function oracle(x: number[], y: number[]): { observed: number; pValue: number } {
    const items = [...x.map((value) => ({ value, group: "x" })), ...y.map((value) => ({ value, group: "y" }))].sort((a, b) => a.value - b.value);
    const ranks = new Array<number>(items.length).fill(0);
    let i = 0;
    while (i < items.length) {
        let j = i;
        while (j < items.length && (items[j] as { value: number }).value === (items[i] as { value: number }).value) j += 1;
        const average = (i + 1 + j) / 2;
        for (let t = i; t < j; t += 1) ranks[t] = average;
        i = j;
    }
    const ranksX = items.map((item, index) => ({ group: item.group, rank: ranks[index] ?? 0 })).filter((item) => item.group === "x").map((item) => item.rank);
    const n = x.length;
    const N = items.length;
    const observed = spanSum(ranksX);
    const assignments = combinations(N, n);
    const nullStatistics = assignments.map((choice) => spanSum(choice.map((position) => ranks[position] ?? 0)));
    const extreme = nullStatistics.filter((value) => value <= observed + 1e-12).length;
    return { observed, pValue: extreme / Math.max(1, nullStatistics.length) };
}

function checkFrames(frames: VisualFrame[], N: number, spanCount: number): void {
    const width = Math.max(N, spanCount, 4);
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(3 * width + 4);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Moses Test", () => {
    it("matches an independent span-sum oracle", () => {
        const input = mod.defaultInput as { x: number[]; y: number[] };
        const frames = [...mod.run(input)];
        const h = Math.min(input.x.length, Math.max(2, input.x.length - 2));
        checkFrames(frames, input.x.length + input.y.length, combinations(input.x.length, h).length);
        const expected = oracle(input.x, input.y);
        const final = frames.at(-1)?.meta;
        expect(Number(final?.["observedStatistic"])).toBeCloseTo(expected.observed, 9);
        expect(Number(final?.["pValue"])).toBeCloseTo(expected.pValue, 9);
    });

    it("returns a valid exact lower-tail p-value", () => {
        const input = mod.defaultInput as { x: number[]; y: number[] };
        const final = [...mod.run(input)].at(-1)?.meta;
        const pValue = Number(final?.["pValue"]);
        const total = Number(final?.["assignments"]);
        expect(pValue).toBeGreaterThanOrEqual(1 / total);
        expect(pValue).toBeLessThanOrEqual(1);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(JSON.stringify(first.at(-1))).toBe(JSON.stringify(second.at(-1)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
