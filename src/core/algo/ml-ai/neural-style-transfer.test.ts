/**
 * neural-style-transfer.test.ts - Independent flat-array feature extractor and
 * Gram oracle, monotone objective, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./neural-style-transfer";
import type { VisualFrame } from "@/types";

type Image = number[][];

const FILTERS: number[][][] = [
    [[-1, -1, -1], [0, 0, 0], [1, 1, 1]],
    [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]],
    [[0.25, 0.5, 0.25], [0.5, 1, 0.5], [0.25, 0.5, 0.25]],
    [[0, 0, 0], [0, 1, 0], [0, 0, 0]],
];

function checkFrames(frames: VisualFrame[], pixels: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(pixels);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

/** Activations from a flat pixel buffer, independent of the module's layout. */
function activations(image: Image): number[][] {
    const height = image.length;
    const width = image[0]?.length ?? 0;
    const flat = image.flat();
    const rows: number[][] = [];
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            rows.push(
                FILTERS.map((filter) => {
                    let sum = 0;
                    for (let fy = -1; fy <= 1; fy += 1) {
                        for (let fx = -1; fx <= 1; fx += 1) {
                            const yy = y + fy;
                            const xx = x + fx;
                            if (yy < 0 || yy >= height || xx < 0 || xx >= width) {
                                continue;
                            }
                            sum += (flat[yy * width + xx] ?? 0) * (filter[fy + 1]?.[fx + 1] ?? 0);
                        }
                    }
                    return Math.max(0, sum);
                }),
            );
        }
    }
    return rows;
}

function gram(rows: number[][]): number[][] {
    const f = FILTERS.length;
    const matrix = Array.from({ length: f }, () => new Array<number>(f).fill(0));
    for (const row of rows) {
        for (let a = 0; a < f; a += 1) {
            for (let b = 0; b < f; b += 1) {
                matrix[a]![b] = (matrix[a]![b] ?? 0) + row[a]! * row[b]!;
            }
        }
    }
    return matrix.map((row) => row.map((value) => value / Math.max(1, rows.length)));
}

function contentDistance(rows: number[][], target: number[][]): number {
    let total = 0;
    rows.forEach((row, i) => {
        row.forEach((value, f) => {
            total += (value - (target[i]?.[f] ?? 0)) ** 2;
        });
    });
    return total / Math.max(1, rows.length * FILTERS.length);
}

function styleDistance(rows: number[][], targetGram: number[][]): number {
    const current = gram(rows);
    let total = 0;
    current.forEach((row, a) => {
        row.forEach((value, b) => {
            total += (value - (targetGram[a]?.[b] ?? 0)) ** 2;
        });
    });
    return total;
}

describe("Neural Style Transfer", () => {
    it("matches an independent content/style decomposition of the final image", () => {
        const input = mod.defaultInput as { content: Image; style: Image; contentWeight: number; styleWeight: number };
        const frames = [...mod.run(input)];
        const pixels = input.content.length * (input.content[0]?.length ?? 0);
        checkFrames(frames, pixels);
        const final = frames[frames.length - 1];
        const image = final?.meta["image"] as Image;
        image.flat().forEach((value) => {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        });
        const contentFeatures = activations(input.content);
        const styleGram = gram(activations(input.style));
        const rows = activations(image);
        const content = contentDistance(rows, contentFeatures);
        const style = styleDistance(rows, styleGram);
        expect(Number(final?.meta["contentLoss"])).toBeCloseTo(content, 6);
        expect(Number(final?.meta["styleLoss"])).toBeCloseTo(style, 6);
        expect(Number(final?.meta["totalLoss"])).toBeCloseTo(
            input.contentWeight * content + input.styleWeight * style,
            5,
        );
    });

    it("never increases the objective and improves on the starting image", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const losses = frames.map((frame) => Number(frame.meta["totalLoss"]));
        const initial = losses[3]!;
        const steps = frames.filter((frame) => frame.codeLineNumber === 6).map((frame) => Number(frame.meta["totalLoss"]));
        expect(steps.length).toBeGreaterThan(0);
        for (let i = 1; i < steps.length; i += 1) {
            expect(steps[i]).toBeLessThanOrEqual(steps[i - 1]! + 1e-12);
        }
        expect(steps[steps.length - 1]).toBeLessThan(initial);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
