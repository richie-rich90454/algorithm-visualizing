/**
 * rectangle-union-klee-measure-sweep.test.ts – Minimum viable test.
 */
import { describe, expect, it } from "vitest";
import klee from "./rectangle-union-klee-measure-sweep";

describe("RectangleUnionKleeMeasureSweep", () => {
    it("yields at least one frame", () => {
        const generator = klee.run(klee.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = klee.run(klee.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("computes the exact union area of the default rectangles", () => {
        const frames = [...klee.run(klee.defaultInput)];
        const last = frames[frames.length - 1];
        expect(Number(last?.meta.area)).toBe(9);
    });
});
