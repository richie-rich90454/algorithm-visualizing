/**
 * boxs-m-test.test.ts - Independent covariance/determinant oracle, integrated
 * chi-square tail, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./boxs-m-test";
import type { VisualFrame } from "@/types";

type Point = [number, number];
interface Input {
    groups: Point[][];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

/** Covariance from raw power sums, an independent route to the same matrix. */
function covariance(group: Point[]): [[number, number], [number, number]] {
    const n = group.length;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (const [x, y] of group) {
        sx += x;
        sy += y;
        sxx += x * x;
        syy += y * y;
        sxy += x * y;
    }
    const d = n - 1;
    return [
        [(sxx - (sx * sx) / n) / d, (sxy - (sx * sy) / n) / d],
        [(sxy - (sx * sy) / n) / d, (syy - (sy * sy) / n) / d],
    ];
}

function det(m: [[number, number], [number, number]]): number {
    return m[0][0] * m[1][1] - m[0][1] * m[1][0];
}

function logGamma(z: number): number {
    const c = [
        76.18009172947146, -86.50532032941677, 24.01409824083091,
        -1.231739572450155, 0.001208650973866179, -0.000005395239384953,
    ];
    let y = z;
    let s = 1.000000000190015;
    for (const coefficient of c) {
        y += 1;
        s += coefficient / y;
    }
    const t = z + 5.5;
    return -t + (z + 0.5) * Math.log(t) + Math.log((2.5066282746310005 * s) / z);
}

/** Simpson integration of the chi-square density from 0 to x. */
function chiSquareCdf(x: number, df: number): number {
    if (x <= 0) {
        return 0;
    }
    const a = df / 2;
    const logNorm = a * Math.log(2) + logGamma(a);
    const density = (t: number): number => {
        if (t <= 0) {
            return 0;
        }
        return Math.exp((a - 1) * Math.log(t) - t / 2 - logNorm);
    };
    const steps = 4000;
    const h = x / steps;
    let total = density(1e-12) + density(x);
    for (let i = 1; i < steps; i += 1) {
        total += (i % 2 === 0 ? 2 : 4) * density(i * h);
    }
    return Math.min(1, (total * h) / 3);
}

describe("Box's M Test", () => {
    it("matches an independently computed M, correction, and chi-square tail", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const k = input.groups.length;
        const summaries = input.groups.map((group) => ({
            n: group.length,
            cov: covariance(group),
        }));
        const degrees = summaries.reduce((sum, summary) => sum + summary.n, 0) - k;
        const pooled: [[number, number], [number, number]] = [[0, 0], [0, 0]];
        for (const summary of summaries) {
            for (let a = 0; a < 2; a += 1) {
                for (let b = 0; b < 2; b += 1) {
                    pooled[a][b] += ((summary.n - 1) / degrees) * summary.cov[a][b];
                }
            }
        }
        let m = degrees * Math.log(det(pooled));
        for (const summary of summaries) {
            m -= (summary.n - 1) * Math.log(det(summary.cov));
        }
        let reciprocal = -1 / degrees;
        for (const summary of summaries) {
            reciprocal += 1 / (summary.n - 1);
        }
        const correction = 1 - ((2 * 4 + 3 * 2 - 1) / (6 * 3 * (k - 1))) * reciprocal;
        const corrected = m * correction;
        const df = 3 * (k - 1);
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["m"])).toBeCloseTo(m, 6);
        expect(Number(final?.meta["correction"])).toBeCloseTo(correction, 8);
        expect(Number(final?.meta["correctedM"])).toBeCloseTo(corrected, 6);
        expect(Number(final?.meta["pValue"])).toBeCloseTo(1 - chiSquareCdf(corrected, df), 3);
        expect(final?.meta["reject"]).toBe(true);
    });

    it("reports M near zero for identical groups", () => {
        const group: Point[] = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [2, 2]];
        const frames = [...mod.run({ groups: [group, group, group] })];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        expect(Math.abs(Number(final?.meta["m"]))).toBeLessThan(1e-9);
        expect(Number(final?.meta["pValue"])).toBe(1);
        expect(final?.meta["reject"]).toBe(false);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
