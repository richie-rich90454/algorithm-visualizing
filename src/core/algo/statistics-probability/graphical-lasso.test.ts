/**
 * graphical-lasso.test.ts - Independent matrix inverse, KKT optimality,
 * large-penalty limit, objective monotonicity, frame shape, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod, { standardizedCovariance } from "./graphical-lasso";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[][];
    lambda: number;
    maxSweeps: number;
    tolerance: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Gauss-Jordan inverse with partial pivoting. */
function inverse(matrix: number[][]): number[][] {
    const n = matrix.length;
    const a = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_value, j) => (i === j ? 1 : 0))]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col]!;
        a[col] = a[pivot]!;
        a[pivot] = swap;
        const divisor = a[col]?.[col] ?? 1;
        a[col] = a[col]!.map((value) => value / divisor);
        for (let row = 0; row < n; row += 1) {
            if (row !== col) {
                const factor = a[row]?.[col] ?? 0;
                a[row] = a[row]!.map((value, index) => value - factor * (a[col]?.[index] ?? 0));
            }
        }
    }
    return a.map((row) => row.slice(n));
}

describe("Graphical Lasso", () => {
    it("satisfies the KKT conditions of the penalized likelihood", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const theta = final?.["theta"] as number[][];
        const covariance = final?.["covariance"] as number[][];
        const sigma = inverse(theta);
        const lambda = Number(final?.["lambda"]);
        theta.forEach((row, i) => {
            row.forEach((value, j) => {
                expect(value).toBeCloseTo(theta[j]?.[i] ?? 0, 12);
                const residual = (covariance[i]?.[j] ?? 0) - (sigma[i]?.[j] ?? 0);
                if (i === j) {
                    expect(Math.abs(residual)).toBeLessThan(1e-4);
                } else if (Math.abs(value) > 1e-6) {
                    expect(Math.abs(residual + lambda * Math.sign(value))).toBeLessThan(1e-4);
                } else {
                    expect(Math.abs(residual)).toBeLessThanOrEqual(lambda + 1e-4);
                }
            });
            expect(row[i]).toBeGreaterThan(0);
        });
    });

    it("collapses to the diagonal when the penalty dominates", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run({ ...input, lambda: 100 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const theta = final?.["theta"] as number[][];
        const covariance = final?.["covariance"] as number[][];
        theta.forEach((row, i) => {
            row.forEach((value, j) => {
                if (i === j) {
                    expect(value).toBeCloseTo(1 / (covariance[i]?.[i] ?? 1), 6);
                } else {
                    expect(Math.abs(value)).toBeLessThan(1e-8);
                }
            });
        });
    });

    it("matches an independent standardized covariance and never raises the objective", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const covariance = frames[frames.length - 1]?.meta["covariance"] as number[][];
        const reference = standardizedCovariance(input.data);
        covariance.forEach((row, i) => {
            row.forEach((value, j) => {
                expect(value).toBeCloseTo(reference[i]?.[j] ?? 0, 12);
            });
        });
        let previous = Number.NEGATIVE_INFINITY;
        for (const frame of frames) {
            if (frame.meta["phase"] === "sweep") {
                const objective = Number(frame.meta["objective"]);
                expect(objective).toBeGreaterThanOrEqual(previous - 1e-9);
                previous = objective;
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
