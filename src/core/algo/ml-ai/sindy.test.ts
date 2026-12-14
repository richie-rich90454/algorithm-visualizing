/**
 * sindy.test.ts - Recovery of the true system, frames, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sindy";
import type { VisualFrame } from "@/types";

interface SindyInput {
    system: { a: number; b: number; c: number; d: number };
    threshold: number;
}

function checkFrames(frames: VisualFrame[], pseudoLength: number): void {
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(12);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudoLength);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < pseudoLength; line += 1) expect(seen.has(line)).toBe(true);
}

describe("SINDy", () => {
    it("recovers the true linear system from the default trajectory", () => {
        const input = mod.defaultInput as SindyInput;
        const frames = [...mod.run(input)];
        checkFrames(frames, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]!;
        const coefficients = final.meta["coefficients"] as number[][];
        const [coefX, coefY] = coefficients;
        expect(coefX![1]).toBeCloseTo(input.system.a, 1);
        expect(coefX![2]).toBeCloseTo(input.system.b, 1);
        expect(coefY![1]).toBeCloseTo(input.system.c, 1);
        expect(coefY![2]).toBeCloseTo(input.system.d, 1);
        for (const term of [0, 3, 4, 5]) {
            expect(Math.abs(coefX![term]!)).toBeLessThan(input.threshold);
            expect(Math.abs(coefY![term]!)).toBeLessThan(input.threshold);
        }
        const active = final.meta["activeTerms"] as string[][];
        expect(active[0]).toEqual(["x", "y"]);
        expect(active[1]).toEqual(["x", "y"]);
    });

    it("keeps every discarded coefficient exactly zero", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const coefficients = final.meta["coefficients"] as number[][];
        for (const row of coefficients) {
            for (const term of [0, 3, 4, 5]) expect(row[term]).toBe(0);
        }
    });

    it("produces identical frames on repeated runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
