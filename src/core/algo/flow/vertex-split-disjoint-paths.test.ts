/**
 * vertex-split-disjoint-paths.test.ts – Menger min vertex cut oracle, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./vertex-split-disjoint-paths";

interface Input {
    vertices: string[];
    edges: Array<[number, number]>;
}

/** Independent oracle: smallest set of intermediate vertices whose removal disconnects s from t. */
function minVertexCut(input: Input): number {
    const source = String(input.vertices[0]);
    const sink = String(input.vertices[input.vertices.length - 1]);
    const inner = input.vertices.slice(1, -1).map(String);
    const reaches = (removed: Set<string>): boolean => {
        const seen = new Set<string>([source]);
        const queue = [source];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            if (u === sink) return true;
            for (const [a, b] of input.edges) {
                const from = String(a);
                const to = String(b);
                if (from !== u) continue;
                if (removed.has(to) || seen.has(to)) continue;
                seen.add(to);
                queue.push(to);
            }
        }
        return false;
    };
    let best = Infinity;
    for (let mask = 0; mask < 1 << inner.length; mask += 1) {
        const removed = new Set(inner.filter((_, i) => (mask & (1 << i)) !== 0));
        if (!reaches(removed)) best = Math.min(best, removed.size);
    }
    return best;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Vertex-Split Disjoint Paths", () => {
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
    it("matches the minimum vertex cut from an independent enumeration", () => {
        const inputs: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["0", "1", "2", "3"],
                edges: [
                    [0, 1],
                    [1, 2],
                    [2, 3],
                ],
            },
            {
                vertices: ["0", "1", "2", "3", "4"],
                edges: [
                    [0, 1],
                    [0, 2],
                    [1, 3],
                    [2, 3],
                    [3, 4],
                ],
            },
        ];
        for (const input of inputs) {
            expect(finalMeta(input).count).toBe(minVertexCut(input));
        }
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
