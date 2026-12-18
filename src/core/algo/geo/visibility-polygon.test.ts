/** visibility-polygon.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./visibility-polygon";

describe("VisibilityPolygon", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("hides a vertex behind a reflex corner of a non-convex polygon", () => {
        const polygon: Array<[number, number]> = [
            [0, 0],
            [4, 0],
            [4, 2],
            [2, 2],
            [2, 4],
            [0, 4],
        ];
        const frames = [...mod.run({ polygon, viewpoint: [3.5, 1] })];
        const final = frames[frames.length - 1]!;
        const visible = final.meta.visible as number[];
        expect(visible).toContain(0);
        expect(visible).not.toContain(5);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
