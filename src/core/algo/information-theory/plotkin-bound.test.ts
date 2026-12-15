/**
 * plotkin-bound.test.ts - Independent pairwise Hamming oracle, bound
 * inequalities, tight repetition code, degenerate sizes, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./plotkin-bound";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: nested loops over characters. */
function oracle(codewords: string[]): { distances: number[]; minDistance: number; average: number } {
    const distances: number[] = [];
    for (let a = 0; a < codewords.length; a += 1) {
        for (let b = a + 1; b < codewords.length; b += 1) {
            let distance = 0;
            const left = codewords[a] as string;
            const right = codewords[b] as string;
            for (let k = 0; k < left.length; k += 1) if (left[k] !== right[k]) distance += 1;
            distances.push(distance);
        }
    }
    const sum = distances.reduce((total, value) => total + value, 0);
    return {
        distances,
        minDistance: distances.length > 0 ? Math.min(...distances) : 0,
        average: distances.length > 0 ? sum / distances.length : 0,
    };
}

function checkFrames(frames: VisualFrame[], m: number, n: number): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(m);
        expect(frame.meta["cols"]).toBe(n);
        expect(frame.entities).toHaveLength(m * n);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Plotkin Bound", () => {
    const input = mod.defaultInput as { codewords: string[] };

    it("matches the independent pairwise Hamming oracle", () => {
        const frames = collect();
        checkFrames(frames, input.codewords.length, input.codewords[0]!.length);
        const expected = oracle(input.codewords);
        const last = frames.at(-1)!;
        expect(last.meta["distances"]).toEqual(expected.distances);
        expect(last.meta["minDistance"]).toBe(expected.minDistance);
        expect(last.meta["average"]).toBeCloseTo(expected.average, 9);
    });

    it("satisfies both bounds, tightly for the default code", () => {
        const last = collect().at(-1)!;
        expect(last.meta["averageHolds"]).toBe(true);
        expect(last.meta["strongerApplies"]).toBe(true);
        expect(last.meta["strongerHolds"]).toBe(true);
        expect(last.meta["maxMultiplicity"]).toBe(4);
    });

    it("is tight for the two-word repetition code", () => {
        const last = collect({ codewords: ["00000", "11111"] }).at(-1)!;
        expect(last.meta["minDistance"]).toBe(5);
        expect(last.meta["maxMultiplicity"]).toBe(2);
        expect(last.meta["strongerHolds"]).toBe(true);
    });

    it("handles a code below half distance and a single codeword", () => {
        const low = collect({ codewords: ["0000", "0011", "1100"] }).at(-1)!;
        expect(low.meta["strongerApplies"]).toBe(false);
        expect(low.meta["averageHolds"]).toBe(true);

        const single = collect({ codewords: ["0101"] }).at(-1)!;
        expect(single.meta["minDistance"]).toBe(0);
        expect(single.meta["average"]).toBe(0);
        expect(single.meta["averageBound"]).toBeNull();
        expect(single.meta["averageHolds"]).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.codewords.length, input.codewords[0]!.length);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
