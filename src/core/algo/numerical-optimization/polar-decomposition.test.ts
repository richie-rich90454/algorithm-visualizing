/**
 * polar-decomposition.test.ts - Closed-form 2 by 2 oracle, orthogonality and
 * positive semi-definiteness properties, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./polar-decomposition";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function fromFlat(values: number[], n: number): Matrix {
    return Array.from({ length: n }, (_, i) => values.slice(i * n, i * n + n));
}

function transpose(A: Matrix): Matrix {
    return A.map((row, i) => row.map((_, j) => A[j]?.[i] ?? 0));
}

function multiply(A: Matrix, B: Matrix): Matrix {
    const m = B[0]?.length ?? 0;
    return A.map((row) =>
        Array.from({ length: m }, (_, j) =>
            row.reduce((sum, value, k) => sum + value * (B[k]?.[j] ?? 0), 0),
        ),
    );
}

function maxDifference(A: Matrix, B: Matrix): number {
    let worst = 0;
    A.forEach((row, i) =>
        row.forEach((value, j) => {
            worst = Math.max(worst, Math.abs(value - (B[i]?.[j] ?? 0)));
        }),
    );
    return worst;
}

/** Closed-form square root of a 2 by 2 symmetric positive definite matrix. */
function sqrt2x2(M: Matrix): Matrix {
    const a = M[0]?.[0] ?? 0;
    const b = M[0]?.[1] ?? 0;
    const c = M[1]?.[1] ?? 0;
    const det = a * c - b * b;
    const root = Math.sqrt(Math.max(0, det));
    const scale = Math.sqrt(a + c + 2 * root);
    return [
        [(a + root) / scale, b / scale],
        [b / scale, (c + root) / scale],
    ];
}

function inverse2x2(A: Matrix): Matrix {
    const det = (A[0]?.[0] ?? 0) * (A[1]?.[1] ?? 0) - (A[0]?.[1] ?? 0) * (A[1]?.[0] ?? 0);
    return [
        [(A[1]?.[1] ?? 0) / det, -(A[0]?.[1] ?? 0) / det],
        [-(A[1]?.[0] ?? 0) / det, (A[0]?.[0] ?? 0) / det],
    ];
}

/** All principal minors of a symmetric 3 by 3 matrix are nonnegative iff PSD. */
function isPSD3(H: Matrix): boolean {
    for (let i = 0; i < 3; i += 1) if ((H[i]?.[i] ?? 0) < -1e-8) return false;
    for (let i = 0; i < 3; i += 1) {
        for (let j = i + 1; j < 3; j += 1) {
            const minor = (H[i]?.[i] ?? 0) * (H[j]?.[j] ?? 0) - (H[i]?.[j] ?? 0) * (H[j]?.[i] ?? 0);
            if (minor < -1e-8) return false;
        }
    }
    const det =
        (H[0]?.[0] ?? 0) *
            ((H[1]?.[1] ?? 0) * (H[2]?.[2] ?? 0) - (H[1]?.[2] ?? 0) * (H[2]?.[1] ?? 0)) -
        (H[0]?.[1] ?? 0) *
            ((H[1]?.[0] ?? 0) * (H[2]?.[2] ?? 0) - (H[1]?.[2] ?? 0) * (H[2]?.[0] ?? 0)) +
        (H[0]?.[2] ?? 0) *
            ((H[1]?.[0] ?? 0) * (H[2]?.[1] ?? 0) - (H[1]?.[1] ?? 0) * (H[2]?.[0] ?? 0));
    return det >= -1e-8;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["n"]).toBe(n);
        expect(frame.entities).toHaveLength(2 * n * n);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Polar decomposition", () => {
    it("matches the closed-form 2 by 2 factor", () => {
        const cases: Matrix[] = [
            [
                [4, 2],
                [1, 3],
            ],
            [
                [2, -1],
                [1, 2],
            ],
            [
                [1, 2],
                [3, 4],
            ],
            [
                [3, 0],
                [0, 2],
            ],
        ];
        for (const matrix of cases) {
            const frames = [...mod.run({ matrix })];
            checkFrames(frames, 2);
            const final = frames[frames.length - 1]!.meta;
            const U = fromFlat((final["u"] as number[]).map(Number), 2);
            const H = fromFlat((final["h"] as number[]).map(Number), 2);
            const M = multiply(transpose(matrix), matrix);
            const expectedH = sqrt2x2(M);
            const expectedU = multiply(matrix, inverse2x2(expectedH));
            expect(maxDifference(H, expectedH)).toBeLessThan(1e-7);
            expect(maxDifference(U, expectedU)).toBeLessThan(1e-7);
            expect(maxDifference(multiply(U, H), matrix)).toBeLessThan(1e-7);
        }
    });

    it("produces an orthogonal factor and a symmetric PSD factor for 3 by 3", () => {
        const cases: Matrix[] = [
            [
                [2, 1, 0],
                [1, 3, 1],
                [0, 1, 2],
            ],
            [
                [1, 2, 3],
                [0, 1, 4],
                [5, 6, 0],
            ],
            [
                [0, -1, 0],
                [1, 0, 0],
                [0, 0, 2],
            ],
        ];
        for (const matrix of cases) {
            const frames = [...mod.run({ matrix })];
            checkFrames(frames, 3);
            const final = frames[frames.length - 1]!.meta;
            expect(final["converged"]).toBe(true);
            const U = fromFlat((final["u"] as number[]).map(Number), 3);
            const H = fromFlat((final["h"] as number[]).map(Number), 3);
            const identity = multiply(U, transpose(U));
            for (let i = 0; i < 3; i += 1) {
                for (let j = 0; j < 3; j += 1) {
                    expect(identity[i]?.[j]).toBeCloseTo(i === j ? 1 : 0, 8);
                }
            }
            expect(maxDifference(H, transpose(H))).toBeLessThan(1e-8);
            expect(maxDifference(multiply(U, H), matrix)).toBeLessThan(1e-7);
            expect(maxDifference(multiply(H, H), multiply(transpose(matrix), matrix))).toBeLessThan(
                1e-7,
            );
            expect(isPSD3(H)).toBe(true);
        }
    });

    it("leaves an orthogonal matrix fixed", () => {
        const frames = [
            ...mod.run({
                matrix: [
                    [0, -1],
                    [1, 0],
                ],
            }),
        ];
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["change"])).toBeLessThan(1e-10);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
