/**
 * sobel-edge-detection.test.ts - Independent convolution oracle, plus
 * constant-image and edge-count properties, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sobel-edge-detection";

interface Task {
    image: number[][];
    threshold: number;
}

const KX = [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1],
];
const KY = [
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1],
];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent convolution written directly from the kernel definition. */
function oracle(image: number[][]): { magnitude: number[][]; gx: number[][]; gy: number[][] } {
    const height = image.length;
    const width = image[0]!.length;
    const value = (row: number, col: number): number =>
        image[Math.min(height - 1, Math.max(0, row))]![Math.min(width - 1, Math.max(0, col))]!;
    const gx: number[][] = [];
    const gy: number[][] = [];
    const magnitude: number[][] = [];
    for (let row = 0; row < height; row += 1) {
        gx.push([]);
        gy.push([]);
        magnitude.push([]);
        for (let col = 0; col < width; col += 1) {
            let sumX = 0;
            let sumY = 0;
            for (let ky = -1; ky <= 1; ky += 1) {
                for (let kx = -1; kx <= 1; kx += 1) {
                    sumX += KX[ky + 1]![kx + 1]! * value(row + ky, col + kx);
                    sumY += KY[ky + 1]![kx + 1]! * value(row + ky, col + kx);
                }
            }
            gx[row]!.push(sumX);
            gy[row]!.push(sumY);
            magnitude[row]!.push(Math.hypot(sumX, sumY));
        }
    }
    return { magnitude, gx, gy };
}

function checkFrames(frames: VisualFrame[], image: number[][]): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    const height = image.length;
    const width = image[0]!.length;
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(height * width);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(height);
        expect(frame.meta["cols"]).toBe(width);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Sobel Edge Detection", () => {
    const input = mod.defaultInput as Task;

    it("matches the independent convolution oracle", () => {
        const frames = collect();
        checkFrames(frames, input.image);
        const last = frames.at(-1)!;
        const expected = oracle(input.image);
        const actual = last.meta["magnitude"] as number[][];
        expected.magnitude.forEach((row, r) =>
            row.forEach((value, c) => expect(Math.abs(actual[r]![c]! - value)).toBeLessThan(0.02)),
        );
    });

    it("counts edges consistently with the threshold", () => {
        const last = collect().at(-1)!;
        const magnitude = last.meta["magnitude"] as number[][];
        const expected = magnitude.flat().filter((value) => value > input.threshold).length;
        expect(last.meta["edges"]).toBe(expected);
    });

    it("returns a zero gradient for a constant image", () => {
        const constant = [
            [7, 7, 7],
            [7, 7, 7],
            [7, 7, 7],
        ];
        const last = collect({ image: constant, threshold: 1 }).at(-1)!;
        const magnitude = last.meta["magnitude"] as number[][];
        expect(magnitude.flat().every((value) => value === 0)).toBe(true);
        expect(last.meta["edges"]).toBe(0);
    });

    it("responds strongly across a horizontal edge", () => {
        const horizontal = [
            [0, 0, 0],
            [0, 0, 0],
            [255, 255, 255],
            [255, 255, 255],
        ];
        const last = collect({ image: horizontal, threshold: 100 }).at(-1)!;
        const gy = last.meta["gy"] as number[][];
        const gx = last.meta["gx"] as number[][];
        expect(Math.abs(gy[1]![1]!)).toBeGreaterThan(0);
        expect(Math.abs(gy[2]![1]!)).toBeGreaterThan(0);
        expect(gx[1]![1]).toBe(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.image);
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
