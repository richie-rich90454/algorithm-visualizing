import { describe, expect, it } from "vitest";
import mod from "./matrix-rounding";

type Frame = ReturnType<typeof mod.run> extends Generator<infer F> ? F : never;

function checkFrames(frames: Frame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe("grid");
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

function verify(matrix: number[][]): void {
    const frames = [...mod.run({ matrix })];
    checkFrames(frames);
    const last = frames[frames.length - 1];
    const rounded = JSON.parse(String(last?.meta.rounded)) as number[][];
    expect(rounded.length).toBe(matrix.length);

    let roundedUp = 0;
    for (let i = 0; i < matrix.length; i += 1) {
        const row = matrix[i] ?? [];
        for (let j = 0; j < row.length; j += 1) {
            const value = row[j] ?? 0;
            const entry = rounded[i]?.[j] ?? 0;
            expect(entry).toBeGreaterThanOrEqual(Math.floor(value));
            expect(entry).toBeLessThanOrEqual(Math.ceil(value));
            if (entry > Math.floor(value)) roundedUp += 1;
        }
        const original = row.reduce((s, x) => s + x, 0);
        const got = (rounded[i] ?? []).reduce((s, x) => s + x, 0);
        expect(got).toBe(Math.round(original));
    }
    for (let j = 0; j < (matrix[0]?.length ?? 0); j += 1) {
        const original = matrix.reduce((s, row) => s + (row[j] ?? 0), 0);
        const got = rounded.reduce((s, row) => s + (row[j] ?? 0), 0);
        expect(got).toBe(Math.round(original));
    }
    expect(Number(last?.meta.flow)).toBe(roundedUp);
}

describe("Matrix Rounding", () => {
    it("rounds the default matrix while preserving totals", () => {
        verify([
            [1.5, 2.5, 3],
            [2.5, 1.5, 4],
            [5, 6, 7],
        ]);
    });

    it("handles a fully fractional 2x2 matrix", () => {
        verify([
            [0.5, 0.5],
            [0.5, 0.5],
        ]);
    });

    it("handles a larger matrix with scattered fractions", () => {
        verify([
            [0.5, 1.5, 2, 3],
            [4, 5, 6, 7],
            [8.5, 9.5, 10, 11],
            [12, 13, 14, 15],
        ]);
    });

    it("leaves an integer matrix unchanged", () => {
        const matrix = [
            [1, 2],
            [3, 4],
        ];
        const frames = [...mod.run({ matrix })];
        const last = frames[frames.length - 1];
        expect(JSON.parse(String(last?.meta.rounded))).toEqual(matrix);
        expect(Number(last?.meta.flow)).toBe(0);
    });

    it("is deterministic for the same input", () => {
        const a = JSON.stringify([...mod.run(mod.defaultInput)]);
        const b = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(a).toBe(b);
    });
});
