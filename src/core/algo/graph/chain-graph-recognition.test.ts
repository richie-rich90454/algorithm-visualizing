/**
 * chain-graph-recognition.test.ts - Brute-force induced-2K2 oracle, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./chain-graph-recognition";

type Adj = Record<string, string[]>;

const EDGE_CASES: Adj[] = [
    (mod.defaultInput as { graph: Adj }).graph,
    { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
    { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
    { A: ["B"], B: ["A"], C: ["D"], D: ["C"] },
    { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
    { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
    { A: ["B", "F"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "F"], F: ["E", "A"] },
    { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
];

function labelsOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function isBipartite(adjacency: Adj): boolean {
    const color = new Map<string, number>();
    for (const start of labelsOf(adjacency)) {
        if (color.has(start)) continue;
        color.set(start, 0);
        const queue = [start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const raw of adjacency[current] ?? []) {
                const next = String(raw);
                if (!color.has(next)) {
                    color.set(next, 1 - (color.get(current) ?? 0));
                    queue.push(next);
                } else if (color.get(next) === color.get(current)) {
                    return false;
                }
            }
        }
    }
    return true;
}

/** Independent reference: bipartite and free of induced 2K2. */
function bruteForceChain(adjacency: Adj): boolean {
    if (!isBipartite(adjacency)) return false;
    const edges = new Set<string>();
    const list: Array<[string, string]> = [];
    for (const [source, targets] of Object.entries(adjacency)) {
        for (const raw of targets) {
            const target = String(raw);
            const key = [source, target].sort().join("|");
            if (source === target || edges.has(key)) continue;
            edges.add(key);
            list.push([source, target]);
        }
    }
    const hasEdge = (a: string, b: string): boolean => edges.has([a, b].sort().join("|"));
    for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
            const [a, b] = list[i];
            const [c, d] = list[j];
            if (a === c || a === d || b === c || b === d) continue;
            if (!hasEdge(a, c) && !hasEdge(a, d) && !hasEdge(b, c) && !hasEdge(b, d)) return false;
        }
    }
    return true;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Chain Graph Recognition", () => {
    it("matches the brute-force 2K2 oracle on edge cases", () => {
        for (const adjacency of EDGE_CASES) {
            const frames = [...mod.run({ graph: adjacency })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["chain"]).toBe(bruteForceChain(adjacency));
        }
    });

    it("rejects a non-bipartite graph", () => {
        const frames = [...mod.run({ graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] } })];
        expect(frames[frames.length - 1]?.meta["chain"]).toBe(false);
        expect(frames[frames.length - 1]?.meta["bipartite"]).toBe(false);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
