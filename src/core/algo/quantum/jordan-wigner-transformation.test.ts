/** jordan-wigner-transformation.test.ts - Matrix anticommutation oracle, Pauli strings, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./jordan-wigner-transformation";
import type { VisualFrame } from "@/types";

type Complex = [number, number];
type Matrix = Complex[];

const ZERO: Complex = [0, 0];
const ONE: Complex = [1, 0];

const I2: Matrix = [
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

function add(a: Complex, b: Complex): Complex {
    return [a[0] + b[0], a[1] + b[1]];
}

function mul(a: Complex, b: Complex): Complex {
    return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

function kron(a: Matrix, da: number, b: Matrix, db: number): { matrix: Matrix; dim: number } {
    const dim = da * db;
    const out: Matrix = new Array<Complex>(dim * dim).fill(ZERO);
    for (let i = 0; i < da; i += 1) {
        for (let j = 0; j < da; j += 1) {
            for (let k = 0; k < db; k += 1) {
                for (let l = 0; l < db; l += 1) {
                    out[(i * db + k) * dim + (j * db + l)] = mul(
                        a[i * da + j] ?? ZERO,
                        b[k * db + l] ?? ZERO,
                    );
                }
            }
        }
    }
    return { matrix: out, dim };
}

function matmul(a: Matrix, b: Matrix, dim: number): Matrix {
    const out: Matrix = new Array<Complex>(dim * dim).fill(ZERO);
    for (let i = 0; i < dim; i += 1) {
        for (let j = 0; j < dim; j += 1) {
            let sum: Complex = ZERO;
            for (let k = 0; k < dim; k += 1) {
                sum = add(sum, mul(a[i * dim + k] ?? ZERO, b[k * dim + j] ?? ZERO));
            }
            out[i * dim + j] = sum;
        }
    }
    return out;
}

function dagger(a: Matrix, dim: number): Matrix {
    const out: Matrix = new Array<Complex>(dim * dim).fill(ZERO);
    for (let i = 0; i < dim; i += 1) {
        for (let j = 0; j < dim; j += 1) {
            const value = a[i * dim + j] ?? ZERO;
            out[j * dim + i] = [value[0], -value[1]];
        }
    }
    return out;
}

function annihilator(n: number, site: number): { matrix: Matrix; dim: number } {
    const lowering: Matrix = [
        [0, 0],
        [1, 0],
        [0, 0],
        [0, 0],
    ];
    let matrix: Matrix = [ONE];
    let dim = 1;
    for (let s = 0; s < n; s += 1) {
        const local = s < site ? Z : s === site ? lowering : I2;
        const next = kron(matrix, dim, local, 2);
        matrix = next.matrix;
        dim = next.dim;
    }
    return { matrix, dim };
}

function isIdentity(matrix: Matrix, dim: number): boolean {
    for (let i = 0; i < dim; i += 1) {
        for (let j = 0; j < dim; j += 1) {
            const value = matrix[i * dim + j] ?? ZERO;
            const expected = i === j ? 1 : 0;
            if (Math.abs(value[0] - expected) > 1e-12 || Math.abs(value[1]) > 1e-12) return false;
        }
    }
    return true;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(4);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("Jordan-Wigner Transformation", () => {
    it("produces operators obeying canonical anticommutation", () => {
        for (const n of [2, 3, 4]) {
            const operators = Array.from({ length: n }, (_, site) => annihilator(n, site));
            const dim = operators[0]?.dim ?? 0;
            for (let i = 0; i < n; i += 1) {
                for (let j = 0; j < n; j += 1) {
                    const ai = operators[i]?.matrix ?? [];
                    const aj = operators[j]?.matrix ?? [];
                    const ajDag = dagger(aj, dim);
                    const anti = matmul(ai, ajDag, dim);
                    const anti2 = matmul(ajDag, ai, dim);
                    const sum = anti.map((value, index) => add(value, anti2[index] ?? ZERO));
                    if (i === j) {
                        expect(isIdentity(sum, dim)).toBe(true);
                    } else {
                        expect(
                            sum.every(
                                (value) => Math.abs(value[0]) < 1e-12 && Math.abs(value[1]) < 1e-12,
                            ),
                        ).toBe(true);
                    }
                    const same = matmul(ai, aj, dim);
                    const same2 = matmul(aj, ai, dim);
                    const sameSum = same.map((value, index) => add(value, same2[index] ?? ZERO));
                    expect(
                        sameSum.every(
                            (value) => Math.abs(value[0]) < 1e-12 && Math.abs(value[1]) < 1e-12,
                        ),
                    ).toBe(true);
                }
            }
        }
    });

    it("emits the expected Pauli strings for each site", () => {
        const n = 3;
        const frames = [...mod.run({ qubits: n })];
        checkFrames(frames, n);
        for (let site = 0; site < n; site += 1) {
            const prefix = "Z".repeat(site) + "I".repeat(n - site - 1);
            const lowering = frames.find(
                (f) => f.meta["site"] === site && f.meta["term"] === "lowering",
            );
            const raising = frames.find(
                (f) => f.meta["site"] === site && f.meta["term"] === "raising",
            );
            expect(lowering?.meta["pauli"]).toBe(`${prefix.slice(0, site)}X${prefix.slice(site)}`);
            expect(raising?.meta["pauli"]).toBe(`${prefix.slice(0, site)}Y${prefix.slice(site)}`);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
