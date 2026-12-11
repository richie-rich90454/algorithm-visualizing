/**
 * difference-of-gaussians.test.ts – Independent separable blur and DoG
 * recomputation, blob cross-check, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./difference-of-gaussians";
import type { VisualFrame } from "@/types";

type Image = number[][];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

/** Independent separable Gaussian blur. */
function oracleBlur(image: Image, sigma: number): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const radius = Math.max(1, Math.ceil(2 * sigma));
    const weights: number[] = [];
    for (let d = -radius; d <= radius; d += 1) {
        weights.push(Math.exp(-(d * d) / (2 * sigma * sigma)));
    }
    const total = weights.reduce((a, b) => a + b, 0);
    const normalized = weights.map((w) => w / total);
    const at = (r: number, c: number): number =>
        image[clamp(r, 0, rows - 1)]?.[clamp(c, 0, cols - 1)] ?? 0;

    const horizontal = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            let acc = 0;
            for (let d = -radius; d <= radius; d += 1) {
                acc += (normalized[d + radius] ?? 0) * at(r, c + d);
            }
            return acc;
        }),
    );
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            let acc = 0;
            for (let d = -radius; d <= radius; d += 1) {
                acc += (normalized[d + radius] ?? 0) * (horizontal[clamp(r + d, 0, rows - 1)]?.[c] ?? 0);
            }
            return acc;
        }),
    );
}

function oracleDog(image: Image, sigma1: number, sigma2: number): number[][] {
    const fine = oracleBlur(image, sigma1);
    const coarse = oracleBlur(image, sigma2);
    return fine.map((row, r) => row.map((value, c) => value - (coarse[r]?.[c] ?? 0)));
}

function oracleBlobs(dog: number[][], threshold: number): string[] {
    const rows = dog.length;
    const cols = dog[0]?.length ?? 0;
    const blobs: string[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = dog[r]?.[c] ?? 0;
            if (value <= threshold) {
                continue;
            }
            let isMaximum = true;
            for (let dr = -1; dr <= 1 && isMaximum; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    if (dr === 0 && dc === 0) {
                        continue;
                    }
                    if ((dog[r + dr]?.[c + dc] ?? 0) >= value) {
                        isMaximum = false;
                        break;
                    }
                }
            }
            if (isMaximum) {
                blobs.push(`cell-${r}-${c}`);
            }
        }
    }
    return blobs;
}

describe("DifferenceOfGaussians", () => {
    const image: Image = [
        [0, 0, 0, 0, 0, 0, 0],
        [0, 0, 3, 3, 3, 0, 0],
        [0, 3, 9, 9, 9, 3, 0],
        [0, 3, 9, 9, 9, 3, 0],
        [0, 3, 9, 9, 9, 3, 0],
        [0, 0, 3, 3, 3, 0, 0],
        [0, 0, 0, 0, 0, 0, 0],
    ];

    it("recomputes the DoG response independently", () => {
        const sigma1 = 1;
        const sigma2 = 2;
        const frames = collect({ image, sigma1, sigma2, threshold: 0.5 });
        const last = frames[frames.length - 1]!;
        const expected = oracleDog(image, sigma1, sigma2);
        for (const entity of last.entities) {
            const row = Number(entity.metadata["row"]);
            const col = Number(entity.metadata["col"]);
            expect(Number(entity.metadata["value"])).toBeCloseTo(expected[row]?.[col] ?? 0, 9);
        }
    });

    it("matches an independent local-maximum selection", () => {
        const sigma1 = 1;
        const sigma2 = 2;
        const threshold = 0.5;
        const last = collect({ image, sigma1, sigma2, threshold }).at(-1)!;
        const found = last.entities
            .filter((entity) => entity.state === "sorted")
            .map((entity) => entity.id)
            .sort();
        const expected = oracleBlobs(oracleDog(image, sigma1, sigma2), threshold).sort();
        expect(found).toEqual(expected);
        expect(found.length).toBeGreaterThan(0);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const rows = image.length;
        const cols = image[0]?.length ?? 0;
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(rows * cols);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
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
