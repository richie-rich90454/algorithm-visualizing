/**
 * operator-strength-reduction.test.ts - The replacement is checked against a
 * closed-form oracle, plus frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./operator-strength-reduction";
import type { VisualFrame } from "@/types";

interface Input {
    start: number;
    step: number;
    count: number;
    factor: number;
}

/** Closed form: after k iterations i = start + k*step and t = i * factor. */
function expected({ start, step, count, factor }: Input): number[] {
    return Array.from({ length: count }, (_, k) => (start + k * step) * factor);
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Operator strength reduction", () => {
    const input = mod.defaultInput as Input;

    it("keeps the replacement equal to the multiply on every iteration", () => {
        const last = drain(input).at(-1)!;
        const tValues = last.meta["tValues"] as number[];
        const originals = last.meta["originals"] as number[];
        const oracle = expected(input);
        expect(originals).toEqual(oracle);
        expect(tValues).toEqual(oracle);
    });

    it("verifies every iteration", () => {
        const last = drain(input).at(-1)!;
        expect(last.meta["verified"]).toEqual([...Array(input.count).keys()]);
        expect(last.meta["replaced"]).toBe(input.count);
    });

    it("tracks the induction variable and the increment independently", () => {
        const last = drain(input).at(-1)!;
        const iValues = last.meta["iValues"] as number[];
        const tValues = last.meta["tValues"] as number[];
        iValues.forEach((i, k) => expect(i).toBe(input.start + k * input.step));
        for (let k = 1; k < tValues.length; k += 1) {
            expect((tValues[k] as number) - (tValues[k - 1] as number)).toBe(input.factor * input.step);
        }
    });

    it("still matches with a negative step", () => {
        const negative: Input = { start: 20, step: -4, count: 6, factor: 3 };
        const last = drain(negative).at(-1)!;
        expect(last.meta["originals"]).toEqual(expected(negative));
        expect(last.meta["tValues"]).toEqual(expected(negative));
        expect(last.meta["replaced"]).toBe(negative.count);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.count);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
