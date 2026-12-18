import { describe, expect, it } from "vitest";
import optimalBst from "./optimal-bst";

describe("OptimalBst", () => {
    it("yields at least one frame", () => {
        const generator = optimalBst.run(optimalBst.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = optimalBst.run(optimalBst.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the brute-force optimum over all three-key BST shapes", () => {
        const { keys, freq } = optimalBst.defaultInput as { keys: string[]; freq: number[] };
        const final = [...optimalBst.run(optimalBst.defaultInput)].at(-1)!;
        // Depths of keys 0,1,2 for each of the five binary search tree shapes.
        const shapes = [
            [0, 1, 2],
            [0, 2, 1],
            [1, 0, 1],
            [1, 2, 0],
            [2, 1, 0],
        ];
        const costs = shapes.map((depths) =>
            depths.reduce((total, depth, i) => total + freq[i]! * (depth + 1), 0),
        );
        expect(final.meta["minCost"]).toBe(Math.min(...costs));
        expect(final.meta["root"]).toBe(keys[2]);
    });
});
