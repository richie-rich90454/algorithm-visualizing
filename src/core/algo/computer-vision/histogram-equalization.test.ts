/**
 * histogram-equalization.test.ts – Independent CDF remapping oracle,
 * monotonicity property, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./histogram-equalization";
import type { VisualFrame } from "@/types";

type Image = number[][];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent equalization, written without reusing the module's helpers. */
function oracleEqualize(image: Image): Image {
    const values = image.flat();
    const levels = Math.max(0, ...values) + 1;
    const histogram = new Array<number>(levels).fill(0);
    for (const value of values) {
        histogram[value] = (histogram[value] ?? 0) + 1;
    }
    const cdf: number[] = [];
    let running = 0;
    for (let v = 0; v < levels; v += 1) {
        running += histogram[v] ?? 0;
        cdf[v] = running;
    }
    const cdfMin = cdf.find((value) => value > 0) ?? 0;
    const denominator = Math.max(1, values.length - cdfMin);
    const mapping = cdf.map((value) =>
        Math.round((((value ?? 0) - cdfMin) / denominator) * (levels - 1)),
    );
    return image.map((row) => row.map((value) => mapping[value] ?? 0));
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
}

function finalImage(frames: VisualFrame[], cols: number): Image {
    const last = frames[frames.length - 1]!;
    const rows = last.entities.length / cols;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            const entity = last.entities.find((item) => item.id === `cell-${r}-${c}`);
            return Number(entity?.value ?? 0);
        }),
    );
}

describe("HistogramEqualization", () => {
    it("matches an independent cumulative-distribution remap", () => {
        const image = (mod.defaultInput as { image: Image }).image;
        const frames = collect(mod.defaultInput);
        checkFrames(frames, image.length, image[0]?.length ?? 0);
        expect(finalImage(frames, image[0]?.length ?? 0)).toEqual(oracleEqualize(image));
    });

    it("produces a monotone mapping", () => {
        const image = (mod.defaultInput as { image: Image }).image;
        const output = finalImage(collect(mod.defaultInput), image[0]?.length ?? 0);
        for (let r = 0; r < image.length; r += 1) {
            for (let c = 0; c < (image[r]?.length ?? 0); c += 1) {
                for (let r2 = 0; r2 < image.length; r2 += 1) {
                    for (let c2 = 0; c2 < (image[r2]?.length ?? 0); c2 += 1) {
                        if ((image[r]?.[c] ?? 0) < (image[r2]?.[c2] ?? 0)) {
                            expect(output[r]?.[c] ?? 0).toBeLessThanOrEqual(output[r2]?.[c2] ?? 0);
                        }
                    }
                }
            }
        }
    });

    it("maps a flat image to zero", () => {
        const image: Image = [
            [4, 4],
            [4, 4],
        ];
        expect(finalImage(collect({ image }), 2)).toEqual([
            [0, 0],
            [0, 0],
        ]);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
