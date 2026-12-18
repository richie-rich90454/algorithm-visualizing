import { describe, expect, it } from "vitest";
import mod from "./karger-random-contraction";

type Input = { vertices: string[]; edges: Array<[string, string, number]> };

/** Independent oracle: enumerate every bipartition of the vertices. */
function bruteForceMinCut(input: Input): number {
    const vertices = input.vertices.map(String);
    let best = Infinity;
    for (let mask = 1; mask < (1 << vertices.length) - 1; mask += 1) {
        const side = new Set(vertices.filter((_, i) => ((mask >> i) & 1) === 1));
        const cut = input.edges
            .filter(([u, v]) => side.has(String(u)) !== side.has(String(v)))
            .reduce((sum, [, , w]) => sum + w, 0);
        best = Math.min(best, cut);
    }
    return best;
}

describe("Karger Random Contraction", () => {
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
    it("reports the brute-force optimum and never a smaller cut", () => {
        const input = mod.defaultInput as Input;
        const optimum = bruteForceMinCut(input);
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]?.meta as Record<string, number>;
        expect(meta["optimum"]).toBe(optimum);
        expect(meta["cutValue"]).toBeGreaterThanOrEqual(optimum);
        expect(meta["cutValue"]).toBe(optimum);
    });
});
