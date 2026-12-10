/**
 * queue-number-bfs.test.ts - Exact queue number by permutation search, layout
 * validity, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./queue-number-bfs";

type Adjacency = Record<string, string[]>;

function undirected(adjacency: Adjacency): Array<[string, string]> {
    const vertices = Object.keys(adjacency).sort();
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const raw of adjacency[a] ?? []) {
            const b = String(raw);
            if (!vertices.includes(b) || a === b) {
                continue;
            }
            const key = [a, b].sort().join("|");
            if (!seen.has(key)) {
                seen.add(key);
                edges.push(a < b ? [a, b] : [b, a]);
            }
        }
    }
    return edges;
}

function permutations(values: string[]): string[][] {
    if (values.length <= 1) {
        return [values];
    }
    const result: string[][] = [];
    for (let i = 0; i < values.length; i += 1) {
        const rest = [...values.slice(0, i), ...values.slice(i + 1)];
        for (const tail of permutations(rest)) {
            result.push([values[i]!, ...tail]);
        }
    }
    return result;
}

function popcount(value: number): number {
    let count = 0;
    for (let bits = value; bits > 0; bits &= bits - 1) {
        count += 1;
    }
    return count;
}

/** Minimum over all orders of the maximum pairwise-nested edge set. */
function exactQueueNumber(adjacency: Adjacency): number {
    const vertices = Object.keys(adjacency).sort();
    const edges = undirected(adjacency);
    let best = Number.POSITIVE_INFINITY;
    for (const order of permutations(vertices)) {
        const position = new Map(order.map((vertex, index) => [vertex, index] as const));
        const intervals = edges.map(([a, b]) => {
            const pa = position.get(a) ?? 0;
            const pb = position.get(b) ?? 0;
            return pa <= pb ? [pa, pb] : [pb, pa];
        });
        let maxNested = 0;
        for (let mask = 1; mask < 1 << intervals.length; mask += 1) {
            const size = popcount(mask);
            if (size <= maxNested) {
                continue;
            }
            const chosen = intervals.filter((_interval, index) => (mask & (1 << index)) !== 0);
            let pairwise = true;
            for (let i = 0; i < chosen.length && pairwise; i += 1) {
                for (let j = i + 1; j < chosen.length; j += 1) {
                    const [a1, b1] = chosen[i]!;
                    const [a2, b2] = chosen[j]!;
                    const nested =
                        (a1! < a2! && b2! < b1!) || (a2! < a1! && b1! < b2!);
                    if (!nested) {
                        pairwise = false;
                        break;
                    }
                }
            }
            if (pairwise) {
                maxNested = size;
            }
        }
        best = Math.min(best, maxNested);
    }
    return best;
}

function validateQueues(adjacency: Adjacency, order: string[], queues: string[][]): void {
    const position = new Map(order.map((vertex, index) => [vertex, index] as const));
    const edges = new Set(undirected(adjacency).map(([a, b]) => `edge-${a}-${b}`));
    const placed = new Set<string>();
    for (const queue of queues) {
        const intervals = queue.map((id) => {
            const [, a, b] = id.split("-");
            const pa = position.get(a ?? "") ?? 0;
            const pb = position.get(b ?? "") ?? 0;
            return pa <= pb ? [pa, pb] : [pb, pa];
        });
        for (let i = 0; i < intervals.length; i += 1) {
            for (let j = i + 1; j < intervals.length; j += 1) {
                const [a1, b1] = intervals[i]!;
                const [a2, b2] = intervals[j]!;
                const nested = (a1! < a2! && b2! < b1!) || (a2! < a1! && b1! < b2!);
                expect(nested).toBe(false);
            }
        }
        for (const id of queue) {
            expect(edges.has(id)).toBe(true);
            expect(placed.has(id)).toBe(false);
            placed.add(id);
        }
    }
    expect(placed.size).toBe(edges.size);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("Queue Number (BFS Greedy)", () => {
    it("never beats the exact queue number and produces a valid layout", () => {
        const cases: Adjacency[] = [
            (mod.defaultInput as { adjacency: Adjacency }).adjacency,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C", "D", "E"], B: ["A"], C: ["A"], D: ["A"], E: ["A"] },
        ];
        for (const adjacency of cases) {
            const frames = [...mod.run({ adjacency, start: Object.keys(adjacency).sort()[0] })];
            const final = frames[frames.length - 1];
            const heuristic = Number(final?.meta["queueNumber"]);
            const exact = exactQueueNumber(adjacency);
            expect(heuristic).toBeGreaterThanOrEqual(exact);
            validateQueues(
                adjacency,
                final?.meta["order"] as string[],
                final?.meta["queues"] as string[][],
            );
        }
    });

    it("uses one queue on a tree", () => {
        const adjacency = { A: ["B", "C"], B: ["A"], C: ["A", "D"], D: ["C"] };
        const frames = [...mod.run({ adjacency, start: "A" })];
        expect(frames[frames.length - 1]?.meta["queueNumber"]).toBe(1);
    });

    it("emits well-formed deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(1000);
    });
});
