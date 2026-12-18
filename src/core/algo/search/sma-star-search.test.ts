/**
 * sma-star-search.test.ts – Minimum viable test for SMA* Search.
 */

import { describe, expect, it } from "vitest";
import smaStarSearch from "./sma-star-search";

describe("SmaStarSearch", () => {
    it("yields at least one frame", () => {
        const generator = smaStarSearch.run(smaStarSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("reports the optimal cost against a shortest-path oracle", () => {
        const edges: Array<[string, string, number]> = [
            ["A", "B", 1],
            ["A", "C", 4],
            ["B", "D", 2],
            ["C", "D", 1],
            ["D", "G", 3],
        ];
        const dist = new Map<string, number>([["A", 0]]);
        const pending = new Set(["A", "B", "C", "D", "G"]);
        while (pending.size > 0) {
            let current = "";
            let currentDist = Number.POSITIVE_INFINITY;
            for (const node of pending) {
                const d = dist.get(node) ?? Number.POSITIVE_INFINITY;
                if (d < currentDist) {
                    current = node;
                    currentDist = d;
                }
            }
            if (current === "") break;
            pending.delete(current);
            for (const [from, to, cost] of edges) {
                if (from !== current) continue;
                const next = currentDist + cost;
                if (next < (dist.get(to) ?? Number.POSITIVE_INFINITY)) dist.set(to, next);
            }
        }
        const last = [...smaStarSearch.run(smaStarSearch.defaultInput)].at(-1)!;
        expect(last.meta.cost).toBe(dist.get("G"));
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = smaStarSearch.run(smaStarSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
