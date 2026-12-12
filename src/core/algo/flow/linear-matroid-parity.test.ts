/**
 * linear-matroid-parity.test.ts – Brute-force oracle and structural tests.
 */

import { describe, expect, it } from "vitest";
import matroidParity, { maxParitySize } from "./linear-matroid-parity";

const P = 1_000_000_007;

const MATRIX = [
    [1, 0, 0, 1, 1, 1],
    [0, 1, 1, 0, 1, 0],
    [1, 1, 0, 1, 0, 1],
];
const PAIRS = 3;

/** Exact rank over the prime field. */
function rankModP(columns: number[][]): number {
    const rows = columns[0]?.length ?? 0;
    const work = Array.from({ length: rows }, (_, r) => columns.map((column) => column[r] ?? 0));
    let rank = 0;
    for (let col = 0; col < work[0]?.length; col += 1) {
        let pivot = -1;
        for (let row = rank; row < rows; row += 1) {
            if (((work[row]![col]! % P) + P) % P !== 0) {
                pivot = row;
                break;
            }
        }
        if (pivot === -1) {
            continue;
        }
        [work[rank], work[pivot]] = [work[pivot]!, work[rank]!];
        const pivotValue = work[rank]![col]!;
        for (let row = rank + 1; row < rows; row += 1) {
            const factor = (((work[row]![col]! * modInverse(pivotValue)) % P) + P) % P;
            for (let c = 0; c < (work[0]?.length ?? 0); c += 1) {
                work[row]![c] = (((work[row]![c]! - factor * work[rank]![c]!) % P) + P) % P;
            }
        }
        rank += 1;
    }
    return rank;
}

function modInverse(value: number): number {
    let result = 1;
    let base = ((value % P) + P) % P;
    let exponent = P - 2;
    while (exponent > 0) {
        if (exponent & 1) {
            result = (result * base) % P;
        }
        base = (base * base) % P;
        exponent >>= 1;
    }
    return result;
}

function bruteForce(matrix: number[][], pairs: number): number {
    let best = 0;
    for (let mask = 0; mask < 1 << pairs; mask += 1) {
        const columns: number[][] = [];
        for (let k = 0; k < pairs; k += 1) {
            if ((mask >> k) & 1) {
                columns.push(matrix.map((row) => row[2 * k] ?? 0));
                columns.push(matrix.map((row) => row[2 * k + 1] ?? 0));
            }
        }
        const size = columns.length / 2;
        if (size <= best) {
            continue;
        }
        if (rankModP(columns) === columns.length) {
            best = size;
        }
    }
    return best;
}

describe("Linear Matroid Parity", () => {
    it("matches the brute-force oracle across several random seeds", () => {
        const expected = bruteForce(MATRIX, PAIRS);
        for (const seed of [1, 2, 3, 7, 11, 12345]) {
            expect(maxParitySize(MATRIX, PAIRS, seed).nu).toBe(expected);
        }
    });

    it("builds a skew-symmetric matrix with even rank", () => {
        const result = maxParitySize(MATRIX, PAIRS, 99);
        for (let i = 0; i < result.y.length; i += 1) {
            expect(result.y[i]![i]).toBe(0);
            for (let j = 0; j < result.y.length; j += 1) {
                expect(result.y[i]![j]).toBe(((P - result.y[j]![i]!) % P + P) % P);
            }
        }
        expect(result.rank % 2).toBe(0);
        expect(result.nu).toBeLessThanOrEqual(PAIRS);
    });

    it("handles zero pairs", () => {
        const result = maxParitySize(MATRIX, 0, 5);
        expect(result.nu).toBe(0);
        expect(result.rank).toBe(0);
    });

    it("yields well-formed frames and terminates", () => {
        const generator = matroidParity.run(matroidParity.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(frames);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("matrix");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(matroidParity.pseudocode?.length ?? 0);
            expect(frame.meta.nu).toBeDefined();
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("is deterministic for the same seed", () => {
        const first = [...matroidParity.run(matroidParity.defaultInput)];
        const second = [...matroidParity.run(matroidParity.defaultInput)];
        expect(second).toEqual(first);
    });
});
