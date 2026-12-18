/**
 * min-cut.test.ts – Minimum viable test for Min Cut.
 */

import { describe, expect, it } from "vitest";
import minCut from "./min-cut";

describe("MinCut", () => {
    it("yields at least one frame", () => {
        const generator = minCut.run(minCut.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = minCut.run(minCut.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("finds the hand-checked min cut 5 (S→{A,B} crosses 3+2)", () => {
        const frames = [...minCut.run(minCut.defaultInput)];
        const last = frames.at(-1)!;
        expect(last.meta?.cutCapacity).toBe(5);
        expect(last.meta?.flow).toBe(5);
    });
});
