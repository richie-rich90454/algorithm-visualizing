/**
 * squares-of-sorted-array.test.ts – Companion test for Squares of a Sorted
 * Array.
 *
 * The oracle squares every value and hands the result to the built-in sort,
 * which is independent of the module's two-pointer merge.
 */

import { describe, expect, it } from "vitest";
import mod from "./squares-of-sorted-array";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function bruteForce(values: number[]): number[] {
    return values.map((value) => value * value).sort((a, b) => a - b);
}

const CASES: number[][] = [
    [-4, -1, 0, 3, 10],
    [],
    [0],
    [-3, -2, -1],
    [1, 2, 3],
    [-5, -5, 5, 5],
    [-10, -7, -3, 0, 2, 8, 9],
    [3, -1, 4, -2],
];

describe("Squares of a Sorted Array", () => {
    it("agrees with the square-then-sort oracle", () => {
        for (const values of CASES) {
            const frames = collect(values);
            const last = frames[frames.length - 1];
            expect(last?.meta.result, JSON.stringify(values)).toEqual(bruteForce(values));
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

    it("terminates on empty and single-element arrays", () => {
        for (const input of [[], [7]]) {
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
