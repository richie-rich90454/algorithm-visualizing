import { describe, expect, it } from "vitest";
import mod from "./nagamochi-ibaraki-min-cut";

type Input = { vertices: string[]; edges: Array<[string, string, number]> };

/** Independent oracle: enumerate every bipartition of the vertices. */
function bruteForceMinCut(input: Input): number {
    const n = input.vertices.length;
    let best = Infinity;
    for (let mask = 1; mask < (1 << n) - 1; mask += 1) {
        const side = new Set(input.vertices.filter((_, i) => ((mask >> i) & 1) === 1));
        const cut = input.edges
            .filter(([a, b]) => side.has(String(a)) !== side.has(String(b)))
            .reduce((sum, [, , w]) => sum + w, 0);
        best = Math.min(best, cut);
    }
    return best;
}

describe("Nagamochi-Ibaraki Min Cut", () => {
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
    it("reports the global minimum cut", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["a", "b", "c", "d"],
                edges: [
                    ["a", "b", 2],
                    ["b", "c", 3],
                    ["c", "d", 1],
                    ["d", "a", 4],
                    ["a", "c", 5],
                ],
            },
            {
                vertices: ["p", "q", "r", "s", "t"],
                edges: [
                    ["p", "q", 1],
                    ["p", "r", 1],
                    ["q", "r", 1],
                    ["s", "t", 7],
                    ["r", "s", 2],
                ],
            },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const last = frames[frames.length - 1]!;
            expect(last.meta["cutValue"]).toBe(bruteForceMinCut(input));
        }
    });
});
