/**
 * ssim.test.ts - Independent two-pass centered-moment oracle, identity and
 * symmetry properties, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ssim";
import type { VisualFrame } from "@/types";

interface Input {
    a: number[][];
    b: number[][];
    window: number;
}

const input = mod.defaultInput as Input;
const L = 255;
const C1 = (0.01 * L) ** 2;
const C2 = (0.03 * L) ** 2;

function collect(value: unknown): VisualFrame[] {
    return [...mod.run(value)];
}

/** Two-pass centered statistics instead of the one-pass raw moments. */
function oracleWindow(row: number, col: number): number {
    const size = input.window;
    let meanX = 0;
    let meanY = 0;
    for (let dr = 0; dr < size; dr += 1) {
        for (let dc = 0; dc < size; dc += 1) {
            meanX += input.a[row + dr]![col + dc]!;
            meanY += input.b[row + dr]![col + dc]!;
        }
    }
    const n = size * size;
    meanX /= n;
    meanY /= n;
    let varX = 0;
    let varY = 0;
    let covariance = 0;
    for (let dr = 0; dr < size; dr += 1) {
        for (let dc = 0; dc < size; dc += 1) {
            const dx = input.a[row + dr]![col + dc]! - meanX;
            const dy = input.b[row + dr]![col + dc]! - meanY;
            varX += dx * dx;
            varY += dy * dy;
            covariance += dx * dy;
        }
    }
    varX /= n;
    varY /= n;
    covariance /= n;
    const luminance = (2 * meanX * meanY + C1) / (meanX * meanX + meanY * meanY + C1);
    const contrastStructure = (2 * covariance + C2) / (varX + varY + C2);
    return luminance * contrastStructure;
}

describe("SSIM", () => {
    it("matches an independent centered-moment evaluation", () => {
        const last = collect(input).at(-1)!;
        const map = last.meta["ssimMap"] as number[][];
        const rows = map.length;
        const cols = map[0]!.length;
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                expect(map[row]![col]).toBeCloseTo(oracleWindow(row, col), 6);
            }
        }
        const flat = map.flat();
        expect(last.meta["mean"] as number).toBeCloseTo(flat.reduce((sum, v) => sum + v, 0) / flat.length, 6);
    });

    it("scores an image against itself as one", () => {
        const last = collect({ a: input.a, b: input.a, window: input.window }).at(-1)!;
        expect(last.meta["mean"] as number).toBeCloseTo(1, 9);
        for (const row of last.meta["ssimMap"] as number[][]) {
            for (const value of row) expect(value).toBeCloseTo(1, 9);
        }
    });

    it("is symmetric and never exceeds one", () => {
        const forward = collect({ a: input.a, b: input.b, window: input.window }).at(-1)!;
        const backward = collect({ a: input.b, b: input.a, window: input.window }).at(-1)!;
        expect(forward.meta["mean"] as number).toBeCloseTo(backward.meta["mean"] as number, 9);
        for (const row of forward.meta["ssimMap"] as number[][]) {
            for (const value of row) expect(value).toBeLessThanOrEqual(1 + 1e-9);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const rows = input.a.length - input.window + 1;
        const cols = input.a[0]!.length - input.window + 1;
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(rows * cols);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
