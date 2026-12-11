/**
 * partial-correlation.test.ts - Precision-matrix oracle and frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./partial-correlation";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function correlation(a: number[], b: number[]): number {
    const mean = (values: number[]): number =>
        values.reduce((sum, value) => sum + value, 0) / values.length;
    const ma = mean(a);
    const mb = mean(b);
    let num = 0;
    let da = 0;
    let db = 0;
    for (let i = 0; i < a.length; i += 1) {
        const xa = (a[i] ?? 0) - ma;
        const xb = (b[i] ?? 0) - mb;
        num += xa * xb;
        da += xa * xa;
        db += xb * xb;
    }
    return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
}

/** Invert a square matrix by Gauss-Jordan elimination. */
function invert(matrix: Matrix): Matrix {
    const n = matrix.length;
    const work = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(work[row]?.[col] ?? 0) > Math.abs(work[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const tmp = work[col];
        work[col] = work[pivot] ?? [];
        work[pivot] = tmp ?? [];
        const pivotRow = work[col] ?? [];
        const pivotValue = pivotRow[col] ?? 0;
        for (let k = 0; k < 2 * n; k += 1) {
            pivotRow[k] = (pivotRow[k] ?? 0) / pivotValue;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const target = work[row] ?? [];
            const factor = target[col] ?? 0;
            for (let k = 0; k < 2 * n; k += 1) {
                target[k] = (target[k] ?? 0) - factor * (pivotRow[k] ?? 0);
            }
        }
    }
    return work.map((row) => row.slice(n));
}

/** Partial correlation of columns 0 and 1 given the rest via the precision matrix. */
function precisionOracle(rows: Matrix): { raw: number; partial: number } {
    const width = rows[0]?.length ?? 0;
    const columns = Array.from({ length: width }, (_, c) => rows.map((row) => row[c] ?? 0));
    const R: Matrix = columns.map((a) => columns.map((b) => correlation(a, b)));
    const inv = invert(R);
    const raw = R[0]?.[1] ?? 0;
    const partial = -(inv[0]?.[1] ?? 0) / Math.sqrt((inv[0]?.[0] ?? 1) * (inv[1]?.[1] ?? 1));
    return { raw, partial };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.codeLineNumber === "number") {
            seenLines.add(frame.codeLineNumber);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("Partial Correlation", () => {
    it("matches the precision-matrix formula", () => {
        const input = mod.defaultInput as { rows: Matrix };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const oracle = precisionOracle(input.rows);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(Number(finalMeta?.["raw"])).toBeCloseTo(oracle.raw, 8);
        expect(Number(finalMeta?.["partial"])).toBeCloseTo(oracle.partial, 8);
    });

    it("reduces to the raw correlation without controls", () => {
        const rows: Matrix = [
            [1, 2],
            [2, 4],
            [3, 5],
            [5, 9],
            [8, 12],
        ];
        const frames = [...mod.run({ rows })];
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(Number(finalMeta?.["partial"])).toBeCloseTo(Number(finalMeta?.["raw"]), 10);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
