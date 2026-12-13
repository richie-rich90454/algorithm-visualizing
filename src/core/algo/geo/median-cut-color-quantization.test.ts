/**
 * median-cut-color-quantization.test.ts - Median Cut.
 *
 * Checks the palette property: every entry is the rounded mean of exactly the
 * colors assigned to it, the reported error is recomputed from scratch, and
 * the error is monotone in the palette size. No module code is reused.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./median-cut-color-quantization";

type RGB = [number, number, number];

interface QuantInput {
    colors: RGB[];
    paletteSize: number;
}

function parseHex(value: string): RGB {
    const clean = value.replace("#", "");
    return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
    ];
}

function roundedMean(group: RGB[]): RGB {
    const sum = [0, 0, 0];
    for (const color of group) {
        sum[0] += color[0];
        sum[1] += color[1];
        sum[2] += color[2];
    }
    return [
        Math.round(sum[0]! / group.length),
        Math.round(sum[1]! / group.length),
        Math.round(sum[2]! / group.length),
    ];
}

function dist2(a: RGB, b: RGB): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThanOrEqual(2);
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? pc.length).toBeLessThan(pc.length);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(fs.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

/** Recompute the palette and error from the final frame and verify them. */
function analyze(input: QuantInput): { palette: RGB[]; error: number } {
    const fs = frames(input);
    shape(fs);
    const final = fs[fs.length - 1]!;
    const palette = (final.meta["palette"] as string[]).map(parseHex);
    const assignment = final.meta["assignment"] as number[];
    expect(assignment.length).toBe(input.colors.length);
    const groups: RGB[][] = palette.map(() => []);
    input.colors.forEach((color, index) => {
        const box = assignment[index] ?? 0;
        expect(box).toBeGreaterThanOrEqual(0);
        expect(box).toBeLessThan(palette.length);
        groups[box]!.push(color);
    });
    groups.forEach((group, box) => {
        expect(group.length).toBeGreaterThan(0);
        expect(palette[box]).toEqual(roundedMean(group));
    });
    const error = input.colors.reduce((sum, color, index) => sum + dist2(color, palette[assignment[index] ?? 0]!), 0);
    expect(final.meta["error"]).toBe(error);
    return { palette, error };
}

const DEFAULT_INPUT = mod.defaultInput as QuantInput;

describe("MedianCutColorQuantization", () => {
    it("builds a verified palette on the default colors", () => {
        const { palette, error } = analyze(DEFAULT_INPUT);
        expect(palette.length).toBe(Math.min(DEFAULT_INPUT.paletteSize, DEFAULT_INPUT.colors.length));
        expect(error).toBeGreaterThan(0);
    });

    it("never increases the error when the palette grows", () => {
        let previous = Number.POSITIVE_INFINITY;
        for (let k = 2; k <= 8; k += 1) {
            const { error } = analyze({ colors: DEFAULT_INPUT.colors, paletteSize: k });
            expect(error).toBeLessThanOrEqual(previous);
            previous = error;
        }
    });

    it("is exact once every color gets its own palette slot", () => {
        const input: QuantInput = { colors: DEFAULT_INPUT.colors, paletteSize: DEFAULT_INPUT.colors.length };
        const { palette, error } = analyze(input);
        expect(palette.length).toBe(input.colors.length);
        expect(error).toBe(0);
    });

    it("handles duplicate and single-channel colors", () => {
        const input: QuantInput = {
            colors: [
                [10, 10, 10],
                [10, 10, 10],
                [255, 0, 0],
                [0, 255, 0],
            ],
            paletteSize: 2,
        };
        const { error } = analyze(input);
        expect(error).toBeGreaterThanOrEqual(0);
    });

    it("is deterministic and terminates", () => {
        expect(frames(mod.defaultInput)).toEqual(frames(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
