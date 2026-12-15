/**
 * logit-normal-distribution.test.ts - Independent numerical-integration
 * oracle, frame shape, median property, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./logit-normal-distribution";
import type { VisualFrame } from "@/types";

const SQRT_TWO_PI = Math.sqrt(2 * Math.PI);

function density(mu: number, sigma: number, x: number): number {
    const logit = Math.log(x / (1 - x));
    const z = (logit - mu) / sigma;
    return Math.exp(-0.5 * z * z) / (sigma * SQRT_TWO_PI * x * (1 - x));
}

/** Integrate the density from 0 to x with Simpson's rule. */
function oracleCdf(mu: number, sigma: number, x: number): number {
    const lo = 1e-12;
    const hi = x;
    const intervals = 4000;
    const h = (hi - lo) / intervals;
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const t = lo + i * h;
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * density(mu, sigma, t);
    }
    return (h / 3) * sum;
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

describe("Logit-Normal Distribution", () => {
    it("matches numerically integrated cumulative probabilities", () => {
        const mu = 0;
        const sigma = 0.6;
        const frames = [...mod.run({ mu, sigma, points: 21 })];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const xs = final?.meta["xs"] as number[];
        const cdfs = final?.meta["cdfs"] as number[];
        for (const index of [4, 10, 16]) {
            const x = xs[index] ?? 0.5;
            expect(cdfs[index]).toBeCloseTo(oracleCdf(mu, sigma, x), 3);
        }
    });

    it("has a density that integrates to one and a median equal to logistic(mu)", () => {
        const mu = 0.4;
        const sigma = 0.8;
        const frames = [...mod.run({ mu, sigma })];
        const final = frames[frames.length - 1];
        const xs = final?.meta["xs"] as number[];
        const pdfs = final?.meta["pdfs"] as number[];
        let area = 0;
        for (let i = 0; i < xs.length - 1; i += 1) {
            area += (((pdfs[i] ?? 0) + (pdfs[i + 1] ?? 0)) / 2) * ((xs[i + 1] ?? 0) - (xs[i] ?? 0));
        }
        expect(area).toBeGreaterThan(0.98);
        expect(area).toBeLessThan(1.02);
        expect(Number(final?.meta["median"])).toBeCloseTo(1 / (1 + Math.exp(-mu)), 10);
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
