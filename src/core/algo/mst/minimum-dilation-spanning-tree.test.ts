/**
 * minimum-dilation-spanning-tree.test.ts - Independent tree enumeration.
 *
 * The oracle enumerates spanning trees separately, computes graph distances
 * with repeated Dijkstra instead of Floyd-Warshall, and reproduces the
 * documented weight and bitmask tie-breaks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-dilation-spanning-tree";

type Edge = [string, string, number];
const input = mod.defaultInput as { vertices: string[]; edges: Edge[] };
const EPSILON = 1e-12;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function graphDistances(): number[][] {
    const n = input.vertices.length;
    const indexOf = new Map(input.vertices.map((name, index) => [name, index]));
    const adjacency: Array<Array<[number, number]>> = Array.from({ length: n }, () => []);
    for (const [a, b, weight] of input.edges) {
        const u = indexOf.get(a) ?? 0;
        const v = indexOf.get(b) ?? 0;
        adjacency[u]?.push([v, weight]);
        adjacency[v]?.push([u, weight]);
    }
    return input.vertices.map((_, source) => {
        const dist = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
        dist[source] = 0;
        const done = new Array<boolean>(n).fill(false);
        for (let round = 0; round < n; round += 1) {
            let u = -1;
            for (let i = 0; i < n; i += 1) {
                if (!done[i] && (u === -1 || (dist[i] ?? Infinity) < (dist[u] ?? Infinity))) u = i;
            }
            if (u === -1 || !Number.isFinite(dist[u])) break;
            done[u] = true;
            for (const [v, weight] of adjacency[u] ?? []) {
                if ((dist[u] ?? 0) + weight < (dist[v] ?? Infinity)) dist[v] = (dist[u] ?? 0) + weight;
            }
        }
        return dist;
    });
}

function oracle(): { dilation: number; mask: number; weight: number } {
    const n = input.vertices.length;
    const m = input.edges.length;
    const indexOf = new Map(input.vertices.map((name, index) => [name, index]));
    const graph = graphDistances();
    let bestDilation = Number.POSITIVE_INFINITY;
    let bestMask = 0;
    let bestWeight = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let size = 0;
        for (let i = 0; i < m; i += 1) if ((mask & (1 << i)) !== 0) size += 1;
        if (size !== n - 1) continue;
        const parent = Array.from({ length: n }, (_, index) => index);
        const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] ?? x)));
        const adjacency: Array<Array<[number, number]>> = Array.from({ length: n }, () => []);
        let weight = 0;
        let acyclic = true;
        for (let i = 0; i < m; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            const [a, b, w] = input.edges[i] ?? [];
            const u = indexOf.get(a ?? "") ?? 0;
            const v = indexOf.get(b ?? "") ?? 0;
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) acyclic = false;
            else parent[ru] = rv;
            adjacency[u]?.push([v, w ?? 1]);
            adjacency[v]?.push([u, w ?? 1]);
            weight += w ?? 0;
        }
        if (!acyclic || new Set(input.vertices.map((_, i) => find(i))).size !== 1) continue;
        const treeDist: number[][] = [];
        for (let source = 0; source < n; source += 1) {
            const dist = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
            dist[source] = 0;
            const stack = [source];
            while (stack.length > 0) {
                const u = stack.pop() as number;
                for (const [v, w] of adjacency[u] ?? []) {
                    if (dist[v] === Number.POSITIVE_INFINITY) {
                        dist[v] = (dist[u] ?? 0) + w;
                        stack.push(v);
                    }
                }
            }
            treeDist.push(dist);
        }
        let dilation = 0;
        for (let u = 0; u < n; u += 1) {
            for (let v = u + 1; v < n; v += 1) {
                const base = graph[u]?.[v] ?? Number.POSITIVE_INFINITY;
                if (!Number.isFinite(base) || base <= 0) continue;
                dilation = Math.max(dilation, (treeDist[u]?.[v] ?? 0) / base);
            }
        }
        const better =
            dilation < bestDilation - EPSILON ||
            (Math.abs(dilation - bestDilation) <= EPSILON &&
                (weight < bestWeight || (weight === bestWeight && mask < bestMask)));
        if (better) {
            bestDilation = dilation;
            bestMask = mask;
            bestWeight = weight;
        }
    }
    return { dilation: bestDilation, mask: bestMask, weight: bestWeight };
}

describe("MinimumDilationSpanningTree", () => {
    it("matches the independent spanning-tree oracle", () => {
        const expected = oracle();
        const final = drain().at(-1) as VisualFrame;
        expect(Number(final.meta.dilation)).toBeCloseTo(expected.dilation, 9);
        expect(Number(final.meta.bestMask)).toBe(expected.mask);
        expect(Number(final.meta.totalWeight)).toBe(expected.weight);
    });

    it("emits well-formed frames", () => {
        drain().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeDefined();
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            const idSet = new Set(ids);
            for (const edge of frame.edges) {
                expect(idSet.has(edge.sourceId)).toBe(true);
                expect(idSet.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
