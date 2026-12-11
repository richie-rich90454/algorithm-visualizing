/**
 * longest-harmonious-subsequence.test.ts – Companion test for Longest
 * Harmonious Subsequence.
 *
 * The oracle is value-based: for every candidate low value it counts the
 * elements equal to low or low + 1, but only when both values exist. That is
 * independent of the module's sort-and-window approach.
 */

import { describe, expect, it } from "vitest";
import mod from "./longest-harmonious-subsequence";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function bruteForce(values: number[]): number {
    const unique = [...new Set(values)];
    let best = 0;
    for (const low of unique) {
        if (!unique.includes(low + 1)) continue;
        const count = values.filter((value) => value === low || value === low + 1).length;
        best = Math.max(best, count);
    }
    return best;
}

const CASES: number[][] = [
    [1, 3, 2, 2, 5, 2, 3, 7],
    [],
    [1],
    [1, 1, 1, 1],
    [1, 2, 3, 4, 5],
    [5, 4, 4, 3, 3, 3, 2, 2, 2, 2],
    [1, 2, 2, 1, 1, 3],
    [-2, -1, -1, 0, 5],
];

describe("Longest Harmonious Subsequence", () => {
    it("agrees with the value-counting oracle", () => {
        for (const values of CASES) {
            const frames = collect(values);
            const last = frames[frames.length - 1];
            expect(last?.meta.best, JSON.stringify(values)).toBe(bruteForce(values));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^bar-\d+$/);
                expect(entity.type).toBe("bar");
                expect(typeof entity.value).toBe("number");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty, uniform, and descending arrays", () => {
        for (const input of [[], [2, 2, 2], [9, 7, 5, 3, 1]]) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
