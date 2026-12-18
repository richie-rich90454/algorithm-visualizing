/**
 * cubesort.test.ts - Correctness, frame-shape and determinism checks for Cubesort.
 */

import { describe, expect, it } from "vitest";
import cubesort from "./cubesort";

function framesFor(input: number[]) {
    return [...cubesort.run(input)];
}

const finalValues = (input: number[]) => {
    const frames = framesFor(input);
    return frames[frames.length - 1]?.entities.map((entity) => entity.value);
};

describe("Cubesort", () => {
    it("matches the reference sort on many random arrays", () => {
        let seed = 987654321;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 80; t += 1) {
            const len = rand() % 26;
            const arr = Array.from({ length: len }, () => (rand() % 50) - 25);
            const expected = [...arr].sort((a, b) => a - b);
            expect(finalValues(arr)).toEqual(expected);
        }
    });

    it("handles empty, singleton and duplicate-heavy inputs", () => {
        expect(finalValues([])).toEqual([]);
        expect(finalValues([42])).toEqual([42]);
        expect(finalValues([3, 3, 3, 1, 1, 2])).toEqual([1, 1, 2, 3, 3, 3]);
    });

    it("emits well-formed frames, references every pseudocode line and terminates", () => {
        const frames = framesFor([9, 4, 7, 1, 8, 2, 6, 3, 5]);
        expect(frames.length).toBeGreaterThan(2);
        const lineCount = cubesort.pseudocode?.length ?? 0;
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
        const input = [5, 1, 4, 2, 8, 3];
        expect(JSON.stringify(framesFor(input))).toBe(JSON.stringify(framesFor(input)));
    });
});
