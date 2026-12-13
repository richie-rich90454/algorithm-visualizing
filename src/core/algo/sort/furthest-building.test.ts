/**
 * furthest-building.test.ts - Correctness and frame-contract tests.
 *
 * The oracle repeats the greedy with a sorted list instead of a heap, so the
 * module's heap bookkeeping is checked against an independent structure.
 */

import { describe, expect, it } from "vitest";
import furthestBuilding from "./furthest-building";

function collect(input: unknown) {
    return [...furthestBuilding.run(input)];
}

/** Independent oracle: same exchange greedy, plain sorted array as the heap. */
function oracle(heights: number[], bricks: number, ladders: number): number {
    const climbs: number[] = [];
    let budget = bricks;
    let laddersLeft = ladders;
    let reach = 0;
    for (let i = 0; i + 1 < heights.length; i += 1) {
        const climb = (heights[i + 1] as number) - (heights[i] as number);
        if (climb <= 0) {
            reach = i + 1;
            continue;
        }
        climbs.push(climb);
        climbs.sort((a, b) => a - b);
        budget -= climb;
        while (budget < 0 && laddersLeft > 0) {
            budget += climbs.shift() as number;
            laddersLeft -= 1;
        }
        if (budget < 0) break;
        reach = i + 1;
    }
    return reach;
}

describe("Furthest Building", () => {
    it("matches the independent oracle on the default input", () => {
        const input = furthestBuilding.defaultInput as {
            heights: number[];
            bricks: number;
            ladders: number;
        };
        const frames = collect(input);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        expect(last.meta.reach).toBe(oracle(input.heights, input.bricks, input.ladders));
        expect(last.meta.reach).toBe(4);
    });

    it("matches the oracle on additional resource mixes", () => {
        const cases = [
            { heights: [4, 12, 2, 7, 3, 18, 20, 3, 19], bricks: 10, ladders: 2 },
            { heights: [1, 2, 3, 4], bricks: 100, ladders: 0 },
            { heights: [1, 5, 1, 5, 1], bricks: 0, ladders: 0 },
            { heights: [7, 7, 7], bricks: 0, ladders: 0 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            if (!last) throw new Error("no frames");
            expect(last.meta.reach).toBe(oracle(input.heights, input.bricks, input.ladders));
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const frames = collect(furthestBuilding.defaultInput);
        const lineCount = furthestBuilding.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toEqual([]);
            expect(Array.isArray(frame.meta.heap)).toBe(true);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(furthestBuilding.defaultInput).map((f) => f.codeLineNumber));
        const lineCount = furthestBuilding.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = JSON.stringify(collect(furthestBuilding.defaultInput));
        const second = JSON.stringify(collect(furthestBuilding.defaultInput));
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of furthestBuilding.run(furthestBuilding.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});
