/**
 * kruskal.test.ts – Minimum viable test for Kruskal's MST.
 */

import { describe, expect, it } from "vitest";
import kruskal from "./kruskal";

describe("Kruskal", () => {
    it("yields at least one frame", () => {
        const generator = kruskal.run(kruskal.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = kruskal.run(kruskal.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an independent Prim oracle for the total weight", () => {
        const input = kruskal.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
        };
        const inTree = new Set<string>([input.vertices[0] as string]);
        let total = 0;
        while (inTree.size < input.vertices.length) {
            let best = Infinity;
            let next = "";
            for (const [a, b, w] of input.edges) {
                if (inTree.has(a) === inTree.has(b)) continue;
                if (w < best) {
                    best = w;
                    next = inTree.has(a) ? b : a;
                }
            }
            if (!next) break;
            inTree.add(next);
            total += best;
        }
        const frames = [...kruskal.run(input)];
        const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
        expect(Number(last.meta.totalWeight)).toBe(total);
    });
});
