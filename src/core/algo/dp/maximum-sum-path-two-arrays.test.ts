/**
 * maximum-sum-path-two-arrays.test.ts - Independent segment-choice oracle,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-sum-path-two-arrays";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/**
 * Independent oracle: split both arrays at their shared values and enumerate
 * every choice of array for each stretch.
 */
function brute(a: number[], b: number[]): number {
    const common = [...new Set(a.filter((value) => b.includes(value)))].sort((x, y) => x - y);
    const bounds = [Number.NEGATIVE_INFINITY, ...common, Number.POSITIVE_INFINITY];
    const sumBetween = (values: number[], lo: number, hi: number): number =>
        values.filter((value) => value > lo && value < hi).reduce((total, value) => total + value, 0);
    const segA: number[] = [];
    const segB: number[] = [];
    for (let k = 0; k + 1 < bounds.length; k += 1) {
        segA.push(sumBetween(a, bounds[k]!, bounds[k + 1]!));
        segB.push(sumBetween(b, bounds[k]!, bounds[k + 1]!));
    }
    const commonSum = common.reduce((total, value) => total + value, 0);
    let best = Number.NEGATIVE_INFINITY;
    for (let mask = 0; mask < 1 << segA.length; mask += 1) {
        let total = commonSum;
        for (let k = 0; k < segA.length; k += 1) {
            total += mask & (1 << k) ? segB[k]! : segA[k]!;
        }
        best = Math.max(best, total);
    }
    return best;
}

function finalAnswer(a: number[], b: number[]): number {
    const frames = collect({ a, b });
    return Number(frames[frames.length - 1]?.meta["answer"]);
}

describe("MaximumSumPathTwoArrays", () => {
    it("matches exhaustive segment choices", () => {
        const cases: Array<[number[], number[]]> = [
            [[2, 4, 5, 8, 10], [4, 6, 8, 9]],
            [[1, 3, 5], [2, 3, 6]],
            [[], [1, 2]],
            [[1, 2], []],
            [[], []],
            [[1, 2, 3], [1, 2, 3]],
            [[1, 4, 7], [2, 5, 8]],
            [[2, 4, 6], [1, 3, 5]],
            [[1, 2, 5, 8], [2, 5, 9]],
        ];
        for (const [a, b] of cases) {
            expect(finalAnswer(a, b)).toBe(brute(a, b));
        }
    });

    it("emits well-formed grid frames with every code line used", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic across repeated runs", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
