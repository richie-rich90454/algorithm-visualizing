/**
 * madhava-leibniz.test.ts – Checks the alternating-series error bound and the
 * bracketing property against the true value of π.
 */

import { describe, expect, it } from "vitest";
import mod from "./madhava-leibniz";

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

describe("Madhava–Leibniz Series", () => {
    it("respects the alternating-series error bound", () => {
        for (const terms of [1, 4, 16, 33]) {
            const all = collect({ terms });
            const last = all[all.length - 1]!;
            const bound = 4 / (2 * terms + 1);
            expect(Math.abs((last.meta.pi as number) - Math.PI)).toBeLessThanOrEqual(bound + 1e-12);
            expect(last.meta.error as number).toBeLessThanOrEqual(bound + 1e-12);
        }
    });

    it("brackets π from alternating sides", () => {
        for (const terms of [3, 10, 25]) {
            const all = collect({ terms });
            const pi = all[all.length - 1]!.meta.pi as number;
            if (terms % 2 === 1) expect(pi).toBeGreaterThan(Math.PI);
            else expect(pi).toBeLessThan(Math.PI);
        }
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
