/**
 * lentz-algorithm.test.ts – Checks convergence against closed-form values.
 */

import { describe, expect, it } from "vitest";
import mod from "./lentz-algorithm";

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

describe("Lentz's Algorithm", () => {
    it("converges to the golden ratio", () => {
        const all = collect();
        const last = all[all.length - 1]!;
        expect(last.meta.converged).toBe(true);
        expect(Math.abs((last.meta.f as number) - (1 + Math.sqrt(5)) / 2)).toBeLessThan(1e-9);
    });

    it("converges to the square root of two", () => {
        const all = collect({
            b0: 1,
            a: new Array<number>(12).fill(1),
            b: new Array<number>(12).fill(2),
            epsilon: 1e-13,
            maxIterations: 20,
        });
        const last = all[all.length - 1]!;
        expect(Math.abs((last.meta.f as number) - Math.SQRT2)).toBeLessThan(1e-9);
    });

    it("emits well-formed, in-range, deterministic frames", () => {
        const first = collect();
        const second = collect();
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));

        const lines = new Set<number>();
        first.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
        expect(first.length).toBeLessThan(500);
    });
});
