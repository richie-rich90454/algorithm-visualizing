/**
 * stoer-wagner-min-cut.test.ts – Brute-force global min cut, frames, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./stoer-wagner-min-cut";

interface Input {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

/** Independent oracle: enumerate every nontrivial subset, fixing vertex 0. */
function bruteGlobalMinCut(input: Input): number {
    const { vertices, edges } = input;
    const n = vertices.length;
    let best = Infinity;
    for (let mask = 1; mask < (1 << n) - 1; mask += 1) {
        if ((mask & 1) === 0) continue;
        const side = new Set(vertices.filter((_, i) => (mask & (1 << i)) !== 0));
        let weight = 0;
        for (const [u, v, w] of edges) {
            if (side.has(String(u)) !== side.has(String(v))) weight += w;
        }
        best = Math.min(best, weight);
    }
    return best;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Stoer-Wagner Min Cut", () => {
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
    it("matches an independent brute-force global min cut", () => {
        const inputs: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["0", "1", "2", "3", "4"],
                edges: [
                    ["0", "1", 4],
                    ["0", "2", 1],
                    ["2", "1", 2],
                    ["2", "3", 5],
                    ["3", "1", 3],
                    ["3", "4", 2],
                    ["4", "1", 2],
                ],
            },
            {
                vertices: ["a", "b", "c", "d"],
                edges: [
                    ["a", "b", 2],
                    ["b", "c", 2],
                    ["c", "d", 2],
                    ["d", "a", 2],
                    ["a", "c", 3],
                ],
            },
        ];
        for (const input of inputs) {
            expect(finalMeta(input).cutValue).toBe(bruteGlobalMinCut(input));
        }
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
