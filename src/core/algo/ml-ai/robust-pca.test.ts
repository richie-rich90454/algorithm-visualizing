/**
 * robust-pca.test.ts - Decomposition recovery, sparsity, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./robust-pca";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function frobenius(matrix: Matrix): number {
    let sum = 0;
    for (const row of matrix) {
        for (const value of row) {
            sum += value * value;
        }
    }
    return Math.sqrt(sum);
}

/** Rank by Gaussian elimination, independent of the module's SVD. */
function rank(matrix: Matrix, tolerance = 1e-6): number {
    const a = matrix.map((row) => row.slice());
    const rows = a.length;
    const cols = a[0]?.length ?? 0;
    let rank = 0;
    for (let col = 0; col < cols && rank < rows; col += 1) {
        let pivot = rank;
        for (let row = rank + 1; row < rows; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < tolerance) {
            continue;
        }
        const swap = a[rank]!;
        a[rank] = a[pivot]!;
        a[pivot] = swap;
        for (let row = 0; row < rows; row += 1) {
            if (row === rank) {
                continue;
            }
            const factor = (a[row]?.[col] ?? 0) / (a[rank]?.[col] ?? 1);
            for (let c = col; c < cols; c += 1) {
                a[row]![c] = (a[row]?.[c] ?? 0) - factor * (a[rank]?.[c] ?? 0);
            }
        }
        rank += 1;
    }
    return rank;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Robust PCA", () => {
    it("recovers a low-rank plus sparse decomposition of the data", () => {
        const input = mod.defaultInput as { matrix: Matrix };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const lowRank = final?.["lowRank"] as Matrix;
        const sparse = final?.["sparse"] as Matrix;
        const rows = input.matrix.length;
        const residual = input.matrix.map((row, r) =>
            row.map((value, c) => value - (lowRank[r]?.[c] ?? 0) - (sparse[r]?.[c] ?? 0)),
        );
        expect(frobenius(residual) / frobenius(input.matrix)).toBeLessThan(0.05);
        expect(rank(lowRank)).toBeLessThan(rows);
        const large = sparse.flatMap((row, r) =>
            row.map((value, c) => ({ r, c, value })).filter((entry) => Math.abs(entry.value) > 5),
        );
        expect(large).toHaveLength(3);
        expect(large.map((entry) => `${entry.r}-${entry.c}`).sort()).toEqual(["1-4", "4-0", "5-3"]);
        expect(Number(final?.["rank"])).toBe(2);
    });

    it("keeps the sparse support bounded across the final frames", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const tail = frames.slice(-3);
        for (const frame of tail) {
            const sparse = frame.meta["sparse"] as number[][];
            const large = sparse.flat().filter((value) => Math.abs(value) > 5).length;
            expect(large).toBeLessThanOrEqual(3);
        }
    });

    it("is deterministic and terminates", () => {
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
