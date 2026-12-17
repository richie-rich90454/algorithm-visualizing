/**
 * adjacency-set.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./adjacency-set";

describe("AdjacencySet", () => {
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

    it("matches hand-computed undirected membership", () => {
        const frames = [
            ...mod.run({
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                ],
                queries: [
                    ["A", "B"],
                    ["A", "C"],
                    ["C", "B"],
                ],
            }),
        ];
        const final = frames.at(-1)!;
        // A-B and C-B hit (undirected), A-C misses.
        expect(final.description).toBe("2 of 3 edge tests hit.");
        expect(final.meta.edgeTests).toBe(2);
        const lastQuery = frames.at(-2)!;
        expect(lastQuery.description).toContain("Edge C–B exists");
        expect(frames[1]!.entities.length).toBe(2);
    });
});
