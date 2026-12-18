/**
 * hadwiger-number.test.ts – Exact oracle for the Hadwiger number.
 *
 * The oracle contracts edges instead of enumerating partitions: every clique
 * minor can be obtained by contracting connected branch sets, so the largest
 * clique seen over the whole contraction tree is exactly h(G).
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import hadwiger from "./hadwiger-number";

const input = hadwiger.defaultInput as { graph: Record<string, string[]> };

function toAdjacency(graph: Record<string, string[]>): { adj: number[]; n: number } {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const adj = new Array<number>(labels.length).fill(0);
    for (const [u, raw] of Object.entries(graph)) {
        for (const v of raw) {
            const i = index.get(u);
            const j = index.get(v);
            if (i !== undefined && j !== undefined && i !== j) {
                adj[i] = (adj[i] ?? 0) | (1 << j);
                adj[j] = (adj[j] ?? 0) | (1 << i);
            }
        }
    }
    return { adj, n: labels.length };
}

function maxClique(adj: number[], n: number): number {
    let best = 0;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        let size = 0;
        let ok = true;
        for (let i = 0; i < n && ok; i += 1) {
            if (((mask >> i) & 1) === 0) {
                continue;
            }
            size += 1;
            for (let j = i + 1; j < n; j += 1) {
                if (((mask >> j) & 1) === 1 && (((adj[i] ?? 0) >> j) & 1) === 0) {
                    ok = false;
                    break;
                }
            }
        }
        if (ok) {
            best = Math.max(best, size);
        }
    }
    return best;
}

function oracle(graph: Record<string, string[]>): number {
    const { adj, n } = toAdjacency(graph);
    let best = 0;
    const seen = new Set<string>();
    const key = (rows: number[], count: number): string =>
        rows
            .slice(0, count)
            .sort((a, b) => a - b)
            .join(",");
    const recurse = (rows: number[], count: number): void => {
        const signature = key(rows, count);
        if (seen.has(signature)) {
            return;
        }
        seen.add(signature);
        best = Math.max(best, maxClique(rows, count));
        for (let u = 0; u < count; u += 1) {
            for (let v = u + 1; v < count; v += 1) {
                if ((((rows[u] ?? 0) >> v) & 1) === 0) {
                    continue;
                }
                const next = [...rows];
                for (let w = 0; w < count; w += 1) {
                    if (w === u || w === v) {
                        continue;
                    }
                    if ((((next[v] ?? 0) >> w) & 1) === 1) {
                        next[u] = (next[u] ?? 0) | (1 << w);
                        next[w] = (next[w] ?? 0) | (1 << u);
                        next[w] &= ~(1 << v);
                    }
                }
                next[u] &= ~(1 << v);
                next[v] = 0;
                recurse(next, count);
            }
        }
    };
    recurse(adj, n);
    return best;
}

function collect(custom: unknown = input): VisualFrame[] {
    return [...hadwiger.run(custom)];
}

describe("Hadwiger Number", () => {
    it("matches the contraction oracle on the default graph", () => {
        const frames = collect();
        expect(frames.at(-1)?.meta.hadwiger).toBe(oracle(input.graph));
    });

    it("matches the oracle on complete graphs, cycles, and trees", () => {
        const cases: Array<Record<string, string[]>> = [
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B", "C"], B: ["A", "D"], C: ["A", "E"], D: ["B"], E: ["C"] },
        ];
        for (const graph of cases) {
            const frames = collect({ graph });
            expect(frames.at(-1)?.meta.hadwiger).toBe(oracle(graph));
        }
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(hadwiger.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(new Set(frames.map((frame) => frame.codeLineNumber))).toEqual(
            new Set((hadwiger.pseudocode ?? []).map((_, i) => i)),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect();
        expect(frames.length).toBeLessThan(5000);
        expect(JSON.stringify(frames)).toBe(JSON.stringify(collect()));
    });
});
