/**
 * fxaa-antialiasing.test.ts – Reference implementation oracle plus structural
 * properties (flat identity, local range, dimensions), frame shape, line
 * coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./fxaa-antialiasing";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function clamp(value: number, limit: number): number {
    return Math.min(limit - 1, Math.max(0, value));
}

/** Independent reference following the same written specification. */
function reference(image: number[][], threshold: number): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const at = (r: number, c: number): number => image[clamp(r, rows)]![clamp(c, cols)]!;
    return image.map((line, row) =>
        line.map((_, col) => {
            let lo = Infinity;
            let hi = -Infinity;
            for (const r of [row - 1, row, row + 1]) {
                for (const c of [col - 1, col, col + 1]) {
                    const value = at(r, c);
                    lo = Math.min(lo, value);
                    hi = Math.max(hi, value);
                }
            }
            if (hi - lo < threshold) return at(row, col);
            const horizontal = Math.abs(at(row, col - 1) - at(row, col + 1));
            const vertical = Math.abs(at(row - 1, col) - at(row + 1, col));
            return horizontal >= vertical
                ? (at(row, col - 1) + 2 * at(row, col) + at(row, col + 1)) / 4
                : (at(row - 1, col) + 2 * at(row, col) + at(row + 1, col)) / 4;
        }),
    );
}

function finalOutput(frames: ReturnType<typeof collect>): number[][] {
    return frames[frames.length - 1]!.meta["output"] as number[][];
}

describe("FxaaAntialiasing", () => {
    it("matches the reference implementation", () => {
        const images: number[][][] = [
            [
                [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
                [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
                [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
                [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
                [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
                [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
                [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
                [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
            ],
            [
                [0.2, 0.4, 0.6, 0.9],
                [0.3, 0.5, 0.7, 0.8],
                [0.6, 0.2, 0.1, 0.4],
                [0.9, 0.7, 0.3, 0.2],
            ],
        ];
        for (const image of images) {
            for (const threshold of [0.2, 0.05]) {
                const frames = collect({ image, threshold });
                const actual = finalOutput(frames);
                const expected = reference(image, threshold);
                actual.forEach((line, row) =>
                    line.forEach((value, col) => expect(value).toBeCloseTo(expected[row]![col]!, 10)),
                );
            }
        }
    });

    it("reproduces a flat image exactly and stays within the local range", () => {
        const flat = Array.from({ length: 4 }, () => new Array<number>(5).fill(0.37));
        expect(finalOutput(collect({ image: flat, threshold: 0.2 }))).toEqual(flat);

        const image = (mod.defaultInput as { image: number[][] }).image;
        const output = finalOutput(collect(mod.defaultInput));
        const rows = image.length;
        const cols = image[0]!.length;
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                let lo = Infinity;
                let hi = -Infinity;
                for (let dr = -1; dr <= 1; dr += 1) {
                    for (let dc = -1; dc <= 1; dc += 1) {
                        const value = image[clamp(row + dr, rows)]![clamp(col + dc, cols)]!;
                        lo = Math.min(lo, value);
                        hi = Math.max(hi, value);
                    }
                }
                expect(output[row]).toHaveLength(cols);
                expect(output[row]![col]).toBeGreaterThanOrEqual(lo - 1e-12);
                expect(output[row]![col]).toBeLessThanOrEqual(hi + 1e-12);
            }
        }
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(8 * 8);
            expect(frame.edges).toHaveLength(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
