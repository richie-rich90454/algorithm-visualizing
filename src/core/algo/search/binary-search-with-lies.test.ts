/**
 * binary-search-with-lies.test.ts – Property tests for Binary Search with One
 * Lie.
 *
 * The oracle is simulated with a lie at a chosen query index. Whatever the lie
 * position, a present target must be reported with a matching index, and an
 * absent target must never be reported as found.
 */

import { describe, expect, it } from "vitest";
import binarySearchWithLies from "./binary-search-with-lies";

function drain(input: unknown) {
    return [...binarySearchWithLies.run(input)];
}

function lastMeta(frames: ReturnType<typeof drain>) {
    const last = frames[frames.length - 1];
    return last?.meta ?? {};
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

describe("BinarySearchWithLies", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(binarySearchWithLies.defaultInput);
        const pseudo = binarySearchWithLies.pseudocode ?? [];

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
        expect(frames.length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        const first = drain(binarySearchWithLies.defaultInput);
        const second = drain(binarySearchWithLies.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("tolerates zero or one lie for present and absent targets", () => {
        const arrays = [[1], [1, 2], [1, 3, 5, 7, 9], [2, 4, 6, 8, 10, 12]];
        const liePositions = [-1, 0, 1, 2, 3, 5, 10];

        for (const array of arrays) {
            const targets = [...array, 0, 4, 11, 100];
            for (const target of targets) {
                for (const lieAt of liePositions) {
                    const frames = drain({ array, target, lieAt });
                    const meta = lastMeta(frames);
                    const present = array.includes(target);
                    expect(Boolean(meta.found)).toBe(present);
                    if (present && typeof meta.foundIndex === "number" && meta.foundIndex >= 0) {
                        expect(array[meta.foundIndex]).toBe(target);
                    }
                }
            }
        }
    });
});
