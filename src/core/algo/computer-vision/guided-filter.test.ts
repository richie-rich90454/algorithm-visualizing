/**
 * guided-filter.test.ts - Independent guided-filter oracle, the local linear
 * relations, constant-image behavior, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./guided-filter";
import type { VisualFrame } from "@/types";

interface Input {
    image: number[][];
    radius: number;
    eps: number;
}

type Image = number[][];

function boxMean(source: Image, radius: number): Image {
    const rows = source.length;
    const cols = source[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            let sum = 0;
            let count = 0;
            for (let dr = -radius; dr <= radius; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    const rr = Math.max(0, Math.min(rows - 1, r + dr));
                    const cc = Math.max(0, Math.min(cols - 1, c + dc));
                    sum += source[rr]?.[cc] ?? 0;
                    count += 1;
                }
            }
            return sum / count;
        }),
    );
}

/** Oracle written from the published equations, independent of the module. */
function oracle({ image, radius, eps }: Input): Image {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const meanI = boxMean(image, radius);
    const meanP = boxMean(image, radius);
    const corrI = boxMean(image.map((row) => row.map((v) => v * v)), radius);
    const corrIp = boxMean(image.map((row) => row.map((v) => v * v)), radius);
    const a: Image = [];
    const b: Image = [];
    for (let r = 0; r < rows; r += 1) {
        const aRow: number[] = [];
        const bRow: number[] = [];
        for (let c = 0; c < cols; c += 1) {
            const variance = (corrI[r]?.[c] ?? 0) - (meanI[r]?.[c] ?? 0) ** 2;
            const covariance = (corrIp[r]?.[c] ?? 0) - (meanI[r]?.[c] ?? 0) * (meanP[r]?.[c] ?? 0);
            const slope = covariance / (variance + eps);
            aRow.push(slope);
            bRow.push((meanP[r]?.[c] ?? 0) - slope * (meanI[r]?.[c] ?? 0));
        }
        a.push(aRow);
        b.push(bRow);
    }
    const meanA = boxMean(a, radius);
    const meanB = boxMean(b, radius);
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (meanA[r]?.[c] ?? 0) * (image[r]?.[c] ?? 0) + (meanB[r]?.[c] ?? 0)),
    );
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Guided Filter", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent guided-filter oracle", () => {
        const expected = oracle(input);
        const last = collect(input).at(-1)!;
        const q = last.meta["q"] as Image;
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < (expected[0]?.length ?? 0); c += 1) {
                expect(q[r]![c]).toBeCloseTo(expected[r]![c]!, 5);
            }
        }
    });

    it("keeps b = meanP - a·meanI at every pixel", () => {
        const last = collect(input).at(-1)!;
        const a = last.meta["a"] as Image;
        const b = last.meta["b"] as Image;
        const meanI = last.meta["meanI"] as Image;
        const meanP = last.meta["meanP"] as Image;
        for (let r = 0; r < a.length; r += 1) {
            for (let c = 0; c < (a[0]?.length ?? 0); c += 1) {
                expect(b[r]![c]).toBeCloseTo((meanP[r]![c] as number) - (a[r]![c] as number) * (meanI[r]![c] as number), 5);
            }
        }
    });

    it("preserves a constant image", () => {
        const constant: Input = {
            image: Array.from({ length: 4 }, () => [7, 7, 7, 7]),
            radius: 1,
            eps: 400,
        };
        const q = collect(constant).at(-1)!.meta["q"] as Image;
        for (const row of q) {
            for (const value of row) expect(value).toBeCloseTo(7, 6);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        const cells = input.image.length * (input.image[0]?.length ?? 0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(cells);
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
