/** successive-parabolic-interpolation.test.ts - Dense-grid oracle, exact quadratic, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./successive-parabolic-interpolation";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function evaluate(coefficients: number[], x: number): number {
    let value = 0;
    for (const coefficient of coefficients) value = value * x + coefficient;
    return value;
}

/** Independent oracle: brute-force the minimum on a dense grid. */
function gridMinimum(coefficients: number[], a: number, b: number): number {
    const samples = 100000;
    let best = a;
    let bestValue = Infinity;
    for (let i = 0; i <= samples; i += 1) {
        const x = a + ((b - a) * i) / samples;
        const value = evaluate(coefficients, x);
        if (value < bestValue) {
            bestValue = value;
            best = x;
        }
    }
    return best;
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(typeof frame.meta.x1).toBe("number");
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThanOrEqual(3);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
        });
    });
}

describe("SuccessiveParabolicInterpolation", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        assertFrameShape(collect(mod.defaultInput));
    });

    it("agrees with a dense-grid oracle on the default quartic", () => {
        const coefficients = [0.2, -1.6, 5.8, -10.4, 7.2];
        const last = collect(mod.defaultInput).at(-1)!;
        const oracle = gridMinimum(coefficients, 0, 5);
        expect(Math.abs((last.meta.x1 as number) - oracle)).toBeLessThan(0.01);
    });

    it("lands exactly on the vertex of a quadratic", () => {
        const last = collect({ coefficients: [1, -6, 9], a: 0, b: 5, iterations: 6 }).at(-1)!;
        expect(Math.abs((last.meta.x1 as number) - 3)).toBeLessThan(1e-6);
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.x1)).toEqual(second.map((frame) => frame.meta.x1));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([0, 1, 2, 3, 4, 5]);
    });
});
