/**
 * loop-unrolling.test.ts - Independent index-multiset oracle, division counts,
 * frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./loop-unrolling";
import type { VisualFrame } from "@/types";

interface Input {
    body: string[];
    tripCount: number;
    factor: number;
}

const input = mod.defaultInput as Input;

function collect(value: unknown): VisualFrame[] {
    return [...mod.run(value)];
}

/** What the original loop executes: every index once, in order. */
function originalIndices(n: number): number[] {
    return Array.from({ length: n }, (_, index) => index);
}

/** Indices parsed back out of the emitted instruction labels. */
function emittedIndices(frames: VisualFrame[]): number[] {
    const last = frames.at(-1);
    const indices: number[] = [];
    for (const entity of last?.entities ?? []) {
        const match = /^i = (\d+):/.exec(entity.label);
        if (match) indices.push(Number(match[1]));
    }
    return indices.sort((a, b) => a - b);
}

describe("Loop unrolling", () => {
    it("executes every original iteration exactly once", () => {
        expect(emittedIndices(collect(input))).toEqual(originalIndices(input.tripCount));
    });

    it("derives full and remainder iterations from the division", () => {
        const last = collect(input).at(-1)!;
        expect(last.meta["full"]).toBe(Math.floor(input.tripCount / input.factor));
        expect(last.meta["remainder"]).toBe(input.tripCount % input.factor);
        expect(last.meta["bodyCopies"]).toBe(input.tripCount);
    });

    it("needs no remainder loop when the factor divides the trip count", () => {
        const frames = collect({ body: ["x"], tripCount: 6, factor: 3 });
        expect(emittedIndices(frames)).toEqual(originalIndices(6));
        expect(frames.at(-1)!.meta["remainder"]).toBe(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
