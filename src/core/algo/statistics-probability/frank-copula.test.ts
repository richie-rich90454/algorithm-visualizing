/**
 * frank-copula.test.ts - Independent generator inversion, numeric density, and tau.
 */

import { describe, expect, it } from "vitest";
import mod, { frankCdf, frankPdf, kendallTau } from "./frank-copula";
import type { VisualFrame } from "@/types";

/** Generator psi(t) for the Frank family. */
function psi(t: number, theta: number): number {
    return -Math.log((Math.exp(-theta * t) - 1) / (Math.exp(-theta) - 1));
}

/** Inverse generator, obtained by solving the exponential equation directly. */
function psiInverse(s: number, theta: number): number {
    return -Math.log1p(Math.exp(-s) * (Math.exp(-theta) - 1)) / theta;
}

/** Independent CDF by composing the generator with its inverse. */
function referenceCdf(u: number, v: number, theta: number): number {
    if (Math.abs(theta) < 1e-12) {
        return u * v;
    }
    return psiInverse(psi(u, theta) + psi(v, theta), theta);
}

function simpsonWeights(n: number): number[] {
    const weights = new Array<number>(n + 1).fill(2);
    weights[0] = 1;
    weights[n] = 1;
    for (let i = 1; i < n; i += 2) {
        weights[i] = 4;
    }
    return weights;
}

/** Two-dimensional composite Simpson rule on the unit square. */
function integrate2d(f: (u: number, v: number) => number, n: number): number {
    const weights = simpsonWeights(n);
    const h = 1 / n;
    let sum = 0;
    for (let i = 0; i <= n; i += 1) {
        for (let j = 0; j <= n; j += 1) {
            sum += (weights[i] ?? 0) * (weights[j] ?? 0) * f(i * h, j * h);
        }
    }
    return (sum * h * h) / 9;
}

function checkFrames(frames: VisualFrame[], m: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(m * m * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Frank copula", () => {
    it("satisfies the uniform-margin identities", () => {
        for (const theta of [2, -2, 0]) {
            for (const u of [0, 0.25, 0.5, 0.75, 1]) {
                expect(frankCdf(u, 0, theta)).toBeCloseTo(0, 12);
                expect(frankCdf(0, u, theta)).toBeCloseTo(0, 12);
                expect(frankCdf(u, 1, theta)).toBeCloseTo(u, 12);
                expect(frankCdf(1, u, theta)).toBeCloseTo(u, 12);
            }
        }
    });

    it("matches generator inversion at every grid point", () => {
        for (const theta of [2, -1.5, 0.5]) {
            for (const u of [0.1, 0.35, 0.6, 0.85]) {
                for (const v of [0.2, 0.5, 0.9]) {
                    expect(frankCdf(u, v, theta)).toBeCloseTo(referenceCdf(u, v, theta), 11);
                }
            }
        }
    });

    it("has a density equal to the mixed derivative of the reference CDF", () => {
        const h = 1e-5;
        for (const theta of [2, -1.5]) {
            for (const u of [0.3, 0.5, 0.7]) {
                for (const v of [0.25, 0.5, 0.8]) {
                    const mixed =
                        (referenceCdf(u + h, v + h, theta) -
                            referenceCdf(u + h, v - h, theta) -
                            referenceCdf(u - h, v + h, theta) +
                            referenceCdf(u - h, v - h, theta)) /
                        (4 * h * h);
                    expect(frankPdf(u, v, theta)).toBeCloseTo(mixed, 4);
                }
            }
        }
    });

    it("normalizes the density and matches tau by integration", () => {
        for (const theta of [2, -1.5]) {
            const mass = integrate2d((u, v) => frankPdf(u, v, theta), 300);
            expect(mass).toBeCloseTo(1, 4);
            const tauNumeric =
                4 * integrate2d((u, v) => referenceCdf(u, v, theta) * frankPdf(u, v, theta), 300) - 1;
            expect(kendallTau(theta)).toBeCloseTo(tauNumeric, 3);
        }
        expect(kendallTau(0)).toBe(0);
    });

    it("emits well-formed frames that cover every pseudocode line and terminate", () => {
        const input = mod.defaultInput as { theta: number; points: number };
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
