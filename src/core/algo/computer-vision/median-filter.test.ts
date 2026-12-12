/**
 * median-filter.test.ts – Independent median oracle, impulse removal, identity
 * at radius 0, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./median-filter";
import type { VisualFrame } from "@/types";

type Image = number[][];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

/** Independent median filter with an insertion sort of the window. */
function oracleMedian(image: Image, radius: number): Image {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const at = (r: number, c: number): number =>
        image[clamp(r, 0, rows - 1)]?.[clamp(c, 0, cols - 1)] ?? 0;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            const values: number[] = [];
            for (let dr = -radius; dr <= radius; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    values.push(at(r + dr, c + dc));
                }
            }
            for (let i = 1; i < values.length; i += 1) {
                const key = values[i] ?? 0;
                let j = i - 1;
                while (j >= 0 && (values[j] ?? 0) > key) {
                    values[j + 1] = values[j] ?? 0;
                    j -= 1;
                }
                values[j + 1] = key;
            }
            return values[Math.floor(values.length / 2)] ?? 0;
        }),
    );
}

function finalImage(frames: VisualFrame[], rows: number, cols: number): Image {
    const last = frames[frames.length - 1]!;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            const entity = last.entities.find((item) => item.id === `cell-${r}-${c}`);
            return Number(entity?.value ?? -1);
        }),
    );
}

describe("MedianFilter", () => {
    const { image, radius } = mod.defaultInput as { image: Image; radius: number };

    it("matches an independent median filter", () => {
        const frames = collect(mod.defaultInput);
        expect(finalImage(frames, image.length, image[0]?.length ?? 0)).toEqual(
            oracleMedian(image, radius),
        );
    });

    it("removes the isolated impulses", () => {
        const filtered = finalImage(collect(mod.defaultInput), image.length, image[0]?.length ?? 0);
        expect(image[1]?.[2]).toBe(90);
        expect(filtered[1]?.[2]).not.toBe(90);
        expect(image[3]?.[1]).toBe(95);
        expect(filtered[3]?.[1]).not.toBe(95);
    });

    it("is the identity at radius 0", () => {
        expect(finalImage(collect({ image, radius: 0 }), image.length, image[0]?.length ?? 0)).toEqual(
            image,
        );
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(image.length * (image[0]?.length ?? 0));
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
