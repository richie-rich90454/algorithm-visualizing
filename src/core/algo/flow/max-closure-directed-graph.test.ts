import { describe, expect, it } from "vitest";
import mod from "./max-closure-directed-graph";

type Input = { vertices: string[]; weights: number[]; arcs: Array<[string, string]> };

/** Independent oracle: enumerate every closed vertex set. */
function bruteForce(input: Input): number {
    let best = 0;
    for (let mask = 0; mask < 1 << input.vertices.length; mask += 1) {
        const set = new Set(input.vertices.filter((_, i) => ((mask >> i) & 1) === 1));
        if (!input.arcs.every(([a, b]) => !set.has(a) || set.has(b))) continue;
        const value = input.vertices.reduce(
            (sum, v, i) => sum + (set.has(v) ? (input.weights[i] ?? 0) : 0),
            0,
        );
        best = Math.max(best, value);
    }
    return best;
}

describe("Max Closure of a Directed Graph", () => {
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
    it("reports the maximum closure weight", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["A", "B", "C", "D"],
                weights: [2, -5, 3, -1],
                arcs: [
                    ["A", "B"],
                    ["C", "B"],
                    ["A", "D"],
                ],
            },
            { vertices: ["A", "B"], weights: [-4, -2], arcs: [["A", "B"]] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const last = frames[frames.length - 1]!;
            expect(last.meta["weight"]).toBe(bruteForce(input));
        }
    });
});
