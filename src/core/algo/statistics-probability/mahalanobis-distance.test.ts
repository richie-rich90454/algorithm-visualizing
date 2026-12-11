/**
 * mahalanobis-distance.test.ts - Independent covariance and linear-solve
 * oracle, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mahalanobis-distance";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    query: number[];
    ridge: number;
}

function covariance(points: number[][], ridge: number): number[][] {
    const d = points[0]!.length;
    const mean = Array.from({ length: d }, (_v, i) =>
        points.reduce((acc, point) => acc + point[i]!, 0) / points.length,
    );
    const matrix = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    for (const point of points) {
        for (let i = 0; i < d; i += 1) {
            for (let j = 0; j < d; j += 1) {
                matrix[i]![j] += (point[i]! - mean[i]!) * (point[j]! - mean[j]!);
            }
        }
    }
    const denominator = points.length > 1 ? points.length - 1 : 1;
    for (let i = 0; i < d; i += 1) {
        for (let j = 0; j < d; j += 1) {
            matrix[i]![j] /= denominator;
        }
        matrix[i]![i] += ridge;
    }
    return matrix;
}

/** Gaussian elimination with partial pivoting, independent of the module. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = matrix.length;
    const a = matrix.map((row) => row.slice());
    const b = rhs.slice();
    for (let k = 0; k < n; k += 1) {
        let pivot = k;
        for (let r = k + 1; r < n; r += 1) {
            if (Math.abs(a[r]![k]!) > Math.abs(a[pivot]![k]!)) {
                pivot = r;
            }
        }
        [a[k], a[pivot]] = [a[pivot]!, a[k]!];
        [b[k], b[pivot]] = [b[pivot]!, b[k]!];
        for (let r = k + 1; r < n; r += 1) {
            const factor = a[r]![k]! / a[k]![k]!;
            for (let c = k; c < n; c += 1) {
                a[r]![c] = a[r]![c]! - factor * a[k]![c]!;
            }
            b[r] = b[r]! - factor * b[k]!;
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let r = n - 1; r >= 0; r -= 1) {
        let sum = b[r]!;
        for (let c = r + 1; c < n; c += 1) {
            sum -= a[r]![c]! * x[c]!;
        }
        x[r] = sum / a[r]![r]!;
    }
    return x;
}

function oracle(input: Input): number {
    const d = input.points[0]!.length;
    const mean = Array.from({ length: d }, (_v, i) =>
        input.points.reduce((acc, point) => acc + point[i]!, 0) / input.points.length,
    );
    const difference = input.query.map((value, i) => value - mean[i]!);
    const transformed = solve(covariance(input.points, input.ridge), difference);
    const squared = difference.reduce((acc, value, i) => acc + value * transformed[i]!, 0);
    return Math.sqrt(Math.max(0, squared));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
}

describe("Mahalanobis distance", () => {
    it("matches an independent covariance and linear-solve oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["distance"])).toBeCloseTo(oracle(input), 6);
    });

    it("agrees with Cramer's rule for a two-dimensional inverse", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        const inverse = final["inverse"] as number[][];
        const s = covariance(input.points, input.ridge);
        const determinant = s[0]![0]! * s[1]![1]! - s[0]![1]! * s[1]![0]!;
        expect(inverse[0]![0]!).toBeCloseTo(s[1]![1]! / determinant, 5);
        expect(inverse[0]![1]!).toBeCloseTo(-s[0]![1]! / determinant, 5);
        expect(inverse[1]![0]!).toBeCloseTo(-s[1]![0]! / determinant, 5);
        expect(inverse[1]![1]!).toBeCloseTo(s[0]![0]! / determinant, 5);
    });

    it("returns zero for a query at the mean", () => {
        const input = mod.defaultInput as Input;
        const mean = [0, 1].map(
            (i) => input.points.reduce((acc, point) => acc + point[i]!, 0) / input.points.length,
        );
        const frames = [...mod.run({ ...input, query: mean })];
        expect(Number(frames[frames.length - 1]!.meta["distance"])).toBeCloseTo(0, 5);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
