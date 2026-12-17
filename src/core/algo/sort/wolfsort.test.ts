/**
 * wolfsort.test.ts - Correctness, frame-shape and determinism checks for Wolfsort.
 */

import { describe, expect, it } from "vitest";
import wolfsort from "./wolfsort";

function framesFor(input: number[]) {
    return [...wolfsort.run(input)];
}

const finalValues = (input: number[]) => {
    const frames = framesFor(input);
    return frames[frames.length - 1]?.entities.map((entity) => entity.value);
};

describe("Wolfsort", () => {
    it("matches the reference sort on many random arrays", () => {
        let seed = 246813579;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 80; t += 1) {
            const len = rand() % 28;
            const arr = Array.from({ length: len }, () => (rand() % 2000) - 1000);
            const expected = [...arr].sort((a, b) => a - b);
            expect(finalValues(arr)).toEqual(expected);
        }
    });

    it("handles empty, singleton, negative and duplicate-heavy inputs", () => {
        expect(finalValues([])).toEqual([]);
        expect(finalValues([42])).toEqual([42]);
        expect(finalValues([-5, -1000, 7, -5, 0])).toEqual([-1000, -5, -5, 0, 7]);
        expect(finalValues([4, 4, 4, 4])).toEqual([4, 4, 4, 4]);
    });

    it("emits well-formed frames, references every pseudocode line and terminates", () => {
        const frames = framesFor([900, 12, 400, 3, 250, 61, 700, 128]);
        expect(frames.length).toBeGreaterThan(2);
        const lineCount = wolfsort.pseudocode?.length ?? 0;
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
        const input = [512, 4, 300, 88, 17, 640];
        expect(JSON.stringify(framesFor(input))).toBe(JSON.stringify(framesFor(input)));
    });
});
