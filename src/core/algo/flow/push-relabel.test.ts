/**
 * push-relabel.test.ts – Brute-force minimum-cut oracle, determinism, frames.
 */

import { describe, expect, it } from "vitest";
import pushRelabel from "./push-relabel";

interface Input {
    vertices: string[];
    edges: Array<[string, string, number]>;
    source: string;
    sink: string;
}

/** Independent oracle: enumerate every s-t cut and keep the cheapest. */
function bruteMinCut(input: Input): number {
    const { vertices, edges, source, sink } = input;
    const others = vertices.filter((v) => v !== source && v !== sink);
    let best = Infinity;
    for (let mask = 0; mask < 1 << others.length; mask += 1) {
        const side = new Set<string>([source]);
        others.forEach((v, i) => {
            if ((mask & (1 << i)) !== 0) side.add(v);
        });
        let value = 0;
        for (const [u, v, cap] of edges) {
            if (side.has(u) && !side.has(v)) value += cap;
        }
        best = Math.min(best, value);
    }
    return best;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...pushRelabel.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("PushRelabel", () => {
    it("yields at least one frame", () => {
        const generator = pushRelabel.run(pushRelabel.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = pushRelabel.run(pushRelabel.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the maximum flow given by an independent cut enumeration", () => {
        const inputs: Input[] = [
            pushRelabel.defaultInput as Input,
            {
                vertices: ["S", "A", "B", "T"],
                edges: [
                    ["S", "A", 1],
                    ["S", "B", 1],
                    ["A", "B", 1],
                    ["A", "T", 1],
                    ["B", "T", 1],
                ],
                source: "S",
                sink: "T",
            },
            {
                vertices: ["S", "A", "T"],
                edges: [
                    ["S", "A", 3],
                    ["A", "T", 1],
                    ["S", "T", 2],
                ],
                source: "S",
                sink: "T",
            },
        ];
        for (const input of inputs) {
            expect(finalMeta(input).flow).toBe(bruteMinCut(input));
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...pushRelabel.run(pushRelabel.defaultInput)])).toBe(
            JSON.stringify([...pushRelabel.run(pushRelabel.defaultInput)]),
        );
    });
});
