import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./single-linkage-clustering";

type Point = [number, number];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
        usedLines.add(frame.codeLineNumber!);
    });
    expect(usedLines.size).toBe(module.pseudocode!.length);
}

/** Independent oracle: Prim's MST, then cut the k-1 heaviest edges. */
function oracle(points: Point[], k: number): { clusters: string; mergeDistances: number[] } {
    const n = points.length;
    const dist = (a: number, b: number): number =>
        Math.hypot(points[a]![0] - points[b]![0], points[a]![1] - points[b]![1]);
    const inTree = new Array(n).fill(false);
    const best = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(-1);
    best[0] = 0;
    const mst: Array<{ a: number; b: number; w: number }> = [];
    for (let iteration = 0; iteration < n; iteration += 1) {
        let u = -1;
        for (let v = 0; v < n; v += 1) {
            if (!inTree[v] && (u < 0 || best[v] < best[u])) u = v;
        }
        inTree[u] = true;
        if (prev[u] >= 0) mst.push({ a: prev[u], b: u, w: dist(prev[u], u) });
        for (let v = 0; v < n; v += 1) {
            if (!inTree[v] && dist(u, v) < best[v]) {
                best[v] = dist(u, v);
                prev[v] = u;
            }
        }
    }
    mst.sort((left, right) => right.w - left.w);
    const parent = Array.from({ length: n }, (_, index) => index);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
    for (const edge of mst.slice(k - 1)) {
        const ra = find(edge.a);
        const rb = find(edge.b);
        if (ra !== rb) parent[ra] = rb;
    }
    const buckets = new Map<number, number[]>();
    for (let index = 0; index < n; index += 1) {
        const root = find(index);
        const list = buckets.get(root) ?? [];
        list.push(index);
        buckets.set(root, list);
    }
    const clusters = [...buckets.values()]
        .map((group) => group.join("-"))
        .sort()
        .join("|");
    const mergeDistances = mst
        .slice(k - 1)
        .map((edge) => edge.w)
        .reverse();
    return { clusters, mergeDistances };
}

describe("Single-Linkage Clustering", () => {
    it("terminates with well-formed frames", () => {
        checkFrames([...module.run(module.defaultInput)]);
    });

    it("matches an MST-based oracle on the default points", () => {
        const points: Point[] = [
            [0, 0],
            [1, 1],
            [4, 1],
            [6, 2],
            [8, 3],
        ];
        const frames = [...module.run({ points, k: 2 })];
        checkFrames(frames);
        const expected = oracle(points, 2);
        const last = frames[frames.length - 1]!;
        expect(last.meta.clusters).toBe(expected.clusters);
        expect(last.meta.mergeDistances).toEqual(expected.mergeDistances);
        expect(last.meta.clusterCount).toBe(2);
    });

    it("matches the oracle for k = 3 with distinct distances", () => {
        const points: Point[] = [
            [0, 0],
            [1, 0],
            [3, 0],
            [7, 0],
            [15, 0],
        ];
        const frames = [...module.run({ points, k: 3 })];
        checkFrames(frames);
        const expected = oracle(points, 3);
        const last = frames[frames.length - 1]!;
        expect(last.meta.clusters).toBe(expected.clusters);
        expect(last.meta.mergeDistances).toEqual(expected.mergeDistances);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...module.run(module.defaultInput)]);
        const second = JSON.stringify([...module.run(module.defaultInput)]);
        expect(first).toBe(second);
    });
});
