/** sutherland-hodgman-polygon-clipping.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./sutherland-hodgman-polygon-clipping";

describe("SutherlandHodgmanPolygonClipping", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("clips the default triangle to the window with the expected area", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const verts = final.entities
            .filter((entity) => entity.id.startsWith("q-"))
            .map((entity) => [entity.x, entity.y] as [number, number]);
        expect(verts.length).toBe(5);
        for (const [x, y] of verts) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(4);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(4);
        }
        let twiceArea = 0;
        for (let i = 0; i < verts.length; i += 1) {
            const [x1, y1] = verts[i]!;
            const [x2, y2] = verts[(i + 1) % verts.length]!;
            twiceArea += x1 * y2 - x2 * y1;
        }
        expect(Math.abs(twiceArea) / 2).toBeCloseTo(6.5, 9);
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
