/**
 * project-selection-problem.test.ts – Brute-force closure oracle, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./project-selection-problem";

interface Input {
    vertices: string[];
    weights: number[];
    arcs: Array<[string, string]>;
}

/** Independent oracle: enumerate every prerequisite-closed subset. */
function bruteBestProfit(input: Input): number {
    const { vertices, weights, arcs } = input;
    let best = 0;
    for (let mask = 0; mask < 1 << vertices.length; mask += 1) {
        const chosen = new Set(vertices.filter((_, i) => (mask & (1 << i)) !== 0));
        if (arcs.some(([a, b]) => chosen.has(a) && !chosen.has(b))) continue;
        const profit = vertices.reduce(
            (sum, v, i) => sum + (chosen.has(v) ? (weights[i] ?? 0) : 0),
            0,
        );
        best = Math.max(best, profit);
    }
    return best;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Project Selection Problem", () => {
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
    it("reports the optimal closure profit from an independent enumeration", () => {
        const inputs: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["A", "B", "C"],
                weights: [-2, 7, -3],
                arcs: [
                    ["B", "A"],
                    ["B", "C"],
                ],
            },
            {
                vertices: ["X", "Y"],
                weights: [-4, -1],
                arcs: [["X", "Y"]],
            },
        ];
        for (const input of inputs) {
            const meta = finalMeta(input);
            const expected = bruteBestProfit(input);
            expect(meta.profit).toBe(expected);
            const selected = meta.selected as string[];
            expect(
                selected.reduce(
                    (sum, v) => sum + (input.weights[input.vertices.indexOf(v)] ?? 0),
                    0,
                ),
            ).toBe(expected);
            expect(input.arcs.some(([a, b]) => selected.includes(a) && !selected.includes(b))).toBe(
                false,
            );
        }
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
