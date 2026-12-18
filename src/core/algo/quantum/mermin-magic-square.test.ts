/**
 * mermin-magic-square.test.ts - Explicit four by four matrix algebra,
 * exhaustive sign assignments, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mermin-magic-square";
import type { VisualFrame } from "@/types";

type Complex = [number, number];
type Matrix = Complex[];

const add = (a: Complex, b: Complex): Complex => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Complex, b: Complex): Complex => [
    a[0] * b[0] - a[1] * b[1],
    a[0] * b[1] + a[1] * b[0],
];

function mul2(a: Matrix, b: Matrix): Matrix {
    const out: Matrix = [];
    for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
            let sum: Complex = [0, 0];
            for (let k = 0; k < 2; k += 1) {
                sum = add(sum, mul(a[i * 2 + k] as Complex, b[k * 2 + j] as Complex));
            }
            out.push(sum);
        }
    }
    return out;
}

function kron(a: Matrix, b: Matrix): Matrix {
    const out: Matrix = Array.from({ length: 16 }, () => [0, 0] as Complex);
    for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
            for (let k = 0; k < 2; k += 1) {
                for (let l = 0; l < 2; l += 1) {
                    out[(i * 2 + k) * 4 + (j * 2 + l)] = mul(
                        a[i * 2 + j] as Complex,
                        b[k * 2 + l] as Complex,
                    );
                }
            }
        }
    }
    return out;
}

function mul4(a: Matrix, b: Matrix): Matrix {
    const out: Matrix = Array.from({ length: 16 }, () => [0, 0] as Complex);
    for (let i = 0; i < 4; i += 1) {
        for (let j = 0; j < 4; j += 1) {
            let sum: Complex = [0, 0];
            for (let k = 0; k < 4; k += 1) {
                sum = add(sum, mul(a[i * 4 + k] as Complex, b[k * 4 + j] as Complex));
            }
            out[i * 4 + j] = sum;
        }
    }
    return out;
}

function equal(a: Matrix, b: Matrix): boolean {
    return a.every(
        (entry, index) =>
            Math.abs(entry[0] - (b[index]?.[0] ?? 0)) < 1e-9 &&
            Math.abs(entry[1] - (b[index]?.[1] ?? 0)) < 1e-9,
    );
}

/** If the matrix is a scalar multiple of the identity, return the scalar. */
function scalarOfIdentity(matrix: Matrix): Complex | null {
    for (let i = 0; i < 4; i += 1) {
        for (let j = 0; j < 4; j += 1) {
            const entry = matrix[i * 4 + j] as Complex;
            if (i === j) {
                if (Math.abs(entry[1]) > 1e-9) return null;
            } else if (Math.abs(entry[0]) > 1e-9 || Math.abs(entry[1]) > 1e-9) {
                return null;
            }
        }
    }
    const diagonal = matrix[0] as Complex;
    for (let i = 1; i < 4; i += 1) {
        if (Math.abs((matrix[i * 4 + i]?.[0] ?? 0) - diagonal[0]) > 1e-9) return null;
    }
    return diagonal;
}

const I: Matrix = [
    [1, 0],
    [0, 0],
    [0, 0],
    [1, 0],
];
const X: Matrix = [
    [0, 0],
    [1, 0],
    [1, 0],
    [0, 0],
];
const Y: Matrix = [
    [0, 0],
    [0, -1],
    [0, 1],
    [0, 0],
];
const Z: Matrix = [
    [1, 0],
    [0, 0],
    [0, 0],
    [-1, 0],
];
const PAULI: Record<string, Matrix> = { I, X, Y, Z };

describe("Mermin-Peres magic square", () => {
    it("has commuting line observables whose products are plus one, plus one, minus one", () => {
        const pairs: Array<[string, string]> = [
            ["X", "I"],
            ["I", "X"],
            ["X", "X"],
            ["I", "Y"],
            ["Y", "I"],
            ["Y", "Y"],
            ["X", "Y"],
            ["Y", "X"],
            ["Z", "Z"],
        ];
        const matrices = pairs.map(([left, right]) =>
            kron(PAULI[left] as Matrix, PAULI[right] as Matrix),
        );
        const at = (row: number, col: number): Matrix => matrices[row * 3 + col] as Matrix;
        for (let index = 0; index < 3; index += 1) {
            const rowCells = [at(index, 0), at(index, 1), at(index, 2)];
            const columnCells = [at(0, index), at(1, index), at(2, index)];
            for (const line of [rowCells, columnCells]) {
                for (let i = 0; i < 3; i += 1) {
                    for (let j = i + 1; j < 3; j += 1) {
                        expect(
                            equal(
                                mul4(line[i] as Matrix, line[j] as Matrix),
                                mul4(line[j] as Matrix, line[i] as Matrix),
                            ),
                        ).toBe(true);
                    }
                }
            }
            const rowProduct = mul4(
                mul4(rowCells[0] as Matrix, rowCells[1] as Matrix),
                rowCells[2] as Matrix,
            );
            expect(scalarOfIdentity(rowProduct)).toEqual([1, 0]);
            const columnProduct = mul4(
                mul4(columnCells[0] as Matrix, columnCells[1] as Matrix),
                columnCells[2] as Matrix,
            );
            expect(scalarOfIdentity(columnProduct)).toEqual(index === 2 ? [-1, 0] : [1, 0]);
        }
    });

    it("has no classical sign assignment matching all six lines", () => {
        let rowSatisfying = 0;
        let allSatisfying = 0;
        for (let mask = 0; mask < 512; mask += 1) {
            const value = (row: number, col: number): number =>
                (mask >> (row * 3 + col)) & 1 ? 1 : -1;
            const rows = [0, 1, 2].every(
                (row) => value(row, 0) * value(row, 1) * value(row, 2) === 1,
            );
            if (!rows) {
                continue;
            }
            rowSatisfying += 1;
            const columns = [1, 1, -1].every(
                (required, col) => value(0, col) * value(1, col) * value(2, col) === required,
            );
            if (columns) {
                allSatisfying += 1;
            }
        }
        expect(rowSatisfying).toBe(64);
        expect(allSatisfying).toBe(0);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        const seenLines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(9);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            seenLines.add(frame.codeLineNumber ?? -1);
        });
        expect(seenLines.size).toBe(mod.pseudocode?.length);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["satisfyingAll"]).toBe(0);
        expect(final?.["rowAssignments"]).toBe(64);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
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
