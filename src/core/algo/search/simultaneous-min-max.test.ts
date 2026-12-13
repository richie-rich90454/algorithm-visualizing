/**
 * simultaneous-min-max.test.ts – Companion test for Simultaneous Min/Max.
 *
 * Checks frame shape and pseudocode coverage, the result against an
 * independent Math.min/Math.max oracle, the optimal comparison bound,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import module from "./simultaneous-min-max";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

describe("SimultaneousMinMax", () => {
    it("emits well-shaped frames covering every pseudocode line", () => {
        const frames = collect(module.defaultInput);
        const lines = module.pseudocode?.length ?? 0;
        expect(lines).toBeGreaterThanOrEqual(5);
        const seen = new Set<number>();

        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("array");
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(9);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
        });

        expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: lines }, (_, i) => i));
    });

    it("matches an independent oracle and respects the comparison bound", () => {
        const cases = [
            [7, 2, 9, 4, 1, 8, 5],
            [3, 3, 3, 3],
            [-2, 5],
            [1],
            [10, -4, 7, 0, 2],
            [0],
        ];
        for (const arr of cases) {
            const frames = collect(arr);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta.min).toBe(Math.min(...arr));
            expect(last.meta.max).toBe(Math.max(...arr));
            if (arr.length >= 2) {
                expect(last.meta.comparisons as number).toBeLessThanOrEqual(
                    3 * Math.floor(arr.length / 2) + 2,
                );
            }
        }
    });

    it("terminates quickly and is deterministic", () => {
        const first = collect(module.defaultInput);
        const second = collect(module.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
