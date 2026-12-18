/**
 * min-enclosing-rectangle-rotating.test.ts – Minimum viable test.
 */
import { describe, expect, it } from "vitest";
import rect from "./min-enclosing-rectangle-rotating";

describe("MinEnclosingRectangleRotating", () => {
    it("yields at least one frame", () => {
        const generator = rect.run(rect.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = rect.run(rect.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("finds the 2 x triangle-area rectangle for a right triangle", () => {
        const frames = [
            ...rect.run({
                points: [
                    [0, 0],
                    [4, 0],
                    [0, 3],
                ],
            }),
        ];
        // Min enclosing rectangle area of any triangle is twice its area: 2 * 6 = 12.
        expect(frames[frames.length - 1]!.meta.area).toBeCloseTo(12, 6);
    });
});
