/**
 * van-der-waerden-test.test.ts - Independent normal-score and chi-square tail
 * oracle, frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./van-der-waerden-test";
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
    return z >= 0 ? 0.5 + integral : 0.5 - integral;
}

/** Normal quantile by bisection on the oracle CDF. */
function oracleQuantile(p: number): number {
    let low = -8;
    let high = 8;
    for (let i = 0; i < 60; i += 1) {
        const mid = (low + high) / 2;
        if (oracleNormalCdf(mid) < p) low = mid;
        else high = mid;
    }
    return (low + high) / 2;
}

/** Gamma at a positive multiple of one half. */
function gammaHalf(a: number): number {
    if (Math.abs(a - 0.5) < 1e-9) return Math.sqrt(Math.PI);
    if (Math.abs(a - 1) < 1e-9) return 1;
    return (a - 1) * gammaHalf(a - 1);
}

/** Chi-square upper tail by Simpson integration of its density. */
function oracleChiSquareTail(statistic: number, df: number): number {
    const shape = df / 2;
    const scale = 2 ** shape * gammaHalf(shape);
    const density = (x: number): number => (x <= 0 ? 0 : x ** (shape - 1) * Math.exp(-x / 2) / scale);
    const upper = statistic + 250;
    const intervals = 5000;
    const h = (upper - statistic) / intervals;
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const x = statistic + i * h;
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * density(x);
    }
    return (h / 3) * sum;
}

/** Independent normal-scores statistic from raw groups. */
function oracle(groups: number[][]) {
    const flat: Array<{ value: number; group: number }> = [];
    groups.forEach((group, gi) => group.forEach((value) => flat.push({ value, group: gi })));
    flat.sort((a, b) => a.value - b.value);
    const n = flat.length;
    const ranks = new Array<number>(n).fill(0);
    let index = 0;
    while (index < n) {
        let end = index;
        while (end + 1 < n && flat[end + 1]?.value === flat[index]?.value) end += 1;
        for (let k = index; k <= end; k += 1) ranks[k] = (index + end + 2) / 2;
        index = end + 1;
    }
    const scores = ranks.map((rank) => oracleQuantile(rank / (n + 1)));
    const sizes = groups.map((group) => group.length);
    const sums = groups.map(() => 0);
    flat.forEach((entry, position) => {
        sums[entry.group] = (sums[entry.group] ?? 0) + (scores[position] ?? 0);
    });
    const means = sums.map((sum, gi) => sum / (sizes[gi] ?? 1));
    const squares = scores.reduce((total, score) => total + score * score, 0);
    const s2 = squares / (n - 1);
    const weighted = sizes.reduce((total, size, gi) => total + size * (means[gi] ?? 0) ** 2, 0);
    const statistic = weighted / s2;
    const df = groups.length - 1;
    return { statistic, df, pValue: oracleChiSquareTail(statistic, df) };
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(6);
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

describe("Van der Waerden Test", () => {
    it("matches an independent normal-score and chi-square computation", () => {
        const cases: number[][][] = [
            [[5, 7, 6, 8], [9, 11, 10], [13, 12, 15, 14]],
            [[1, 2, 3], [8, 9, 10]],
            [[4, 6, 8], [3, 5, 7], [10, 12, 14], [1, 2, 9]],
        ];
        for (const groups of cases) {
            const frames = [...mod.run({ groups })];
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const expected = oracle(groups);
            expect(Number(final?.meta["statistic"])).toBeCloseTo(expected.statistic, 4);
            expect(Number(final?.meta["pValue"])).toBeCloseTo(expected.pValue, 3);
        }
    });

    it("reports a p-value inside the unit interval", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const p = Number(frames[frames.length - 1]?.meta["pValue"]);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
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
