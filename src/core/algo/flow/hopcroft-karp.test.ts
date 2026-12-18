/**
 * hopcroft-karp.test.ts – Minimum viable test plus an exhaustive matching oracle.
 */

import { describe, expect, it } from "vitest";
import hopcroftKarp from "./hopcroft-karp";

type Edge = [string, string];

/** Independent oracle: enumerate every edge subset and keep valid matchings. */
function bruteMatching(edges: Edge[]): number {
    let best = 0;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const usedL = new Set<string>();
        const usedR = new Set<string>();
        let size = 0;
        let ok = true;
        for (let i = 0; i < edges.length && ok; i += 1) {
            if ((mask >> i) & 1) {
                const [l, r] = edges[i] as Edge;
                if (usedL.has(l) || usedR.has(r)) {
                    ok = false;
                }
                usedL.add(l);
                usedR.add(r);
                size += 1;
            }
        }
        if (ok) best = Math.max(best, size);
    }
    return best;
}

describe("HopcroftKarp", () => {
    it("yields at least one frame", () => {
        const generator = hopcroftKarp.run(hopcroftKarp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = hopcroftKarp.run(hopcroftKarp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reaches the maximum matching and its final edges form a valid matching", () => {
        const cases: Array<{ left: string[]; right: string[]; edges: Edge[] }> = [
            hopcroftKarp.defaultInput as { left: string[]; right: string[]; edges: Edge[] },
            {
                left: ["a", "b", "c"],
                right: ["x", "y", "z"],
                edges: [
                    ["a", "x"],
                    ["a", "y"],
                    ["b", "x"],
                    ["c", "y"],
                    ["c", "z"],
                ],
            },
            {
                left: ["a", "b"],
                right: ["x", "y"],
                edges: [
                    ["a", "x"],
                    ["a", "y"],
                    ["b", "x"],
                    ["b", "y"],
                ],
            },
        ];
        for (const input of cases) {
            const frames = [...hopcroftKarp.run(input)];
            const last = frames[frames.length - 1]!;
            const size = Number(last.meta["matching"]);
            expect(size).toBe(bruteMatching(input.edges));
            const matched = last.edges.filter((edge) => edge.state === "sorted");
            expect(matched.length).toBe(size);
            const lefts = new Set(matched.map((edge) => edge.sourceId));
            const rights = new Set(matched.map((edge) => edge.targetId));
            expect(lefts.size).toBe(size);
            expect(rights.size).toBe(size);
        }
    });
});
