/**
 * branch-and-bound-search.test.ts – Minimum viable test for Branch and Bound Search.
 */

import { describe, expect, it } from "vitest";
import branchAndBoundSearch from "./branch-and-bound-search";

describe("BranchAndBoundSearch", () => {
    it("yields at least one frame", () => {
        const generator = branchAndBoundSearch.run(branchAndBoundSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = branchAndBoundSearch.run(branchAndBoundSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an exhaustive simple-path enumeration", () => {
        const edges: Array<[string, string, number]> = [
            ["A", "B", 1],
            ["A", "C", 4],
            ["B", "D", 2],
            ["C", "D", 1],
            ["D", "G", 3],
        ];
        const pairs: Array<[string, string]> = [
            ["A", "G"],
            ["A", "D"],
            ["C", "G"],
            ["D", "G"],
        ];
        for (const [start, goal] of pairs) {
            let min = Infinity;
            const walk = (node: string, cost: number, visited: Set<string>): void => {
                if (node === goal) {
                    min = Math.min(min, cost);
                    return;
                }
                for (const [from, to, edgeCost] of edges) {
                    if (from === node && !visited.has(to)) {
                        walk(to, cost + edgeCost, new Set([...visited, to]));
                    }
                }
            };
            walk(start, 0, new Set([start]));
            const last = [...branchAndBoundSearch.run({ start, goal })].at(-1);
            expect(Number(last?.meta.bound), `${start}->${goal}`).toBe(min);
        }
    });
});
