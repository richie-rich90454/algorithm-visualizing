import { describe, expect, it } from "vitest";
import mod from "./min-cut-cactus";

type Input = { vertices: string[]; edges: Array<[string, string, number]> };

/** Independent oracle: enumerate every partition and count distinct min cuts. */
function oracle(input: Input): { value: number; cuts: number } {
    const vertices = input.vertices.map(String);
    const full = (1 << vertices.length) - 1;
    let value = Infinity;
    const seen = new Set<number>();
    for (let mask = 1; mask < full; mask += 1) {
        const side = new Set(vertices.filter((_, i) => ((mask >> i) & 1) === 1));
        const cut = input.edges
            .filter(([a, b]) => side.has(String(a)) !== side.has(String(b)))
            .reduce((sum, [, , w]) => sum + w, 0);
        if (cut < value) {
            value = cut;
            seen.clear();
        }
        if (cut === value) seen.add(Math.min(mask, full ^ mask));
    }
    return { value, cuts: seen.size };
}

describe("Min-Cut Cactus", () => {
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
    it("reports the exact min-cut value and number of minimum cuts", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["a", "b", "c", "d"],
                edges: [
                    ["a", "b", 3],
                    ["b", "c", 1],
                    ["c", "d", 2],
                    ["d", "a", 1],
                ],
            },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const meta = frames[frames.length - 1]?.meta as Record<string, number>;
            const expected = oracle(input);
            expect(meta["cutValue"]).toBe(expected.value);
            expect(meta["numCuts"]).toBe(expected.cuts);
        }
    });
});
