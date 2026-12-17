/**
 * link-clustering.test.ts – Best partition density checked against an
 * independent dendrogram reference and a global brute-force upper bound, plus
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./link-clustering";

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
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (u !== v && !seen.has(key)) {
                seen.add(key);
                edges.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    return edges.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

function density(clusters: number[][], edges: Array<[string, string]>): number {
    const m = edges.length;
    if (m === 0) return 0;
    let sum = 0;
    for (const cluster of clusters) {
        const vertices = new Set<string>();
        for (const index of cluster) {
            const [u, v] = edges[index] as [string, string];
            vertices.add(u);
            vertices.add(v);
        }
        const mc = cluster.length;
        const nc = vertices.size;
        if (nc > 2) sum += (mc * (mc - nc)) / (nc - 2);
    }
    return (2 / m) * sum;
}

/** Independent reimplementation of the single-linkage dendrogram evaluation. */
function referenceBestDensity(graph: Record<string, string[]>): number {
    const edges = edgeList(graph);
    const m = edges.length;
    if (m < 2) return 0;
    const neighborhood = edges.map(([u, v]) => {
        const set = new Set<number>();
        edges.forEach(([a, b], j) => {
            if (a === u || a === v || b === u || b === v) set.add(j);
        });
        return set;
    });
    const pairs: Array<{ i: number; j: number; sim: number }> = [];
    for (let i = 0; i < m; i += 1) {
        for (let j = i + 1; j < m; j += 1) {
            let inter = 0;
            for (const value of neighborhood[i] as Set<number>) {
                if (neighborhood[j]?.has(value)) inter += 1;
            }
            const union = (neighborhood[i]?.size ?? 0) + (neighborhood[j]?.size ?? 0) - inter;
            pairs.push({ i, j, sim: union === 0 ? 0 : inter / union });
        }
    }
    pairs.sort((a, b) => b.sim - a.sim || a.i - b.i || a.j - b.j);
    const parent = Array.from({ length: m }, (_, index) => index);
    const find = (x: number): number =>
        parent[x] === x ? x : (parent[x] = find(parent[x] as number));
    const groups = (): number[][] => {
        const map = new Map<number, number[]>();
        for (let i = 0; i < m; i += 1) {
            const root = find(i);
            const list = map.get(root);
            if (list) list.push(i);
            else map.set(root, [i]);
        }
        return [...map.values()];
    };
    let best = density(groups(), edges);
    for (const { i, j } of pairs) {
        if (find(i) === find(j)) continue;
        parent[find(j)] = find(i);
        best = Math.max(best, density(groups(), edges));
    }
    return best;
}

/** Brute force over all set partitions, used as a global upper bound. */
function bruteMaxDensity(graph: Record<string, string[]>): number {
    const edges = edgeList(graph);
    const m = edges.length;
    if (m === 0) return 0;
    let best = -Infinity;
    const labels = new Array<number>(m).fill(0);
    const visit = (index: number, maxUsed: number): void => {
        if (index === m) {
            const groups = new Map<number, number[]>();
            labels.forEach((label, edgeIndex) => {
                const list = groups.get(label);
                if (list) list.push(edgeIndex);
                else groups.set(label, [edgeIndex]);
            });
            best = Math.max(best, density([...groups.values()], edges));
            return;
        }
        for (let label = 0; label <= maxUsed + 1; label += 1) {
            labels[index] = label;
            visit(index + 1, Math.max(maxUsed, label));
        }
    };
    visit(0, -1);
    return best;
}

describe("Link Clustering", () => {
    it("matches an independent dendrogram reference on small graphs", () => {
        const graphs: Array<Record<string, string[]>> = [
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const best = final?.meta.bestDensity as number;
            expect(best).toBeCloseTo(referenceBestDensity(graph), 9);
            expect(best).toBeLessThanOrEqual(bruteMaxDensity(graph) + 1e-9);
        }
    });

    it("reports a partition whose density equals the reported best", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1];
        const labels = (final?.meta.bestClusters as string[]) ?? [];
        const edges = edgeList((mod.defaultInput as { graph: Record<string, string[]> }).graph);
        const clusters = labels.map((entry) =>
            entry.split(",").map((label) => Number(label.replace(/^e(\d+).*$/, "$1"))),
        );
        const flat = clusters.flat().sort((a, b) => a - b);
        expect(flat).toEqual(Array.from({ length: edges.length }, (_, i) => i));
        expect(density(clusters, edges)).toBeCloseTo(final?.meta.bestDensity as number, 9);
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
