/**
 * minimum-k-edge-connected-spanning-subgraph.test.ts – Brute-force cut
 * oracle, frame shape, termination, and determinism checks.
 */

import { describe, expect, it } from "vitest";
import ecss from "./minimum-k-edge-connected-spanning-subgraph";

interface GraphInput {
    vertices: string[];
    edges: Array<[string, string, number]>;
    k: number;
}

function collect(input: unknown) {
    return [...ecss.run(input)];
}

/** Minimum cut of the chosen edge set by trying every vertex bipartition. */
function bruteForceCut(input: GraphInput, chosen: number[]): number {
    const picked = new Set(chosen);
    const n = input.vertices.length;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 1; mask < (1 << n) - 1; mask += 1) {
        const side = new Set<string>();
        for (let i = 0; i < n; i += 1) {
            if (mask & (1 << i)) {
                side.add(input.vertices[i] as string);
            }
        }
        let crossing = 0;
        for (const index of picked) {
            const [a, b] = input.edges[index] ?? [];
            if (a !== undefined && b !== undefined && side.has(a) !== side.has(b)) {
                crossing += 1;
            }
        }
        best = Math.min(best, crossing);
    }
    return best;
}

describe("MinimumKEdgeConnectedSpanningSubgraph", () => {
    const graph = ecss.defaultInput as GraphInput;

    it("reaches k-edge-connectivity verified by brute force", () => {
        const last = collect(ecss.defaultInput).at(-1);
        const chosen = String(last?.meta.chosen ?? "")
            .split(",")
            .filter((entry) => entry.length > 0)
            .map(Number);
        expect(chosen.length).toBeGreaterThan(0);
        const cut = bruteForceCut(graph, chosen);
        expect(cut).toBeGreaterThanOrEqual(graph.k);
        expect(last?.meta.achieved).toBe(cut);
    });

    it("spans every vertex and reports the true cost", () => {
        const last = collect(ecss.defaultInput).at(-1);
        const chosen = String(last?.meta.chosen ?? "")
            .split(",")
            .filter((entry) => entry.length > 0)
            .map(Number);
        const touched = new Set<string>();
        let cost = 0;
        for (const index of chosen) {
            const [a, b, weight] = graph.edges[index] ?? [];
            if (a !== undefined) touched.add(a);
            if (b !== undefined) touched.add(b);
            cost += weight ?? 0;
        }
        expect(touched.size).toBe(graph.vertices.length);
        expect(last?.meta.cost).toBe(cost);
        expect(last?.meta.selected).toBe(chosen.length);
    });

    it("emits well-formed frames that cover the pseudocode", () => {
        const frames = collect(ecss.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lineCount = ecss.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(6);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(ecss.defaultInput);
        const second = collect(ecss.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.at(-1)?.description).toContain("Done");
    });
});
