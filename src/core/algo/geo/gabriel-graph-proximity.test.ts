/** gabriel-graph-proximity.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./gabriel-graph-proximity";

describe("GabrielGraphProximity", () => {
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

    it("matches the closed-disk definition of the Gabriel graph", () => {
        const points: Array<[number, number]> = [
            [0, 0],
            [2, 0],
            [1, 1],
            [3, 1],
        ];
        const expected: string[] = [];
        for (let i = 0; i < points.length; i += 1) {
            for (let j = i + 1; j < points.length; j += 1) {
                const [ax, ay] = points[i]!;
                const [bx, by] = points[j]!;
                const mx = (ax + bx) / 2;
                const my = (ay + by) / 2;
                const r2 = ((ax - bx) ** 2 + (ay - by) ** 2) / 4;
                const blocked = points.some(
                    ([px, py], k) =>
                        k !== i && k !== j && (px - mx) ** 2 + (py - my) ** 2 <= r2 + 1e-9,
                );
                if (!blocked) expected.push(`${i}-${j}`);
            }
        }
        const frames = [...mod.run({ points })];
        const final = frames[frames.length - 1]!;
        expect((final.meta["edges"] as string[]).slice().sort()).toEqual(expected.sort());
    });
});
