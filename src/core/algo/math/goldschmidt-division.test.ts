/** Closed-form error oracle, quotient check, frame shape, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./goldschmidt-division";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Goldschmidt Division", () => {
    for (const input of [
        { numerator: 22, denominator: 7, iterations: 6 },
        { numerator: -9, denominator: 4, iterations: 5 },
        { numerator: 5, denominator: 0.5, iterations: 6 },
        { numerator: 3, denominator: -8, iterations: 5 },
    ]) {
        it(`divides ${input.numerator} by ${input.denominator}`, () => {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const expected = input.numerator / input.denominator;
            const start = frames[0]?.meta["denominator"] as number;
            const iterations = input.iterations;
            const final = frames[frames.length - 1]?.meta;

            expect(start).toBeGreaterThanOrEqual(1);
            expect(start).toBeLessThan(2);
            const predicted = 1 - Math.pow(1 - start, Math.pow(2, iterations));
            expect(final?.["denominator"] as number).toBeCloseTo(predicted, 8);
            expect(final?.["quotient"] as number).toBeCloseTo(expected, 6);
            expect((final?.["numerator"] as number) / (final?.["denominator"] as number)).toBeCloseTo(expected, 6);
        });
    }

    it("handles a zero denominator without throwing", () => {
        const frames = [...mod.run({ numerator: 7, denominator: 0, iterations: 4 })];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["quotient"] as number).toBeCloseTo(7, 6);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
