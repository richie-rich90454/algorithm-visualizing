/**
 * clopper-pearson-interval.test.ts - Independent beta-quantile oracle, coverage properties, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./clopper-pearson-interval";
import type { VisualFrame } from "@/types";

interface Input {
    successes: number;
    trials: number;
    confidence: number;
}

const LANCZOS = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** Log-gamma via the Lanczos approximation. */
function lgamma(z: number): number {
    if (z < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    }
    const shifted = z - 1;
    let series = LANCZOS[0] ?? 0;
    for (let i = 1; i < LANCZOS.length; i += 1) {
        series += (LANCZOS[i] ?? 0) / (shifted + i);
    }
    const t = shifted + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(series);
}

function logBeta(a: number, b: number): number {
    return lgamma(a) + lgamma(b) - lgamma(a + b);
}

function betaPdf(x: number, a: number, b: number): number {
    if (x <= 0 || x >= 1) {
        return 0;
    }
    return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x) - logBeta(a, b));
}

/** Beta CDF by composite Simpson integration. */
function betaCdf(x: number, a: number, b: number): number {
    if (x <= 0) {
        return 0;
    }
    if (x >= 1) {
        return 1;
    }
    const intervals = 2000;
    const h = x / intervals;
    let sum = betaPdf(0, a, b) + betaPdf(x, a, b);
    for (let i = 1; i < intervals; i += 1) {
        sum += (i % 2 === 0 ? 2 : 4) * betaPdf(i * h, a, b);
    }
    return Math.min(1, Math.max(0, (sum * h) / 3));
}

/** Beta quantile by bisection on the independently integrated CDF. */
function betaQuantile(q: number, a: number, b: number): number {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 60; i += 1) {
        const mid = (lo + hi) / 2;
        if (betaCdf(mid, a, b) < q) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    return (lo + hi) / 2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Clopper-Pearson Interval", () => {
    it("matches the exact beta-quantile bounds", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const alpha = 1 - input.confidence;
        const expectedLower = betaQuantile(alpha / 2, input.successes, input.trials - input.successes + 1);
        const expectedUpper = betaQuantile(1 - alpha / 2, input.successes + 1, input.trials - input.successes);
        expect(Number(final["lower"])).toBeCloseTo(expectedLower, 3);
        expect(Number(final["upper"])).toBeCloseTo(expectedUpper, 3);
    });

    it("brackets the point estimate and clamps at the edges", () => {
        for (const input of [
            { successes: 7, trials: 20, confidence: 0.95 },
            { successes: 0, trials: 15, confidence: 0.9 },
            { successes: 15, trials: 15, confidence: 0.9 },
            { successes: 3, trials: 4, confidence: 0.99 },
        ]) {
            const frames = [...mod.run(input)];
            const meta = frames[frames.length - 1]!.meta;
            expect(Number(meta["lower"])).toBeLessThanOrEqual(input.successes / input.trials + 1e-9);
            expect(Number(meta["upper"])).toBeGreaterThanOrEqual(input.successes / input.trials - 1e-9);
            if (input.successes === 0) {
                expect(Number(meta["lower"])).toBe(0);
            }
            if (input.successes === input.trials) {
                expect(Number(meta["upper"])).toBe(1);
            }
        }
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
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
