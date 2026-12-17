/**
 * blitsort.test.ts - Correctness, frame-shape and determinism checks for Blitsort.
 */

import { describe, expect, it } from "vitest";
import blitsort from "./blitsort";

function framesFor(input: number[]) {
    return [...blitsort.run(input)];
}

const finalValues = (input: number[]) => {
    const frames = framesFor(input);
    return frames[frames.length - 1]?.entities.map((entity) => entity.value);
};

describe("Blitsort", () => {
    it("matches the reference sort on many random arrays", () => {
        let seed = 314159265;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 80; t += 1) {
            const len = rand() % 40;
            const arr = Array.from({ length: len }, () => (rand() % 60) - 30);
            const expected = [...arr].sort((a, b) => a - b);
            expect(finalValues(arr)).toEqual(expected);
        }
    });

    it("handles empty, singleton, duplicate-heavy and presorted inputs", () => {
        expect(finalValues([])).toEqual([]);
        expect(finalValues([42])).toEqual([42]);
        expect(finalValues([3, 1, 3, 1, 2, 2])).toEqual([1, 1, 2, 2, 3, 3]);
        expect(finalValues([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toEqual([
            1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
        ]);
        expect(finalValues([20, 19, 18, 17, 16, 15, 14, 13, 12])).toEqual([
            12, 13, 14, 15, 16, 17, 18, 19, 20,
        ]);
    });

    it("emits well-formed frames, references every pseudocode line and terminates", () => {
        const frames = framesFor(blitsort.defaultInput as number[]);
        expect(frames.length).toBeGreaterThan(2);
        const lineCount = blitsort.pseudocode?.length ?? 0;
        const seenLines = new Set<number>();
        for (let i = 0; i < frames.length; i += 1) {
            const frame = frames[i];
            expect(frame).toBeDefined();
            expect(frame.stepNumber).toBe(i);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.layout).toBe("array");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            seenLines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^bar-/);
                expect(entity.type).toBe("bar");
                expect(typeof entity.value).toBe("number");
            }
        }
        expect(seenLines.size).toBe(lineCount);
    });

    it("is deterministic for the same input", () => {
        const input = [9, 3, 7, 1, 8, 2, 6, 4, 5, 12, 11, 10];
        expect(JSON.stringify(framesFor(input))).toBe(JSON.stringify(framesFor(input)));
    });
});
