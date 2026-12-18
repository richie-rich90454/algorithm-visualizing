/**
 * pseudoflow-hochbaum.test.ts – Brute-force minimum-cut oracle, determinism, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./pseudoflow-hochbaum";

interface Input {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

/** Independent oracle: source is the first vertex, sink the last. */
function bruteMinCut(input: Input): number {
    const { vertices, edges } = input;
    const source = vertices[0] as string;
    const sink = vertices[vertices.length - 1] as string;
    const others = vertices.filter((v) => v !== source && v !== sink);
    let best = Infinity;
    for (let mask = 0; mask < 1 << others.length; mask += 1) {
        const side = new Set<string>([source]);
        others.forEach((v, i) => {
            if ((mask & (1 << i)) !== 0) side.add(v);
        });
        let value = 0;
        for (const [u, v, cap] of edges) {
            if (side.has(String(u)) && !side.has(String(v))) value += cap;
        }
        best = Math.min(best, value);
    }
    return best;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Pseudoflow (Hochbaum)", () => {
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
    it("reports the maximum flow given by an independent cut enumeration", () => {
        const inputs: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["0", "1", "2"],
                edges: [
                    ["0", "1", 2],
                    ["0", "2", 1],
                    ["1", "2", 2],
                ],
            },
        ];
        for (const input of inputs) {
            const meta = finalMeta(input);
            const expected = bruteMinCut(input);
            expect(meta.maxFlow).toBe(expected);
            expect(meta.minCut).toBe(expected);
        }
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
