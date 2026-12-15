/**
 * sauvola-thresholding.test.ts - Independent window-statistics oracle,
 * uniform-image edge cases, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sauvola-thresholding";

interface Input {
    image: number[][];
    window: number;
    k: number;
    R: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: gather the clamped window, then plain mean and variance. */
function oracle({ image, window: size, k, R }: Input): { thresholds: number[][]; binary: number[][]; foreground: number } {
    const rows = image.length;
    const cols = image[0]!.length;
    const half = Math.floor(size / 2);
    const thresholds = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const binary = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    let foreground = 0;
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const samples: number[] = [];
            for (let dr = -half; dr <= half; dr += 1) {
                for (let dc = -half; dc <= half; dc += 1) {
                    const r = Math.max(0, Math.min(rows - 1, row + dr));
                    const c = Math.max(0, Math.min(cols - 1, col + dc));
                    samples.push(image[r]![c]!);
                }
            }
            const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
            const variance = samples.reduce((sum, value) => sum + value * value, 0) / samples.length - mean * mean;
            const deviation = Math.sqrt(Math.max(0, variance));
            const threshold = mean * (1 + k * (deviation / R - 1));
            thresholds[row]![col] = Number(threshold.toFixed(6));
            binary[row]![col] = image[row]![col]! > threshold ? 1 : 0;
            foreground += binary[row]![col]!;
        }
    }
    return { thresholds, binary, foreground };
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(cols);
        expect(frame.entities).toHaveLength(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Sauvola Adaptive Thresholding", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent window-statistics oracle", () => {
        const frames = collect();
        checkFrames(frames, input.image.length, input.image[0]!.length);
        const expected = oracle(input);
        const last = frames.at(-1)!;
        expect(last.meta["binary"]).toEqual(expected.binary);
        expect(last.meta["thresholds"]).toEqual(expected.thresholds);
        expect(last.meta["foreground"]).toBe(expected.foreground);
    });

    it("handles uniform images in both sensitivity limits", () => {
        const image = Array.from({ length: 4 }, () => new Array<number>(4).fill(100));
        const adaptive = collect({ image, window: 3, k: 0.2, R: 128 }).at(-1)!;
        expect(adaptive.meta["foreground"]).toBe(16);

        const plain = collect({ image, window: 3, k: 0, R: 128 }).at(-1)!;
        expect(plain.meta["foreground"]).toBe(0);
    });

    it("clamps the window at the border instead of shrinking it", () => {
        const frame = collect().find((item) => item.meta["activeRow"] === 0 && item.meta["activeCol"] === 0)!;
        expect(frame.meta["windowSize"]).toBe(9);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.image.length, input.image[0]!.length);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
