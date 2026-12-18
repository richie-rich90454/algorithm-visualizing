/** hierarchical-agglomerative-clustering.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./hierarchical-agglomerative-clustering";

describe("HierarchicalAgglomerativeClustering", () => {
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

    it("splits the default points into the two nearest-pair clusters", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const clusters = (final.meta.clusters as string[]).map((c) =>
            c
                .split(",")
                .map(Number)
                .sort((a, b) => a - b),
        );
        const key = (c: number[]) => c.join(",");
        expect(clusters.map(key).sort()).toEqual(["0,1", "2,3"]);
    });
});
