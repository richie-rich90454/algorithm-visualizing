/**
 * paterson-stockmeyer.test.ts - Horner oracle, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./paterson-stockmeyer";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Independent oracle: plain Horner evaluation. */
function horner(coefficients: number[], x: number): number {
    let value = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) value = value * x + (coefficients[i] ?? 0);
    return value;
}

describe("PatersonStockmeyer", () => {
    it("matches Horner's rule", () => {
        const samples = [
            { coefficients: [1, -2, 3, 0, -1, 2], x: 2 },
            { coefficients: [5], x: 7 },
            { coefficients: [0, 1], x: -3 },
            { coefficients: [2, 0, 0, 0, 0, 0, 0, 1], x: 1.5 },
            { coefficients: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], x: -0.5 },
        ];
        for (const sample of samples) {
            const frames = collect(mod.run(sample));
            const value = Number(frames.at(-1)?.meta["value"]);
            expect(value).toBeCloseTo(horner(sample.coefficients, sample.x), 8);
        }
    });

    it("evaluates the default polynomial", () => {
        const frames = collect(mod.run(mod.defaultInput));
        expect(frames.at(-1)?.meta["value"]).toBe(57);
    });

    it("produces well-formed frames using every pseudocode line", () => {
        const frames = collect(mod.run(mod.defaultInput));
        const lineCount = mod.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = collect(generator);
        expect(generator.next().done).toBe(true);
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
