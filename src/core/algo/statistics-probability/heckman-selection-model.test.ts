/**
 * heckman-selection-model.test.ts - Probit checked against a grid oracle and
 * OLS against an independent inverse, plus frame shape, determinism, and end.
 */

import { describe, expect, it } from "vitest";
import mod from "./heckman-selection-model";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

/** Numerical Recipes erfc approximation, different from the module's CDF. */
function erfc(x: number): number {
    const z = Math.abs(x);
    const t = 1 / (1 + 0.5 * z);
    const ans =
        t *
        Math.exp(
            -z * z -
                1.26551223 +
                t *
                    (1.00002368 +
                        t *
                            (0.37409196 +
                                t *
                                    (0.09678418 +
                                        t *
                                            (-0.18628806 +
                                                t *
                                                    (0.27886807 +
                                                        t *
                                                            (-1.13520398 +
                                                                t *
                                                                    (1.48851587 +
                                                                        t *
                                                                            (-0.82215223 +
                                                                                t * 0.17087277)))))))),
        );
    return x >= 0 ? ans : 2 - ans;
}

function normalCdf(x: number): number {
    return 0.5 * erfc(-x / Math.SQRT2);
}

function probitLogLik(gamma: number[], z: number[], d: number[]): number {
    let total = 0;
    for (let i = 0; i < z.length; i += 1) {
        const index = (gamma[0] ?? 0) + (gamma[1] ?? 0) * (z[i] ?? 0);
        const cdf = Math.min(Math.max(normalCdf(index), 1e-12), 1 - 1e-12);
        total += d[i] === 1 ? Math.log(cdf) : Math.log(1 - cdf);
    }
    return total;
}

/** Coarse-to-fine grid maximizer, independent of Newton's method. */
function gridProbit(z: number[], d: number[]): number[] {
    let center = [0, 0];
    let range = 2;
    for (let round = 0; round < 3; round += 1) {
        let best = -Infinity;
        let bestPoint = [...center];
        const grid = 40;
        for (let i = 0; i <= grid; i += 1) {
            for (let j = 0; j <= grid; j += 1) {
                const candidate = [
                    (center[0] ?? 0) - range + (2 * range * i) / grid,
                    (center[1] ?? 0) - range + (2 * range * j) / grid,
                ];
                const value = probitLogLik(candidate, z, d);
                if (value > best) {
                    best = value;
                    bestPoint = candidate;
                }
            }
        }
        center = bestPoint;
        range = range / 10;
    }
    return center;
}

/** Gauss-Jordan inverse for the independent OLS check. */
function inverse(matrix: Matrix): Matrix {
    const n = matrix.length;
    const a = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        [a[col], a[pivot]] = [a[pivot] ?? [], a[col] ?? []];
        const lead = a[col]?.[col] ?? 1;
        for (let k = 0; k < 2 * n; k += 1) {
            if (a[col]) {
                a[col][k] = (a[col]?.[k] ?? 0) / lead;
            }
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            for (let k = 0; k < 2 * n; k += 1) {
                if (a[row]) {
                    a[row][k] = (a[row]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
                }
            }
        }
    }
    return a.map((row) => row.slice(n));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Heckman Selection Model", () => {
    it("matches a grid oracle for the probit coefficients", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const data = frames[0]?.meta;
        const z = data?.["z"] as number[];
        const d = data?.["d"] as number[];
        const final = frames[frames.length - 1]?.meta;
        const gamma = final?.["gamma"] as number[];
        const expected = gridProbit(z, d);
        expect(gamma[0]).toBeCloseTo(expected[0] ?? 0, 2);
        expect(gamma[1]).toBeCloseTo(expected[1] ?? 0, 2);
        expect(probitLogLik(gamma, z, d)).toBeGreaterThan(probitLogLik(expected, z, d) - 1e-6);
    });

    it("solves the outcome regression independently", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const data = frames[0]?.meta;
        const z = data?.["z"] as number[];
        const x = data?.["x"] as number[];
        const d = data?.["d"] as number[];
        const y = data?.["y"] as number[];
        const final = frames[frames.length - 1]?.meta;
        const gamma = final?.["gamma"] as number[];
        const design: Matrix = [];
        const response: number[] = [];
        for (let i = 0; i < z.length; i += 1) {
            if (d[i] !== 1) {
                continue;
            }
            const index = (gamma[0] ?? 0) + (gamma[1] ?? 0) * (z[i] ?? 0);
            const cdf = Math.min(Math.max(normalCdf(index), 1e-12), 1 - 1e-12);
            const mills = Math.exp(-0.5 * index * index) / Math.sqrt(2 * Math.PI) / cdf;
            design.push([1, x[i] ?? 0, mills]);
            response.push(y[i] ?? 0);
        }
        const gram: Matrix = Array.from({ length: 3 }, (_, a) =>
            Array.from({ length: 3 }, (_, b) =>
                design.reduce((sum, row) => sum + (row[a] ?? 0) * (row[b] ?? 0), 0),
            ),
        );
        const rhs = Array.from({ length: 3 }, (_, a) =>
            design.reduce((sum, row, k) => sum + (row[a] ?? 0) * (response[k] ?? 0), 0),
        );
        const inv = inverse(gram);
        const ols = inv.map((row) => row.reduce((sum, value, j) => sum + value * (rhs[j] ?? 0), 0));
        const beta = final?.["beta"] as number[];
        expect(beta[0]).toBeCloseTo(ols[0] ?? 0, 5);
        expect(beta[1]).toBeCloseTo(ols[1] ?? 0, 5);
        expect(Number(final?.["betaLambda"])).toBeCloseTo(ols[2] ?? 0, 5);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
