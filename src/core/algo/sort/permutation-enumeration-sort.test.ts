/**
 * permutation-enumeration-sort.test.ts – Property tests for Permutation
 * Enumeration Sort.
 *
 * The final permutation must be sorted and must contain exactly the input
 * multiset. The run must be deterministic and must terminate.
 */

import { describe, expect, it } from "vitest";
import permutationEnumerationSort from "./permutation-enumeration-sort";

function drain(input: unknown) {
    return [...permutationEnumerationSort.run(input)];
}

function finalValues(frames: ReturnType<typeof drain>): number[] {
    const last = frames[frames.length - 1];
    return last ? last.entities.map((entity) => Number(entity.label)) : [];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

describe("PermutationEnumerationSort", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(permutationEnumerationSort.defaultInput);
        const pseudo = permutationEnumerationSort.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("array");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(20000);
    });

    it("is deterministic", () => {
        const first = drain(permutationEnumerationSort.defaultInput);
        const second = drain(permutationEnumerationSort.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("finds a sorted permutation of the input", () => {
        const cases = [[4, 2, 6, 1, 5, 3], [3, 1, 2], [1, 2, 3], [5, 5, 1], [2], []];

        for (const input of cases) {
            const output = finalValues(drain(input));
            expect(output).toEqual([...input].sort((a, b) => a - b));
            expect([...output].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
        }
    });
});
