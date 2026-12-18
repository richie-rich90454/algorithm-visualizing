/**
 * concurrence.test.ts - Schmidt-coefficient oracle for pure states, known
 * Bell and Werner values, Jacobi eigenpair residuals, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { concurrenceOf, densityFrom, jacobiEigen, matMul, sqrtSymmetric } from "./concurrence";
import type { VisualFrame } from "@/types";

/** Schmidt-based concurrence of a pure two-qubit state. */
function schmidtConcurrence(amplitudes: number[]): number {
    const norm = Math.sqrt(amplitudes.reduce((sum, value) => sum + value * value, 0)) || 1;
    const [a, b, c, d] = amplitudes.map((value) => value / norm);
    // M M^T for M = [[a, b], [c, d]].
    const m11 = a! * a! + b! * b!;
    const m12 = a! * c! + b! * d!;
    const m22 = c! * c! + d! * d!;
    const trace = m11 + m22;
    const det = m11 * m22 - m12 * m12;
    const disc = Math.sqrt(Math.max(0, trace * trace - 4 * det));
    const first = Math.sqrt(Math.max(0, (trace + disc) / 2));
    const second = Math.sqrt(Math.max(0, (trace - disc) / 2));
    return 2 * first * second;
}

/** Werner state: p of a Bell state mixed with the maximally mixed state. */
function werner(p: number): number[][] {
    const bell = densityFrom([Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
    return bell.map((row, i) => row.map((value, j) => (1 - p) * (i === j ? 0.25 : 0) + p * value));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(16);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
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

describe("Concurrence", () => {
    it("matches the Schmidt oracle on random pure states", () => {
        const states = [
            [1, 0, 0, 0],
            [0, 0, 1, 0],
            [0.8, 0, 0, 0.6],
            [0.5, 0.5, 0.5, 0.5],
            [0.3, -0.4, 0.5, 0.7],
            [Math.SQRT1_2, 0, 0, -Math.SQRT1_2],
        ];
        for (const state of states) {
            const actual = concurrenceOf(densityFrom(state)).concurrence;
            expect(actual).toBeCloseTo(schmidtConcurrence(state), 6);
        }
    });

    it("gives the known Bell and Werner values", () => {
        expect(
            concurrenceOf(densityFrom([Math.SQRT1_2, 0, 0, Math.SQRT1_2])).concurrence,
        ).toBeCloseTo(1, 8);
        expect(concurrenceOf(densityFrom([1, 0, 0, 0])).concurrence).toBeCloseTo(0, 8);
        for (const p of [0, 0.25, 1 / 3, 0.5, 0.75, 1]) {
            const expected = Math.max(0, (3 * p - 1) / 2);
            expect(concurrenceOf(werner(p)).concurrence).toBeCloseTo(expected, 6);
        }
    });

    it("stays within zero and one and is invariant under local phases", () => {
        const state = [0.36, -0.48, 0.6, 0.52];
        const first = concurrenceOf(densityFrom(state)).concurrence;
        const local = [state[0]! * -1, state[1]! * -1, state[2]!, state[3]!];
        expect(concurrenceOf(densityFrom(local)).concurrence).toBeCloseTo(first, 6);
        expect(first).toBeGreaterThanOrEqual(0);
        expect(first).toBeLessThanOrEqual(1);
    });

    it("produces Jacobi eigenpairs with a small residual and an orthonormal basis", () => {
        const matrix = [
            [4, 1, 2, 0.5],
            [1, 3, -1, 0.25],
            [2, -1, 5, 1],
            [0.5, 0.25, 1, 2],
        ];
        const { values, vectors } = jacobiEigen(matrix);
        const trace = matrix.reduce((sum, row, i) => sum + (row[i] ?? 0), 0);
        expect(values.reduce((sum, value) => sum + value, 0)).toBeCloseTo(trace, 9);
        for (let i = 0; i < 4; i += 1) {
            const vector = vectors.map((row) => row[i] ?? 0);
            const applied = matrix.map((row) =>
                row.reduce((sum, value, j) => sum + value * vector[j]!, 0),
            );
            const residual = applied.map((value, j) => value - (values[i] ?? 0) * vector[j]!);
            expect(Math.sqrt(residual.reduce((sum, value) => sum + value * value, 0))).toBeLessThan(
                1e-8,
            );
        }
        const gram = matMul(
            vectors.map((row) => [...row]),
            vectors.map((_, i) => vectors.map((row) => row[i] ?? 0)),
        );
        gram.forEach((row, i) =>
            row.forEach((value, j) => expect(value).toBeCloseTo(i === j ? 1 : 0, 9)),
        );
    });

    it("takes a square root that squares back to the matrix", () => {
        const matrix = densityFrom([0.8, 0, 0, 0.6]);
        const root = sqrtSymmetric(matrix);
        const squared = matMul(root, root);
        squared.forEach((row, i) =>
            row.forEach((value, j) => expect(value).toBeCloseTo(matrix[i]?.[j] ?? 0, 9)),
        );
    });

    it("produces identical frames on every run", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("shows the true eigenvalues on the diagonal frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const diagonalFrame = frames.find((frame) =>
            frame.description.startsWith("B is diagonal"),
        )!;
        const shown = diagonalFrame.entities
            .filter((entity) => entity.metadata["diagonal"] === true)
            .map((entity) => Number(entity.value))
            .sort((a, b) => b - a);
        const eigenvalues = (diagonalFrame.meta["eigenvalues"] as number[]).sort((a, b) => b - a);
        shown.forEach((value, index) => expect(value).toBeCloseTo(eigenvalues[index]!, 12));
    });

    it("has well-formed frames and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last?.meta["done"]).toBe(true);
        expect(Number(last?.meta["concurrence"])).toBeCloseTo(0.96, 6);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
