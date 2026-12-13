/**
 * spanning-tree-covering.test.ts - Set-cover oracle over enumerated trees.
 *
 * The oracle enumerates every spanning tree, then searches combinations of
 * trees whose union covers all edges. The module's certificate is checked to
 * be a valid lower-bound witness for the same value.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./spanning-tree-covering";

type Edge = [string, string, number];
const input = mod.defaultInput as { vertices: string[]; edges: Edge[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function spanningTrees(): number[] {
    const n = input.vertices.length;
    const m = input.edges.length;
    const indexOf = new Map(input.vertices.map((name, index) => [name, index]));
    const trees: number[] = [];
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let size = 0;
        for (let i = 0; i < m; i += 1) if ((mask & (1 << i)) !== 0) size += 1;
        if (size !== n - 1) continue;
        const parent = Array.from({ length: n }, (_, index) => index);
        const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] ?? x)));
        let ok = true;
        for (let i = 0; i < m && ok; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            const [a, b] = input.edges[i] ?? [];
            const ra = find(indexOf.get(a ?? "") ?? 0);
            const rb = find(indexOf.get(b ?? "") ?? 0);
            if (ra === rb) ok = false;
            else parent[ra] = rb;
        }
        if (ok) trees.push(mask);
    }
    return trees;
}

function oracleCover(): number {
    const trees = spanningTrees();
    const full = (1 << input.edges.length) - 1;
    for (let k = 1; k <= trees.length; k += 1) {
        // Bounded-depth search for a cover of size k.
        const bounded = (start: number, left: number, cover: number): boolean => {
            if (cover === full) return true;
            if (left === 0) return false;
            for (let i = start; i < trees.length; i += 1) {
                if (bounded(i + 1, left - 1, cover | (trees[i] ?? 0))) return true;
            }
            return false;
        };
        if (bounded(0, k, 0)) return k;
    }
    return trees.length;
}

describe("SpanningTreeCovering", () => {
    it("matches the brute-force tree-cover oracle", () => {
        const expected = oracleCover();
        const final = drain().at(-1) as VisualFrame;
        expect(Number(final.meta.best)).toBe(expected);
    });

    it("reports a certificate whose ratio proves the bound", () => {
        const final = drain().at(-1) as VisualFrame;
        const certificate = Number(final.meta.certificate);
        const best = Number(final.meta.best);
        const vertices = input.vertices.length;
        const parent = Array.from({ length: vertices }, (_, index) => index);
        const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] ?? x)));
        let size = 0;
        input.edges.forEach(([a, b], index) => {
            if ((certificate & (1 << index)) === 0) return;
            size += 1;
            const ra = find(input.vertices.indexOf(a));
            const rb = find(input.vertices.indexOf(b));
            if (ra !== rb) parent[ra] = rb;
        });
        const components = new Set(input.vertices.map((_, index) => find(index))).size;
        const rank = vertices - components;
        expect(size / rank).toBeGreaterThan(best - 1);
        expect(Math.ceil(size / rank - 1e-12)).toBe(best);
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
