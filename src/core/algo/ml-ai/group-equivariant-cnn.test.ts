/**
 * group-equivariant-cnn.test.ts - independent convolution oracle, group
 * structure, equivariance, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./group-equivariant-cnn";
import type { VisualFrame } from "@/types";

type Grid = number[][];

function rotateClockwise(matrix: Grid): Grid {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    return Array.from({ length: cols }, (_v, r) =>
        Array.from({ length: rows }, (_w, c) => matrix[rows - 1 - c]?.[r] ?? 0),
    );
}

function convolve(image: Grid, filter: Grid): Grid {
    const outRows = image.length - filter.length + 1;
    const outCols = (image[0]?.length ?? 0) - (filter[0]?.length ?? 0) + 1;
    const out: Grid = [];
    for (let r = 0; r < outRows; r += 1) {
        const row: number[] = [];
        for (let c = 0; c < outCols; c += 1) {
            let sum = 0;
            for (let u = 0; u < filter.length; u += 1) {
                for (let v = 0; v < (filter[u]?.length ?? 0); v += 1) {
                    sum += (image[r + u]?.[c + v] ?? 0) * (filter[u]?.[v] ?? 0);
                }
            }
            row.push(sum);
        }
        out.push(row);
    }
    return out;
}

function checkFrames(frames: VisualFrame[], image: Grid, filter: Grid): void {
    const channels = 4;
    const expectedCells = image.length * (image[0]?.length ?? 0) + filter.length * (filter[0]?.length ?? 0) + channels * (image.length - filter.length + 1) * ((image[0]?.length ?? 0) - (filter[0]?.length ?? 0) + 1) + 1;
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(expectedCells);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Group-Equivariant CNN", () => {
    it("matches an independent rotated-filter convolution oracle", () => {
        const input = mod.defaultInput as { image: Grid; filter: Grid };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.image, input.filter);
        const final = frames.at(-1)?.meta;

        const filters: Grid[] = [input.filter];
        for (let g = 1; g < 4; g += 1) filters.push(rotateClockwise(filters[g - 1] as Grid));
        const channels = filters.map((filter) => convolve(input.image, filter));
        const fromModule = final?.["channels"] as number[][][];
        channels.forEach((channel, g) => {
            channel.forEach((row, r) => {
                row.forEach((value, c) => expect(fromModule[g]?.[r]?.[c]).toBeCloseTo(value, 9));
            });
        });
        expect(Number(final?.["equivarianceError"])).toBeLessThan(1e-9);
    });

    it("has a genuine group action on the filters", () => {
        const filter = (mod.defaultInput as { filter: Grid }).filter;
        const fourth = rotateClockwise(rotateClockwise(rotateClockwise(rotateClockwise(filter))));
        fourth.forEach((row, r) => row.forEach((value, c) => expect(value).toBe(filter[r]?.[c])));
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
