import { describe, expect, it } from "vitest";
import mod from "./chinese-postman-route-inspection";

type WeightedAdj = Record<string, Array<[string, number]>>;

function finalCost(input: unknown): number {
    return Number([...mod.run(input)].at(-1)?.meta.cost);
}

describe("Chinese Postman (Route Inspection)", () => {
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

    it("matches the hand-computed cost on an even graph and an odd graph", () => {
        // Even square with unit edges: Euler circuit, cost = 4.
        expect(finalCost(mod.defaultInput)).toBe(4);
        // A-B:2, B-C:1, A-C:1, C-D:3. Odd vertices are C and D (distance 3),
        // so the postman repeats C-D and pays 7 + 3 = 10.
        const graph: WeightedAdj = {
            A: [
                ["B", 2],
                ["C", 1],
            ],
            B: [
                ["A", 2],
                ["C", 1],
            ],
            C: [
                ["B", 1],
                ["A", 1],
                ["D", 3],
            ],
            D: [["C", 3]],
        };
        expect(finalCost({ graph, start: "A" })).toBe(10);
    });
});
