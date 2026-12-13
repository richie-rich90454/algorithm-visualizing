/**
 * euclidean-distance-transform.test.ts - Brute-force nearest-seed oracle,
 * envelope invariants, edge shapes, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./euclidean-distance-transform";
import type { VisualFrame } from "@/types";

type Image = number[][];

function framesOf(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Brute force: scan every seed for every pixel. */
function brute(image: Image): { squared: number[][]; distance: number[][] } {
    const seeds: Array<[number, number]> = [];
    image.forEach((row, r) => row.forEach((value, c) => { if (value === 0) seeds.push([r, c]); }));
    const squared = image.map((row, r) =>
        row.map((_value, c) => {
            let best = Infinity;
            for (const [sr, sc] of seeds) best = Math.min(best, (r - sr) ** 2 + (c - sc) ** 2);
            return best;
        }),
    );
    return { squared, distance: squared.map((row) => row.map((value) => Math.sqrt(value))) };
}

describe("Euclidean Distance Transform", () => {
    const input = mod.defaultInput as { image: Image };

    it("matches the brute-force nearest-seed distances", () => {
        const expected = brute(input.image);
        const last = framesOf(input).at(-1)!;
        const squared = last.meta["squared"] as number[][];
        const distances = last.meta["distances"] as number[][];
        expected.squared.forEach((row, r) =>
            row.forEach((value, c) => {
                expect(squared[r]![c]).toBe(value);
                expect(distances[r]![c]).toBeCloseTo(expected.distance[r]![c] as number, 5);
            }),
        );
    });

    it("gives every background pixel distance zero", () => {
        const last = framesOf(input).at(-1)!;
        const distances = last.meta["distances"] as number[][];
        input.image.forEach((row, r) =>
            row.forEach((value, c) => {
                if (value === 0) expect(distances[r]![c]).toBe(0);
            }),
        );
    });

    it("keeps every parabola envelope strictly ordered", () => {
        let checked = 0;
        for (const frame of framesOf(input)) {
            const v = frame.meta["envelopeV"] as number[];
            const z = frame.meta["envelopeZ"] as number[];
            if (v.length === 0) continue;
            checked += 1;
            expect(z.length).toBe(v.length + 1);
            for (let i = 1; i < z.length; i += 1) expect(z[i]!).toBeGreaterThan(z[i - 1]!);
            for (const index of v) {
                expect(index).toBeGreaterThanOrEqual(0);
                expect(index).toBeLessThan(Math.max(input.image.length, input.image[0]?.length ?? 1));
            }
        }
        expect(checked).toBeGreaterThan(0);
    });

    it("handles a single row, a single column, and a corner seed", () => {
        const rowFrames = framesOf({ image: [[0, 1, 1, 1]] });
        expect((rowFrames.at(-1)!.meta["squared"] as number[][])[0]).toEqual([0, 1, 4, 9]);
        const colFrames = framesOf({ image: [[0], [1], [1]] });
        expect((colFrames.at(-1)!.meta["squared"] as number[][]).map((row) => row[0])).toEqual([0, 1, 4]);
        const cornerFrames = framesOf({ image: [[0, 1], [1, 1]] });
        const corner = cornerFrames.at(-1)!.meta["distances"] as number[][];
        expect(corner[1]![1]).toBeCloseTo(Math.SQRT2, 5);
    });

    it("stays finite on an image with no background", () => {
        const last = framesOf({ image: [[1, 1], [1, 1]] }).at(-1)!;
        const distances = last.meta["distances"] as number[][];
        expect(distances[0]![0]).toBe(0);
        expect(distances.every((row) => row.every((value) => Number.isFinite(value)))).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = framesOf(input);
        const rows = input.image.length;
        const cols = input.image[0]?.length ?? 0;
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(rows * cols);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(framesOf().length);
        expect(generator.next().done).toBe(true);
    });
});
