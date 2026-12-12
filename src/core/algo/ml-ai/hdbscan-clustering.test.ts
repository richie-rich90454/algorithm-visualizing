/**
 * hdbscan-clustering.test.ts - Brute-force core distances and Kruskal MST,
 * cluster recovery, permutation invariance, noise handling, frame shape, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { coreDistances, mutualReachabilityMst } from "./hdbscan-clustering";
import type { VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

interface HdbscanInput {
    points: number[][];
    minSamples: number;
    minClusterSize: number;
}

const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

function toPoints(rows: number[][]): Point[] {
    return rows.map((row) => ({ x: row[0]!, y: row[1]! }));
}

/** Kruskal on the complete mutual reachability graph. */
function kruskalWeights(points: Point[], core: number[]): number[] {
    const edges: Array<[number, number]> = [];
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            edges.push([Math.max(core[i]!, core[j]!, dist(points[i]!, points[j]!)), i * 1000 + j]);
        }
    }
    edges.sort((a, b) => a[0]! - b[0]!);
    const parent = points.map((_p, i) => i);
    const find = (v: number): number => {
        while (parent[v] !== v) {
            parent[v] = parent[parent[v]!]!;
            v = parent[v]!;
        }
        return v;
    };
    const weights: number[] = [];
    for (const [w, code] of edges) {
        const u = Math.floor(code / 1000);
        const v = code % 1000;
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent[ru] = rv;
            weights.push(w);
        }
    }
    return weights;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((e) => e.id));
        frame.edges.forEach((edge) => {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        });
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("HDBSCAN Clustering", () => {
    const input = mod.defaultInput as HdbscanInput;

    it("matches brute-force core distances and a Kruskal MST", () => {
        const points = toPoints(input.points);
        const core = coreDistances(points, input.minSamples);
        core.forEach((value, i) => {
            const sorted = points
                .filter((_p, j) => j !== i)
                .map((p) => dist(points[i]!, p))
                .sort((a, b) => a - b);
            expect(value).toBeCloseTo(sorted[input.minSamples - 1]!, 12);
        });
        const mst = mutualReachabilityMst(points, core);
        expect(mst.length).toBe(points.length - 1);
        const primWeights = mst.map((edge) => edge.w).sort((a, b) => a - b);
        const kruskal = kruskalWeights(points, core);
        primWeights.forEach((w, index) => expect(w).toBeCloseTo(kruskal[index]!, 12));
    });

    it("recovers the three dense groups and labels the outliers as noise", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const labels = final["labels"] as number[];
        expect(Number(final["clusterCount"])).toBe(3);
        const groups = [
            input.points.slice(0, 4).map((_p, i) => i),
            input.points.slice(4, 8).map((_p, i) => i + 4),
            input.points.slice(8, 12).map((_p, i) => i + 8),
        ];
        for (const group of groups) {
            const label = labels[group[0]!]!;
            expect(label).toBeGreaterThanOrEqual(0);
            group.forEach((index) => expect(labels[index]).toBe(label));
        }
        expect(labels[12]).toBe(-1);
        expect(labels[13]).toBe(-1);
    });

    it("is invariant to the input order", () => {
        const order = [5, 0, 13, 9, 2, 11, 7, 1, 12, 4, 8, 3, 10, 6];
        const permuted = order.map((index) => input.points[index]!);
        const base = [...mod.run(input)].at(-1)!.meta["labels"] as number[];
        const moved = [...mod.run({ ...input, points: permuted })].at(-1)!.meta[
            "labels"
        ] as number[];
        const restored = new Array<number>(order.length).fill(-1);
        order.forEach((original, position) => {
            restored[original] = moved[position]!;
        });
        const partitionOf = (labels: number[]): { groups: string[]; noise: number[] } => {
            const byLabel = new Map<number, number[]>();
            labels.forEach((label, index) => {
                if (label < 0) return;
                const list = byLabel.get(label) ?? [];
                list.push(index);
                byLabel.set(label, list);
            });
            const groups = [...byLabel.values()]
                .map((group) => group.sort((a, b) => a - b).join(","))
                .sort();
            const noise = labels
                .map((label, index) => (label < 0 ? index : -1))
                .filter((index) => index >= 0)
                .sort((a, b) => a - b);
            return { groups, noise };
        };
        expect(partitionOf(base)).toEqual(partitionOf(restored));
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
