/** shortest-path-in-polygon-funnel.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./shortest-path-in-polygon-funnel";

describe("ShortestPathInPolygonFunnel", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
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

    it("bends around the reflex vertex instead of returning the blocked segment", () => {
        const polygon: Array<[number, number]> = [
            [0, 0],
            [4, 0],
            [4, 4],
            [2, 4],
            [2, 2],
            [0, 2],
        ];
        const start: [number, number] = [0.5, 0.5];
        const goal: [number, number] = [2.5, 3.5];
        const frames = [...mod.run({ polygon, start, goal })];
        const meta = frames[frames.length - 1]?.meta as { path: string[]; length: number };
        expect(meta.path).toEqual(["0.5,0.5", "2,2", "2.5,3.5"]);
        expect(meta.length).toBeCloseTo(Math.hypot(1.5, 1.5) + Math.hypot(0.5, 1.5), 9);
    });
});
