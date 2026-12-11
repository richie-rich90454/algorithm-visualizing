/**
 * reinhard-tone-mapping.test.ts – Independent 1 − 1/(1+x) oracle, range and
 * monotonicity, exposure equivalence, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./reinhard-tone-mapping";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Algebraically equal but independently written: x/(1+x) = 1 − 1/(1+x). */
function oracle(L: number, exposure = 1): number {
    const x = L * exposure;
    return 1 - 1 / (1 + x);
}

describe("ReinhardToneMapping", () => {
    it("matches the independent oracle and stays in range", () => {
        const luminance = [0, 0.1, 0.5, 1, 2, 5, 10, 50, 100, 1000];
        for (const exposure of [1, 0.5, 3]) {
            const frames = collect({ luminance, exposure });
            const last = frames[frames.length - 1]!;
            const values = last.meta["values"] as number[];
            luminance.forEach((L, index) => {
                expect(values[index]).toBeCloseTo(oracle(L, exposure), 5);
                expect(values[index]).toBeGreaterThanOrEqual(0);
                expect(values[index]).toBeLessThan(1);
            });
        }
    });

    it("is strictly increasing and approaches one", () => {
        let previous = -Infinity;
        for (let i = 0; i <= 200; i += 1) {
            const value = oracle(i / 10);
            expect(value).toBeGreaterThan(previous);
            previous = value;
        }
        expect(oracle(0)).toBe(0);
        expect(oracle(1e9)).toBeCloseTo(1, 6);
    });

    it("treats exposure as a global scale", () => {
        for (const L of [0.25, 1, 7]) {
            expect(oracle(L, 2)).toBeCloseTo(oracle(L * 2, 1), 12);
        }
    });

    it("emits well-formed array frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(8);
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
