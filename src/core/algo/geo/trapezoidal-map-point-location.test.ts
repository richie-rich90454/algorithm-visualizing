/**
 * trapezoidal-map-point-location.test.ts – Minimum viable test for Trapezoidal Map Point Location.
 */
import { describe, expect, it } from "vitest";
import mod from "./trapezoidal-map-point-location";

describe("TrapezoidalMapPointLocation", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("locates queries against an independent scan of the segments", () => {
        const segments: Array<[[number, number], [number, number]]> = [
            [
                [0, 0],
                [4, 0],
            ],
            [
                [0, 2],
                [4, 2],
            ],
        ];
        for (const q of [
            [2, 1],
            [2, 3],
            [2, -1],
        ] as Array<[number, number]>) {
            const frames = [...mod.run({ segments, query: q })];
            const last = frames[frames.length - 1]!;
            const ys = segments.map(
                ([p, r]) => p[1] + ((r[1] - p[1]) * (q[0] - p[0])) / (r[0] - p[0]),
            );
            const above = ys
                .map((y, i) => ({ i, y }))
                .filter((entry) => entry.y > q[1])
                .sort((u, v) => u.y - v.y)[0];
            expect(last.meta.face).toBe(above ? `below-s${above.i}` : "top-unbounded");
        }
    });

    it("clamps the slab for a query left of every wall", () => {
        const frames = [
            ...mod.run({
                segments: [
                    [
                        [0, 2],
                        [4, 2],
                    ],
                ],
                query: [-1, 2],
            }),
        ];
        const slabFrame = frames.find((frame) => frame.codeLineNumber === 3)!;
        expect(slabFrame.meta.slab).toBe(0);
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
