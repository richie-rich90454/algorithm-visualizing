/**
 * randomized-smoothing.test.ts - Independent binomial bound and normal
 * inversion from the recorded samples, determinism, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./randomized-smoothing";
import type { VisualFrame } from "@/types";

/** Standard normal CDF by Simpson integration of the density. */
function normalCdf(z: number): number {
    if (z === 0) {
        return 0.5;
    }
    const steps = 2000;
    const lo = Math.min(0, z);
    const hi = Math.max(0, z);
    const h = (hi - lo) / steps;
    let sum = 0;
    for (let i = 0; i <= steps; i += 1) {
        const x = lo + i * h;
        const weight = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
    }
    const area = (h / 3) * sum;
    return z >= 0 ? 0.5 + area : 0.5 - area;
}

function normalQuantile(p: number): number {
    let lo = -8;
    let hi = 8;
    for (let i = 0; i < 100; i += 1) {
        const mid = (lo + hi) / 2;
        if (normalCdf(mid) < p) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    return (lo + hi) / 2;
}

function logFactorial(n: number): number {
    let total = 0;
    for (let i = 2; i <= n; i += 1) {
        total += Math.log(i);
    }
    return total;
}

function binomialCdf(k: number, n: number, p: number): number {
    if (k < 0) {
        return 0;
    }
    if (k >= n) {
        return 1;
    }
    let total = 0;
    for (let i = 0; i <= k; i += 1) {
        const logTerm =
            logFactorial(n) -
            logFactorial(i) -
            logFactorial(n - i) +
            i * Math.log(p) +
            (n - i) * Math.log1p(-p);
        total += Math.exp(logTerm);
    }
    return total;
}

function clopperPearsonLower(successes: number, trials: number, alpha: number): number {
    if (successes <= 0) {
        return 0;
    }
    if (successes >= trials) {
        return Math.pow(alpha, 1 / trials);
    }
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 100; i += 1) {
        const mid = (lo + hi) / 2;
        if (binomialCdf(successes - 1, trials, mid) > 1 - alpha) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    return (lo + hi) / 2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect(lines).toEqual(new Set(mod.pseudocode?.map((_, index) => index) ?? []));
}

describe("Randomized Smoothing", () => {
    it("recomputes the counts, lower bound, and radius from the sampled classes", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta ?? {};
        const classes = meta["classesFlat"] as number[];
        const samples = Number(meta["samples"]);
        const alpha = Number(meta["alpha"]);
        const sigma = Number(meta["sigma"]);
        expect(classes.length).toBe(samples);
        const n1 = classes.filter((value) => value === 1).length;
        expect(Number(meta["n1"])).toBe(n1);
        expect(Number(meta["n0"])).toBe(samples - n1);
        const top = Math.max(n1, samples - n1);
        const lower = clopperPearsonLower(top, samples, alpha);
        expect(Number(meta["pLower"])).toBeCloseTo(lower, 6);
        const expectedRadius = lower > 0.5 ? sigma * normalQuantile(lower) : 0;
        expect(Number(meta["radius"])).toBeCloseTo(expectedRadius, 5);
    });

    it("is reproducible for a fixed seed and changes with the seed", () => {
        const a = [...mod.run({ seed: 3, samples: 50 })];
        const b = [...mod.run({ seed: 3, samples: 50 })];
        const c = [...mod.run({ seed: 4, samples: 50 })];
        expect(a.at(-1)?.meta["classesFlat"]).toEqual(b.at(-1)?.meta["classesFlat"]);
        expect(a.at(-1)?.meta["classesFlat"]).not.toEqual(c.at(-1)?.meta["classesFlat"]);
    });

    it("certifies a wider radius for a point farther from the boundary", () => {
        const near = [...mod.run({ point: [2, 0], samples: 200, seed: 1 })].at(-1)?.meta;
        expect(Number(near?.["radius"])).toBeGreaterThan(0);
        const boundary = [...mod.run({ point: [0.2, 0], samples: 200, seed: 1 })].at(-1)?.meta;
        expect(Number(boundary?.["radius"])).toBeLessThan(Number(near?.["radius"]));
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
