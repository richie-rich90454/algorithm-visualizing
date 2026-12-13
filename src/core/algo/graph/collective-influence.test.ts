/**
 * collective-influence.test.ts – Checks the removal order against an
 * independent recomputation of the influence score.
 */

import { describe, expect, it } from "vitest";
import module from "./collective-influence";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: Array<{ sourceId: string; targetId: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

/** Independent oracle: rebuild the graph and rescore it after each removal. */
function expectedOrder(
    n: number,
    rawEdges: Array<[number, number]>,
    radius: number,
    removals: number,
): number[] {
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    for (const [u, v] of rawEdges) {
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }
    const remaining = new Set(Array.from({ length: n }, (_, i) => i));
    const order: number[] = [];
    for (let round = 0; round < removals && remaining.size > 0; round += 1) {
        const degree = (v: number): number =>
            (adjacency[v] ?? []).filter((u) => remaining.has(u)).length;
        const score = (v: number): number => {
            const seen = new Set<number>([v]);
            const distance = new Map<number, number>([[v, 0]]);
            const queue = [v];
            while (queue.length > 0) {
                const u = queue.shift() as number;
                const d = distance.get(u) ?? 0;
                if (d === radius) continue;
                for (const w of adjacency[u] ?? []) {
                    if (remaining.has(w) && !seen.has(w)) {
                        seen.add(w);
                        distance.set(w, d + 1);
                        queue.push(w);
                    }
                }
            }
            let sum = 0;
            for (const u of seen) {
                sum += Math.max(0, degree(u) - 1);
            }
            return Math.max(0, degree(v) - 1) * sum;
        };
        let best = -1;
        let bestScore = -1;
        for (const v of remaining) {
            const s = score(v);
            if (s > bestScore || (s === bestScore && (best === -1 || v < best))) {
                best = v;
                bestScore = s;
            }
        }
        order.push(best);
        remaining.delete(best);
    }
    return order;
}

describe("CollectiveInfluence", () => {
    it("removes the independently recomputed maximum each round", () => {
        const input = module.defaultInput as {
            n: number;
            edges: Array<[number, number]>;
            radius: number;
            removals: number;
        };
        const last = frames().at(-1) as Frame;
        expect(last.meta.order).toEqual(
            expectedOrder(input.n, input.edges, input.radius, input.removals),
        );
        const removed = last.meta.order as number[];
        expect(new Set(removed).size).toBe(removed.length);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = module.pseudocode?.length ?? 0;
        const seen = new Set<number>();
        frames().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
