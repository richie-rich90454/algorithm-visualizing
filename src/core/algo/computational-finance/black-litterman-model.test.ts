/**
 * black-litterman-model.test.ts - Cramer's-rule oracle for the matrix algebra,
 * no-view collapse to the market portfolio, view direction, symmetry,
 * normalization, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./black-litterman-model";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

interface Input {
    covariance: Matrix;
    marketWeights: number[];
    riskAversion: number;
    tau: number;
    P: Matrix;
    Q: number[];
    omega: Matrix;
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent determinant by Laplace expansion. */
function det(matrix: Matrix): number {
    if (matrix.length === 0) return 1;
    if (matrix.length === 1) return matrix[0]![0]!;
    let sum = 0;
    for (let column = 0; column < matrix.length; column += 1) {
        const minor = matrix.slice(1).map((row) => row.filter((_, index) => index !== column));
        sum += (column % 2 === 0 ? 1 : -1) * (matrix[0]![column] ?? 0) * det(minor);
    }
    return sum;
}

/** Independent inverse by Cramer's rule, one linear system per column. */
function inverse(matrix: Matrix): Matrix {
    const d = det(matrix);
    const n = matrix.length;
    const columns = Array.from({ length: n }, (_, column) => {
        const rhs = Array.from({ length: n }, (_, row) => (row === column ? 1 : 0));
        return rhs.map((_, target) => {
            const replaced = matrix.map((row, i) =>
                row.map((value, j) => (j === target ? (rhs[i] ?? 0) : value)),
            );
            return det(replaced) / d;
        });
    });
    return Array.from({ length: n }, (_, i) => columns.map((column) => column[i] ?? 0));
}

function transpose(matrix: Matrix): Matrix {
    return (matrix[0] ?? []).map((_, j) => matrix.map((row) => row[j] ?? 0));
}

function mul(a: Matrix, b: Matrix): Matrix {
    return a.map((row) =>
        (b[0] ?? []).map((_, j) =>
            row.reduce((sum, value, k) => sum + value * (b[k]?.[j] ?? 0), 0),
        ),
    );
}

function mv(a: Matrix, v: number[]): number[] {
    return a.map((row) => row.reduce((sum, value, k) => sum + value * (v[k] ?? 0), 0));
}

function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}

function scale(a: Matrix, factor: number): Matrix {
    return a.map((row) => row.map((value) => value * factor));
}

function oracle(task: Input): { prior: number[]; posterior: number[]; weights: number[] } {
    const n = task.covariance.length;
    const total = task.marketWeights.reduce((sum, value) => sum + value, 0);
    const w = task.marketWeights.map((value) => value / total);
    const prior = mv(scale(task.covariance, task.riskAversion), w);
    const tauInv = inverse(scale(task.covariance, task.tau));
    const pt = transpose(task.P);
    const omegaInv = inverse(task.omega);
    const A = add(tauInv, mul(mul(pt, omegaInv), task.P));
    const ptOmega = mul(pt, omegaInv);
    const b = mv(tauInv, prior).map(
        (value, index) =>
            value + ptOmega[index]!.reduce((sum, entry, j) => sum + entry * (task.Q[j] ?? 0), 0),
    );
    const posterior = mv(inverse(A), b);
    const sigmaBL = add(task.covariance, inverse(A));
    const raw = mv(inverse(sigmaBL), posterior);
    const sum = raw.reduce((acc, value) => acc + value, 0);
    return { prior, posterior, weights: raw.map((value) => value / sum) };
}

describe("Black-Litterman model", () => {
    it("matches the Cramer's-rule oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        (last.meta["prior"] as number[]).forEach((value, index) =>
            expect(value).toBeCloseTo(expected.prior[index]!, 5),
        );
        (last.meta["posterior"] as number[]).forEach((value, index) =>
            expect(value).toBeCloseTo(expected.posterior[index]!, 5),
        );
        (last.meta["weights"] as number[]).forEach((value, index) =>
            expect(value).toBeCloseTo(expected.weights[index]!, 5),
        );
    });

    it("collapses to the market portfolio with no views", () => {
        const noViews = {
            ...input,
            P: [[0, 0, 0]],
            Q: [0],
            omega: [[1]],
        };
        const last = collect(noViews).at(-1)!;
        const prior = last.meta["prior"] as number[];
        const posterior = last.meta["posterior"] as number[];
        const weights = last.meta["weights"] as number[];
        posterior.forEach((value, index) => expect(value).toBeCloseTo(prior[index]!, 5));
        const total = input.marketWeights.reduce((sum, value) => sum + value, 0);
        weights.forEach((value, index) =>
            expect(value).toBeCloseTo(input.marketWeights[index]! / total, 5),
        );
    });

    it("moves the posterior toward a strong view", () => {
        const strongView = {
            ...input,
            P: [[1, 0, 0]],
            Q: [0.2],
            omega: [[1e-6]],
        };
        const last = collect(strongView).at(-1)!;
        const prior = last.meta["prior"] as number[];
        const posterior = last.meta["posterior"] as number[];
        expect(posterior[0]!).toBeGreaterThan(prior[0]!);
        expect(posterior[0]!).toBeCloseTo(0.2, 2);
    });

    it("keeps weights normalized and the posterior covariance symmetric", () => {
        const last = collect().at(-1)!;
        const weights = last.meta["weights"] as number[];
        expect(weights.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5);
        const covariance = last.meta["posteriorCovariance"] as Matrix;
        covariance.forEach((row, i) =>
            row.forEach((value, j) => expect(value).toBeCloseTo(covariance[j]![i]!, 5)),
        );
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(3 * input.covariance.length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
