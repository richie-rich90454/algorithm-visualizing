/**
 * b-star-search.test.ts – Companion test for B* Search.
 *
 * The oracle is an independent Dijkstra shortest-path computation over the
 * same weighted tree, written out again in the test so it shares no code with
 * the module under test.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import bStar from "./b-star-search";

const ADJACENCY: Record<string, Array<[string, number]>> = {
    A: [
        ["B", 2],
        ["C", 6],
    ],
    B: [
        ["D", 1],
        ["E", 2],
    ],
    C: [
        ["F", 1],
        ["H", 2],
    ],
    D: [["G1", 3]],
    E: [["G2", 1]],
    F: [["G3", 2]],
    H: [["G4", 1]],
};

function dijkstra(start: string): Map<string, number> {
    const dist = new Map<string, number>([[start, 0]]);
    const settled = new Set<string>();
    while (settled.size < Object.keys(ADJACENCY).length + 4) {
        let best: string | null = null;
        let bestDist = Number.POSITIVE_INFINITY;
        for (const [node, d] of dist) {
            if (!settled.has(node) && d < bestDist) {
                best = node;
                bestDist = d;
            }
        }
        if (best === null) break;
        settled.add(best);
        for (const [next, weight] of ADJACENCY[best] ?? []) {
            if (bestDist + weight < (dist.get(next) ?? Number.POSITIVE_INFINITY)) {
                dist.set(next, bestDist + weight);
            }
        }
    }
    return dist;
}

function collect(): VisualFrame[] {
    return [...bStar.run(bStar.defaultInput)];
}

describe("B* Search", () => {
    it("yields a well-formed first frame", () => {
        const first = bStar.run(bStar.defaultInput).next();
        expect(first.done).toBe(false);
        const frame = first.value;
        expect(frame?.stepNumber).toBe(0);
        expect(Array.isArray(frame?.entities)).toBe(true);
        expect(Array.isArray(frame?.edges)).toBe(true);
        expect(typeof frame?.description).toBe("string");
        expect(frame?.layout).toBe("graph");
        expect(typeof frame?.meta).toBe("object");
        expect(frame?.codeLineNumber).toBe(0);
    });

    it("terminates and reports the optimal cost", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        const last = frames[frames.length - 1];
        expect(last?.meta.optimalCost).toBe(5);
        expect(last?.meta.lowerBound).toBe(5);
        expect(last?.meta.upperBound).toBe(5);
        expect(last?.meta.proven).toBe(true);
    });

    it("matches an independent shortest-path oracle", () => {
        const oracle = dijkstra("A");
        const expected = Math.min(
            ...["G1", "G2", "G3", "G4"].map((g) => oracle.get(g) ?? Infinity),
        );
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(expected).toBe(5);
        expect(last?.meta.optimalCost).toBe(expected);
        expect(last?.meta.lowerBound as number).toBeLessThanOrEqual(expected);
        expect(last?.meta.upperBound as number).toBeGreaterThanOrEqual(expected);
    });

    it("keeps every code line in range and references every pseudocode line", () => {
        const frames = collect();
        const lines = bStar.pseudocode ?? [];
        const seen = new Set<number>();
        for (const frame of frames) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
