/**
 * bresenham-line-rasterization.test.ts – Hand-computed pixel oracle.
 */
import { describe, expect, it } from "vitest";
import mod from "./bresenham-line-rasterization";

function pixels(input: unknown): string[] {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!.meta.pixels as string[];
}

function parse(list: string[]): Array<[number, number]> {
    return list.map((p) => p.split(",").map(Number) as [number, number]);
}

describe("BresenhamLineRasterization", () => {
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

    it("rasterizes the documented shallow line pixel for pixel", () => {
        expect(pixels({ from: [0, 0], to: [5, 3] })).toEqual([
            "0,0",
            "1,1",
            "2,1",
            "3,2",
            "4,2",
            "5,3",
        ]);
    });

    it("rasterizes a steep line pixel for pixel", () => {
        expect(pixels({ from: [0, 0], to: [3, 5] })).toEqual([
            "0,0",
            "1,1",
            "1,2",
            "2,3",
            "2,4",
            "3,5",
        ]);
    });

    it("produces an 8-connected staircase between the endpoints", () => {
        const from: [number, number] = [2, 1];
        const to: [number, number] = [-3, 4];
        const pts = parse(pixels({ from, to }));
        expect(pts[0]).toEqual(from);
        expect(pts[pts.length - 1]).toEqual(to);
        for (let i = 1; i < pts.length; i += 1) {
            expect(Math.abs(pts[i]![0] - pts[i - 1]![0])).toBeLessThanOrEqual(1);
            expect(Math.abs(pts[i]![1] - pts[i - 1]![1])).toBeLessThanOrEqual(1);
            expect(pts[i]).not.toEqual(pts[i - 1]);
        }
    });
});
