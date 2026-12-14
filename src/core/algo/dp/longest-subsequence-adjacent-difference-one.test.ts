/**
 * longest-subsequence-adjacent-difference-one.test.ts - Exhaustive
 * subsequence oracle, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./longest-subsequence-adjacent-difference-one";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function brute(values: number[]): number {
    const n = values.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const seq: number[] = [];
        for (let i = 0; i < n; i += 1) {
            if (mask & (1 << i)) seq.push(values[i] as number);
        }
        let ok = true;
        for (let t = 1; t < seq.length; t += 1) {
            if (Math.abs(seq[t]! - seq[t - 1]!) !== 1) {
                ok = false;
                break;
            }
        }
        if (ok) best = Math.max(best, seq.length);
    }
    return best;
}

function finalAnswer(values: number[]): number {
    const frames = collect({ values });
    return Number(frames[frames.length - 1]?.meta["answer"]);
}

describe("LongestSubsequenceAdjacentDifferenceOne", () => {
    it("matches exhaustive subsequence enumeration", () => {
        const cases: number[][] = [
            [1, 3, 2, 4, 3, 5],
            [],
            [1],
            [1, 1, 1],
            [1, 2, 3, 4],
            [5, 4, 3, 2, 1],
            [1, 2, 1, 2],
            [-2, -1, 0, 1],
            [10, 1, 2, 3, 20],
            [3, 2, 3, 4, 3, 2, 1],
        ];
        for (const values of cases) {
            expect(finalAnswer(values)).toBe(brute(values));
        }
    });

    it("emits well-formed grid frames with every code line used", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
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
