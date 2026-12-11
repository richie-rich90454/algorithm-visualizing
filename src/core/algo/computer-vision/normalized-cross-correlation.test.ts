/**
 * normalized-cross-correlation.test.ts – Independent NCC oracle, score bound,
 * flat-template edge case, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./normalized-cross-correlation";
import type { VisualFrame } from "@/types";

type Image = number[][];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function mean(values: number[]): number {
    return values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
}

/** Independent NCC sweep with explicit nested loops. */
function oracleNcc(
    image: Image,
    template: Image,
): { score: number; row: number; col: number } {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const th = template.length;
    const tw = template[0]?.length ?? 0;
    const templateValues = template.flat();
    const tMean = mean(templateValues);
    const tEnergy = templateValues.reduce((sum, value) => sum + (value - tMean) ** 2, 0);

    let best = -2;
    let bestRow = 0;
    let bestCol = 0;
    for (let r = 0; r + th <= rows; r += 1) {
        for (let c = 0; c + tw <= cols; c += 1) {
            const window: number[] = [];
            for (let dr = 0; dr < th; dr += 1) {
                for (let dc = 0; dc < tw; dc += 1) {
                    window.push(image[r + dr]?.[c + dc] ?? 0);
                }
            }
            const wMean = mean(window);
            let numerator = 0;
            let wEnergy = 0;
            for (let i = 0; i < window.length; i += 1) {
                const value = window[i] ?? 0;
                const templateValue = templateValues[i] ?? 0;
                numerator += (value - wMean) * (templateValue - tMean);
                wEnergy += (value - wMean) ** 2;
            }
            const denominator = Math.sqrt(Math.max(0, wEnergy) * Math.max(0, tEnergy));
            const score = denominator > 0 ? numerator / denominator : 0;
            if (score > best) {
                best = score;
                bestRow = r;
                bestCol = c;
            }
        }
    }
    return { score: best, row: bestRow, col: bestCol };
}

describe("NormalizedCrossCorrelation", () => {
    const { image, template } = mod.defaultInput as { image: Image; template: Image };

    it("finds the same best placement as a brute-force sweep", () => {
        const expected = oracleNcc(image, template);
        const last = collect(mod.defaultInput).at(-1)!;
        expect(Number(last.meta["bestRow"])).toBe(expected.row);
        expect(Number(last.meta["bestCol"])).toBe(expected.col);
        expect(Number(last.meta["score"])).toBeCloseTo(expected.score, 9);
    });

    it("keeps every score within the unit interval", () => {
        const frames = collect(mod.defaultInput);
        for (const frame of frames) {
            if (frame.meta["score"] !== undefined) {
                const score = Number(frame.meta["score"]);
                expect(score).toBeGreaterThanOrEqual(-1 - 1e-9);
                expect(score).toBeLessThanOrEqual(1 + 1e-9);
            }
        }
    });

    it("scores a constant template as zero everywhere", () => {
        const flat: Image = [
            [2, 2],
            [2, 2],
        ];
        const last = collect({ image, template: flat }).at(-1)!;
        expect(Number(last.meta["score"])).toBe(0);
        expect(Number(last.meta["bestRow"])).toBe(0);
        expect(Number(last.meta["bestCol"])).toBe(0);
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
