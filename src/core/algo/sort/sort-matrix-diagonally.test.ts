/**
 * sort-matrix-diagonally.test.ts - Companion test.
 *
 * The oracle groups cells by row - column with plain loops, sorts each group,
 * and writes the values back. It does not reuse the module's traversal order.
 */

import { describe, expect, it } from "vitest";
import mod from "./sort-matrix-diagonally";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function oracle(matrix: number[][]): number[][] {
    const rows = matrix.length;
    const cols = rows > 0 ? (matrix[0]?.length ?? 0) : 0;
    const out = matrix.map((row) => [...row]);
    for (let diff = -(cols - 1); diff <= rows - 1; diff += 1) {
        const cells: Array<[number, number]> = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if (r - c === diff) cells.push([r, c]);
            }
        }
        const values = cells.map(([r, c]) => out[r]?.[c] ?? 0).sort((a, b) => a - b);
        cells.forEach(([r, c], index) => {
            const row = out[r];
            if (row) row[c] = values[index] ?? 0;
        });
    }
    return out;
}

function finalMatrix(frames: ReturnType<typeof collect>): number[][] {
    const last = frames[frames.length - 1];
    const cells = last?.entities ?? [];
    if (cells.length === 0) return [];
    const rows = Math.max(...cells.map((cell) => Number(cell.metadata.row))) + 1;
    const cols = Math.max(...cells.map((cell) => Number(cell.metadata.col))) + 1;
    const out = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (const cell of cells) {
        const r = Number(cell.metadata.row);
        const c = Number(cell.metadata.col);
        const row = out[r];
        if (row) row[c] = cell.value as number;
    }
    return out;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Sort the Matrix Diagonally", () => {
    it("matches the independent oracle on random matrices", () => {
        const random = seeded(2026);
        for (let trial = 0; trial < 80; trial += 1) {
            const rows = 1 + Math.floor(random() * 5);
            const cols = 1 + Math.floor(random() * 5);
            const matrix = Array.from({ length: rows }, () =>
                Array.from({ length: cols }, () => Math.floor(random() * 21) - 10),
            );
            const frames = collect(matrix);
            expect(finalMatrix(frames), JSON.stringify(matrix)).toEqual(oracle(matrix));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(entity.id).toMatch(/^cell-\d+-\d+$/);
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty, single-cell, single-row, and single-column matrices", () => {
        const inputs: unknown[] = [[], [[]], [[7]], [[4, 1, 3]], [[9], [2], [6]]];
        for (const input of inputs) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
