/**
 * booth-minimal-rotation.test.ts – Minimum viable test for Booth's algorithm.
 */

import { describe, expect, it } from "vitest";
import boothMinimalRotation from "./booth-minimal-rotation";

describe("BoothMinimalRotation", () => {
    it("yields at least one frame", () => {
        const generator = boothMinimalRotation.run(boothMinimalRotation.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finds the lexicographically smallest rotation", () => {
        for (const text of ["cbbbaaa", "abab", "aaaa", "ba", "a", "", "banana"]) {
            const frames = [...boothMinimalRotation.run({ text })];
            const last = frames[frames.length - 1]!;
            const rotations =
                text.length === 0
                    ? [""]
                    : Array.from(
                          { length: text.length },
                          (_, i) => text.slice(i) + text.slice(0, i),
                      );
            const expected = rotations.reduce((min, rotation) => (rotation < min ? rotation : min));
            expect(last.meta.minimalLen).toBe(expected.length);
            const best = last.meta.best as number;
            expect(text.slice(best) + text.slice(0, best), text).toBe(expected);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = boothMinimalRotation.run(boothMinimalRotation.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
