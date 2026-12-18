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

/** What the original loop executes: the whole body on every iteration, in order. */
function originalOperations(body: string[], n: number): string[] {
    const operations: string[] = [];
    for (let index = 0; index < n; index += 1) {
        for (const statement of body) operations.push(`${index}:${statement}`);
    }
    return operations;
}

/** Body operations parsed back out of the emitted instruction labels, in order. */
function emittedOperations(frames: VisualFrame[]): string[] {
    const operations: string[] = [];
    for (const entity of frames.at(-1)?.entities ?? []) {
        const match = /^i = (\d+): (.*)$/.exec(entity.label);
        if (match) operations.push(`${match[1]}:${match[2]}`);
    }
    return operations;
}

describe("Loop unrolling", () => {
    it("executes every original body operation exactly once, in order", () => {
        expect(emittedOperations(collect(input))).toEqual(
            originalOperations(input.body, input.tripCount),
        );
    });

    it("derives full and remainder iterations from the division", () => {
        const last = collect(input).at(-1)!;
        expect(last.meta["full"]).toBe(Math.floor(input.tripCount / input.factor));
        expect(last.meta["remainder"]).toBe(input.tripCount % input.factor);
        expect(last.meta["bodyCopies"]).toBe(input.tripCount * input.body.length);
    });

    it("needs no remainder loop when the factor divides the trip count", () => {
        const frames = collect({ body: ["x"], tripCount: 6, factor: 3 });
        expect(emittedOperations(frames)).toEqual(originalOperations(["x"], 6));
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
