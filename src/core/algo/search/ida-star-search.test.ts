/**
 * ida-star-search.test.ts – Minimum viable test for IDA* Search, plus an
 * independent shortest-path oracle for the demo graph.
 */

import { describe, expect, it } from "vitest";
import idaStarSearch from "./ida-star-search";

const EDGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["A", "C", 4],
    ["B", "D", 2],
    ["C", "D", 1],
    ["D", "G", 3],
];

/** Independent oracle: Bellman-Ford relaxation over the demo graph. */
function shortestCosts(start: string): Map<string, number> {
    const dist = new Map<string, number>([[start, 0]]);
    for (let pass = 0; pass < EDGES.length; pass += 1) {
        let changed = false;
        for (const [u, v, w] of EDGES) {
            const du = dist.get(u);
            if (du === undefined) continue;
            if (du + w < (dist.get(v) ?? Number.POSITIVE_INFINITY)) {
                dist.set(v, du + w);
                changed = true;
            }
        }
        if (!changed) break;
    }
    return dist;
}

describe("IdaStarSearch", () => {
    it("yields at least one frame", () => {
        const generator = idaStarSearch.run(idaStarSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = idaStarSearch.run(idaStarSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports an optimal cost with a real path", () => {
        const frames = [...idaStarSearch.run(idaStarSearch.defaultInput)];
        const goal = frames.find((frame) => frame.meta.path !== undefined);
        expect(goal).toBeDefined();
        const path = goal!.meta.path as string[];
        expect(path[0]).toBe("A");
        expect(path[path.length - 1]).toBe("G");
        let walked = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const edge = EDGES.find(([u, v]) => u === path[i] && v === path[i + 1]);
            expect(edge, `${path[i]} -> ${path[i + 1]}`).toBeDefined();
            walked += edge![2];
        }
        expect(walked).toBe(Number(goal!.meta.cost));
        expect(walked).toBe(shortestCosts("A").get("G"));
    });
});
