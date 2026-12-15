/**
 * rician-distribution.test.ts - Independent Bessel quadrature, Rayleigh limit, moments.
 */

import { describe, expect, it } from "vitest";
import mod, { besselI0, besselI1, ricianCdf, ricianMean, ricianPdf, ricianVariance } from "./rician-distribution";
import type { VisualFrame } from "@/types";

/** Independent I0 from its integral representation (1/pi) integral_0^pi exp(x cos t) dt. */
function referenceI0(x: number): number {
    const n = 2000;
    const h = Math.PI / n;
    let sum = 0;
    for (let i = 0; i <= n; i += 1) {
        const t = i * h;
        const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * Math.exp(x * Math.cos(t));
    }
    return ((h / 3) * sum) / Math.PI;
}

function referencePdf(x: number, nu: number, sigma: number): number {
    if (x < 0 || sigma <= 0) {
        return 0;
    }
    const s2 = sigma * sigma;
    return (x / s2) * Math.exp(-(x * x + nu * nu) / (2 * s2)) * referenceI0((x * nu) / s2);
}

/** Composite Simpson integration of an arbitrary function over [lo, hi]. */
function integrate(f: (x: number) => number, lo: number, hi: number, n = 4000): number {
    const h = (hi - lo) / n;
    let sum = f(lo) + f(hi);
    for (let i = 1; i < n; i += 1) {
        sum += (i % 2 === 1 ? 4 : 2) * f(lo + i * h);
    }
    return (h / 3) * sum;
}

function checkFrames(frames: VisualFrame[], m: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(m * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Rice distribution", () => {
    it("evaluates the modified Bessel functions at known points", () => {
        expect(besselI0(0)).toBe(1);
        expect(besselI1(0)).toBe(0);
        expect(besselI0(1)).toBeCloseTo(1.2660658778, 8);
        expect(besselI1(1)).toBeCloseTo(0.5651591039, 8);
        expect(besselI0(2)).toBeCloseTo(2.2795853023, 8);
        expect(besselI1(2)).toBeCloseTo(1.5906368546, 8);
        expect(besselI0(1.5)).toBeCloseTo(referenceI0(1.5), 5);
    });

    it("reduces exactly to Rayleigh when the noncentrality is zero", () => {
        const sigma = 1.3;
        for (const x of [0.1, 0.8, 1.5, 3, 6]) {
            const rayleighPdf = (x / (sigma * sigma)) * Math.exp(-(x * x) / (2 * sigma * sigma));
            const rayleighCdf = 1 - Math.exp(-(x * x) / (2 * sigma * sigma));
            expect(ricianPdf(x, 0, sigma)).toBeCloseTo(rayleighPdf, 10);
            expect(ricianCdf(x, 0, sigma)).toBeCloseTo(rayleighCdf, 8);
        }
    });

    it("matches independent quadrature for the CDF and moments", () => {
        const nu = 1;
        const sigma = 1;
        for (const x of [0.25, 0.75, 1.5, 2.5, 4]) {
            expect(ricianCdf(x, nu, sigma)).toBeCloseTo(integrate((t) => referencePdf(t, nu, sigma), 0, x), 4);
        }
        const upper = nu + 12 * sigma;
        expect(integrate((t) => referencePdf(t, nu, sigma), 0, upper)).toBeCloseTo(1, 5);
        const numericMean = integrate((t) => t * referencePdf(t, nu, sigma), 0, upper);
        const numericSecond = integrate((t) => t * t * referencePdf(t, nu, sigma), 0, upper);
        expect(ricianMean(nu, sigma)).toBeCloseTo(numericMean, 4);
        expect(ricianVariance(nu, sigma)).toBeCloseTo(numericSecond - numericMean * numericMean, 4);
    });

    it("emits well-formed frames that cover every pseudocode line and terminate", () => {
        const input = mod.defaultInput as { nu: number; sigma: number; points: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
            expect(lines.has(i)).toBe(true);
        }
        const first = frames.map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
