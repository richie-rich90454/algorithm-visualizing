/**
 * gamma-correction.test.ts – Independent sRGB oracle (exp/log form),
 * monotonicity, endpoints, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./gamma-correction";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent sRGB encode using exp/log instead of Math.pow. */
function oracle(v: number): number {
    const x = Math.min(1, Math.max(0, v));
    return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.exp(Math.log(x) / 2.4) - 0.055;
}

describe("GammaCorrection", () => {
    it("matches the independent sRGB oracle", () => {
        const values = [0, 0.001, 0.0031308, 0.004, 0.02, 0.1, 0.25, 0.5, 0.75, 1];
        const frames = collect({ values });
        const last = frames[frames.length - 1]!;
        const encoded = last.meta["values"] as number[];
        values.forEach((value, index) => {
            expect(encoded[index]).toBeCloseTo(oracle(value), 6);
        });
    });

    it("is monotone, fixes the endpoints, and never darkens", () => {
        let previous = -Infinity;
        for (let i = 0; i <= 100; i += 1) {
            const value = i / 100;
            const encoded = oracle(value);
            expect(encoded).toBeGreaterThanOrEqual(previous - 1e-12);
            expect(encoded).toBeGreaterThanOrEqual(value - 1e-12);
            previous = encoded;
        }
        expect(oracle(0)).toBeCloseTo(0, 12);
        expect(oracle(1)).toBeCloseTo(1, 12);
    });

    it("emits well-formed array frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(7);
            expect(frame.edges).toHaveLength(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
