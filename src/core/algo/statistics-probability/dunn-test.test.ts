/**
 * dunn-test.test.ts - Independent rank and normal-tail oracle, frame shape,
 * adjustment properties, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./dunn-test";
import type { VisualFrame } from "@/types";

/** Standard normal CDF by Simpson integration of the density. */
function oracleNormalCdf(z: number): number {
    const limit = Math.abs(z);
    const intervals = 2000;
    const h = limit / intervals;
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const t = i * h;
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * Math.exp((-t * t) / 2);
    }
    const integral = (h / 3) * sum * (1 / Math.sqrt(2 * Math.PI));
    const cdf = z >= 0 ? 0.5 + integral : 0.5 - integral;
    return cdf;
}

/** Independent rank-based Dunn computation from the raw groups. */
function oracle(groups: number[][]) {
    const flat: Array<{ value: number; group: number }> = [];
    groups.forEach((group, gi) => group.forEach((value) => flat.push({ value, group: gi })));
    flat.sort((a, b) => a.value - b.value);
    const n = flat.length;
    const ranks = new Array<number>(n).fill(0);
    const ties: number[] = [];
    let index = 0;
    while (index < n) {
        let end = index;
        while (end + 1 < n && flat[end + 1]?.value === flat[index]?.value) {
            end += 1;
        }
        const size = end - index + 1;
        if (size > 1) ties.push(size);
        for (let k = index; k <= end; k += 1) ranks[k] = (index + end + 2) / 2;
        index = end + 1;
    }
    const sizes = groups.map((group) => group.length);
    const sums = groups.map(() => 0);
    flat.forEach((entry, position) => {
        sums[entry.group] = (sums[entry.group] ?? 0) + (ranks[position] ?? 0);
    });
    const means = sums.map((sum, gi) => sum / (sizes[gi] ?? 1));
    const tieSum = ties.reduce((total, size) => total + size ** 3 - size, 0);
    const variance = (n * (n + 1)) / 12 - tieSum / (12 * (n - 1));
    const z: number[] = [];
    const p: number[] = [];
    for (let i = 0; i < groups.length; i += 1) {
        for (let j = i + 1; j < groups.length; j += 1) {
            const se = Math.sqrt(variance * (1 / (sizes[i] ?? 1) + 1 / (sizes[j] ?? 1)));
            const value = ((means[i] ?? 0) - (means[j] ?? 0)) / se;
            z.push(value);
            p.push(Math.min(1, 2 * (1 - oracleNormalCdf(Math.abs(value)))));
        }
    }
    const pairs = p.length;
    return { means, variance, z, p, pAdj: p.map((value) => Math.min(1, value * pairs)) };
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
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

describe("Dunn's Test", () => {
    it("matches an independent rank and normal-tail computation", () => {
        const cases: number[][][] = [
            [[12, 15, 18, 11, 14], [20, 22, 19, 24], [30, 28, 35, 32, 27]],
            [[1, 3, 5], [2, 4, 6], [7, 9, 11]],
            [[10, 10, 12], [10, 14, 16]],
        ];
        for (const groups of cases) {
            const frames = [...mod.run({ groups })];
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const expected = oracle(groups);
            const means = final?.meta["meanRanks"] as number[];
            expected.means.forEach((value, index) => {
                expect(means[index]).toBeCloseTo(value, 5);
            });
            const z = final?.meta["z"] as number[];
            const p = final?.meta["p"] as number[];
            const pAdj = final?.meta["pAdj"] as number[];
            expected.z.forEach((value, index) => {
                expect(z[index]).toBeCloseTo(value, 4);
                expect(p[index]).toBeCloseTo(expected.p[index] ?? 0, 4);
                expect(pAdj[index]).toBeCloseTo(expected.pAdj[index] ?? 0, 4);
            });
        }
    });

    it("keeps p-values ordered and adjusted p-values at least as large", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const p = frames[frames.length - 1]?.meta["p"] as number[];
        const pAdj = frames[frames.length - 1]?.meta["pAdj"] as number[];
        p.forEach((value, index) => {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
            expect(pAdj[index] ?? 0).toBeGreaterThanOrEqual(value - 1e-12);
            expect(pAdj[index] ?? 0).toBeLessThanOrEqual(1);
        });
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
