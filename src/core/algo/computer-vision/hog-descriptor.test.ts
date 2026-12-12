/**
 * hog-descriptor.test.ts - Independent HOG oracle, brightness invariance,
 * block-norm bounds, constant image, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hog-descriptor";
import type { VisualFrame } from "@/types";

interface Input {
    image: number[][];
    cellSize: number;
    bins: number;
}

/** Independent pipeline: histograms first, then normalize every block. */
function oracle({ image, cellSize, bins }: Input): { descriptor: number[]; norms: number[] } {
    const height = image.length;
    const width = image[0]?.length ?? 1;
    const cellsX = Math.max(1, Math.ceil(width / cellSize));
    const cellsY = Math.max(1, Math.ceil(height / cellSize));
    const at = (r: number, c: number): number =>
        image[Math.max(0, Math.min(height - 1, r))]?.[Math.max(0, Math.min(width - 1, c))] ?? 0;
    const hist = Array.from({ length: cellsY }, () =>
        Array.from({ length: cellsX }, () => new Array<number>(bins).fill(0)),
    );
    for (let r = 0; r < height; r += 1) {
        for (let c = 0; c < width; c += 1) {
            const gx = at(r, c + 1) - at(r, c - 1);
            const gy = at(r + 1, c) - at(r - 1, c);
            const magnitude = Math.sqrt(gx * gx + gy * gy);
            const angle = (((Math.atan2(gy, gx) * 180) / Math.PI % 180) + 180) % 180;
            const bin = Math.min(bins - 1, Math.floor((angle * bins) / 180));
            hist[Math.floor(r / cellSize)]![Math.floor(c / cellSize)]![bin] += magnitude;
        }
    }
    const descriptor: number[] = [];
    const norms: number[] = [];
    const blockRows = Math.max(1, cellsY - 1);
    const blockCols = Math.max(1, cellsX - 1);
    for (let by = 0; by < blockRows; by += 1) {
        for (let bx = 0; bx < blockCols; bx += 1) {
            const ys = cellsY >= 2 ? [by, by + 1] : [0];
            const xs = cellsX >= 2 ? [bx, bx + 1] : [0];
            const vector: number[] = [];
            for (const y of ys) for (const x of xs) for (let b = 0; b < bins; b += 1) vector.push(hist[y]![x]![b]!);
            const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0) + 1e-12);
            norms.push(norm);
            descriptor.push(...vector.map((v) => v / norm));
        }
    }
    return { descriptor, norms };
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("HOG descriptor", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent descriptor", () => {
        const frames = collect(input);
        const last = frames.at(-1)!;
        const expected = oracle(input);
        const descriptor = last.meta["descriptor"] as number[];
        expect(descriptor).toHaveLength(expected.descriptor.length);
        descriptor.forEach((value, index) => {
            expect(value).toBeCloseTo(expected.descriptor[index]!, 5);
        });
        (last.meta["blockNorms"] as number[]).forEach((value, index) => {
            expect(value).toBeCloseTo(expected.norms[index]!, 5);
        });
    });

    it("is invariant to a global brightness scale", () => {
        const scaled: Input = { ...input, image: input.image.map((row) => row.map((v) => v * 2)) };
        const a = collect(input).at(-1)!.meta["descriptor"] as number[];
        const b = collect(scaled).at(-1)!.meta["descriptor"] as number[];
        a.forEach((value, index) => expect(b[index]).toBeCloseTo(value, 5));
    });

    it("has normalized block norms at most one and positive on a non-constant image", () => {
        const last = collect(input).at(-1)!;
        const descriptor = last.meta["descriptor"] as number[];
        const cellsX = Math.max(1, Math.ceil((input.image[0]?.length ?? 1) / input.cellSize));
        const cellsY = Math.max(1, Math.ceil(input.image.length / input.cellSize));
        const blockLength = (cellsY >= 2 ? 2 : 1) * (cellsX >= 2 ? 2 : 1) * input.bins;
        expect(descriptor.length % blockLength).toBe(0);
        for (let start = 0; start < descriptor.length; start += blockLength) {
            const block = descriptor.slice(start, start + blockLength);
            const norm = Math.sqrt(block.reduce((sum, v) => sum + v * v, 0));
            expect(norm).toBeGreaterThan(0);
            expect(norm).toBeLessThanOrEqual(1 + 1e-5);
        }
        for (const raw of last.meta["blockNorms"] as number[]) expect(raw).toBeGreaterThan(0);
    });

    it("returns the zero descriptor for a constant image", () => {
        const constant: Input = {
            image: Array.from({ length: 8 }, () => new Array<number>(8).fill(5)),
            cellSize: 4,
            bins: 9,
        };
        const descriptor = collect(constant).at(-1)!.meta["descriptor"] as number[];
        for (const value of descriptor) expect(value).toBeCloseTo(0, 9);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const cellsX = Math.max(1, Math.ceil((input.image[0]?.length ?? 1) / input.cellSize));
        const cellsY = Math.max(1, Math.ceil(input.image.length / input.cellSize));
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(cellsX * cellsY * input.bins);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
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
