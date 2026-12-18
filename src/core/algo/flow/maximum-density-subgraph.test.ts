import { describe, expect, it } from "vitest";
import mod from "./maximum-density-subgraph";

type Input = { vertices: string[]; edges: Array<[number, number]> };

/** Independent oracle: enumerate every vertex subset. */
function bruteDensity(input: Input): number {
    const n = input.vertices.length;
    let best = 0;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const chosen = new Set(input.vertices.filter((_, i) => ((mask >> i) & 1) === 1));
        const inside = input.edges.filter(
            ([a, b]) => chosen.has(input.vertices[a] ?? "") && chosen.has(input.vertices[b] ?? ""),
        ).length;
        best = Math.max(best, inside / chosen.size);
    }
    return best;
}

describe("Maximum Density Subgraph", () => {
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
    it("matches the brute-force densest subgraph", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["a", "b", "c", "d"],
                edges: [
                    [0, 1],
                    [1, 2],
                    [2, 0],
                    [2, 3],
                ],
            },
            { vertices: ["x", "y"], edges: [[0, 1]] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const last = frames[frames.length - 1]!;
            expect(last.meta["density"]).toBeCloseTo(bruteDensity(input), 9);
        }
    });
});
