/**
 * newey-west-hac.test.ts - Full-matrix sandwich oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./newey-west-hac";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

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
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Newey-West HAC Standard Errors", () => {
    it("matches the full-matrix sandwich oracle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const data = frames[0]?.meta;
        const x = data?.["x"] as number[];
        const y = data?.["y"] as number[];
        const n = x.length;
        const design = x.map((value) => [1, value]);
        const gram: Matrix = [
            [n, x.reduce((sum, value) => sum + value, 0)],
            [
                x.reduce((sum, value) => sum + value, 0),
                x.reduce((sum, value) => sum + value * value, 0),
            ],
        ];
        const rhs = [
            y.reduce((sum, value) => sum + value, 0),
            x.reduce((sum, value, t) => sum + value * (y[t] ?? 0), 0),
        ];
        const gramInverse = inverse(gram);
        const beta = gramInverse.map((row) => row.reduce((sum, value, j) => sum + value * (rhs[j] ?? 0), 0));
        const residuals = y.map(
            (value, t) => value - design[t]!.reduce((sum, xv, j) => sum + xv * (beta[j] ?? 0), 0),
        );
        const lags = 3;
        const meat: Matrix = [
            [0, 0],
            [0, 0],
        ];
        for (let t = 0; t < n; t += 1) {
            for (let s = 0; s < n; s += 1) {
                const lag = Math.abs(t - s);
                const weight = lag <= lags ? 1 - lag / (lags + 1) : 0;
                const value = weight * (residuals[t] ?? 0) * (residuals[s] ?? 0);
                for (let a = 0; a < 2; a += 1) {
                    for (let b = 0; b < 2; b += 1) {
                        const row = meat[a];
                        if (row) {
                            row[b] = (row[b] ?? 0) + value * (design[t]?.[a] ?? 0) * (design[s]?.[b] ?? 0);
                        }
                    }
                }
            }
        }
        const intermediate = gramInverse.map((row) =>
            row.map((_, b) => row.reduce((sum, value, a) => sum + value * (meat[a]?.[b] ?? 0), 0)),
        );
        const sandwich = intermediate.map((row) =>
            row.map((_, b) => row.reduce((sum, value, a) => sum + value * (gramInverse[a]?.[b] ?? 0), 0)),
        );
        const hac = sandwich.map((row, i) => Math.sqrt(Math.max(row[i] ?? 0, 0)));
        const rss = residuals.reduce((sum, value) => sum + value * value, 0);
        const sigma2 = rss / (n - 2);
        const ols = [Math.sqrt(sigma2 * (gramInverse[0]?.[0] ?? 0)), Math.sqrt(sigma2 * (gramInverse[1]?.[1] ?? 0))];
        const final = frames[frames.length - 1]?.meta;
        const reportedHac = final?.["hac"] as number[];
        const reportedOls = final?.["ols"] as number[];
        for (let i = 0; i < 2; i += 1) {
            expect(reportedHac[i]).toBeCloseTo(hac[i] ?? 0, 10);
            expect(reportedOls[i]).toBeCloseTo(ols[i] ?? 0, 10);
        }
    });

    it("widens the interval when errors are positively autocorrelated", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const hac = final?.["hac"] as number[];
        const ols = final?.["ols"] as number[];
        expect((hac[1] ?? 0) > (ols[1] ?? 0)).toBe(true);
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
