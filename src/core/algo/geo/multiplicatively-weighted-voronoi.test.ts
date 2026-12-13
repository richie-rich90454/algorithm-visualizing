/**
 * multiplicatively-weighted-voronoi.test.ts – Companion test for the weighted Voronoi grid.
 */

import { describe, expect, it } from "vitest";
import mod from "./multiplicatively-weighted-voronoi";

type Site = [number, number, number];

function finalFrame(input: unknown) {
    let last;
    for (const frame of mod.run(input)) {
        last = frame;
    }
    if (!last) throw new Error("no frames");
    return last;
}

describe("MultiplicativelyWeightedVoronoi", () => {
    it("yields well-formed frames", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
        expect(Array.isArray(first.value?.edges)).toBe(true);
        expect(first.value?.layout).toBe("grid");
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(6);
        }
    });

    it("assigns every sample to the site with the smallest weighted distance", () => {
        const input = mod.defaultInput as { sites: Site[]; cols: number; rows: number };
        const last = finalFrame(input);
        const owner = last.meta["owner"] as number[][];
        for (let row = 0; row < input.rows; row += 1) {
            for (let col = 0; col < input.cols; col += 1) {
                let bestSite = -1;
                let bestDistance = Infinity;
                for (let s = 0; s < input.sites.length; s += 1) {
                    const [sx, sy, w] = input.sites[s] as Site;
                    const d = Math.hypot(col - sx, row - sy) / w;
                    if (d < bestDistance) {
                        bestDistance = d;
                        bestSite = s;
                    }
                }
                expect(owner[row]?.[col]).toBe(bestSite);
            }
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
    });
});
