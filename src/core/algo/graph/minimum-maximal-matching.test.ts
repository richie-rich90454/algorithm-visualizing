/**
 * minimum-maximal-matching.test.ts – Exact minimum compared with exhaustive
 * subset search on small graphs, plus frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-maximal-matching";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

function edgeList(graph: Record<string, string[]>): Array<[string, string]> {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const adjacency = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (u !== v && !adjacency.has(key)) {
                adjacency.add(key);
                edges.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    edges.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    return edges;
}

function shares(a: [string, string], b: [string, string]): boolean {
    return a[0] === b[0] || a[0] === b[1] || a[1] === b[0] || a[1] === b[1];
}

/** Independent oracle: inspect every edge subset for matching and maximality. */
function bruteMinimumMaximal(graph: Record<string, string[]>): number {
    const edges = edgeList(graph);
    let best = Infinity;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const chosen = edges.filter((_edge, index) => (mask & (1 << index)) !== 0);
        let matching = true;
        for (let i = 0; i < chosen.length && matching; i += 1) {
            for (let j = i + 1; j < chosen.length; j += 1) {
                if (shares(chosen[i] as [string, string], chosen[j] as [string, string])) {
                    matching = false;
                    break;
                }
            }
        }
        if (!matching) continue;
        const maximal = edges.every((edge) => chosen.some((other) => shares(edge, other)));
        if (maximal) best = Math.min(best, chosen.length);
    }
    return best;
}

describe("Minimum Maximal Matching", () => {
    it("matches brute force on small graphs", () => {
        const graphs: Array<Record<string, string[]>> = [
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            {
                A: ["B", "E"],
                B: ["A", "C"],
                C: ["B", "D"],
                D: ["C", "E"],
                E: ["D", "A"],
            },
            { A: ["B", "C"], B: ["A", "D"], C: ["A", "D"], D: ["B", "C", "E"], E: ["D"] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const final = frames[frames.length - 1];
            expect(final?.meta.bestSize).toBe(bruteMinimumMaximal(graph));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(20000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
