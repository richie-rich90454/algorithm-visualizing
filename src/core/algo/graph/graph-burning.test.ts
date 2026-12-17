import { describe, expect, it } from "vitest";
import mod from "./graph-burning";

interface Frame {
    meta: Record<string, unknown>;
    entities: unknown[];
    edges: unknown[];
    layout: string;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function distancesOf(graph: Record<string, string[]>): { labels: string[]; dist: number[][] } {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((v, i) => [v, i]));
    const adjacency = labels.map(() => new Set<number>());
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            const a = index.get(u) as number;
            const b = index.get(v) as number;
            if (a === b) continue;
            adjacency[a].add(b);
            adjacency[b].add(a);
        }
    }
    const dist = labels.map(() => new Array<number>(labels.length).fill(-1));
    for (let s = 0; s < labels.length; s++) {
        dist[s][s] = 0;
        const queue = [s];
        for (let i = 0; i < queue.length; i++) {
            const v = queue[i];
            for (const u of adjacency[v]) {
                if (dist[s][u] === -1) {
                    dist[s][u] = dist[s][v] + 1;
                    queue.push(u);
                }
            }
        }
    }
    return { labels, dist };
}

/** Exhaustive over every ordered source sequence. */
function bruteForceBurning(graph: Record<string, string[]>): number {
    const { labels, dist } = distancesOf(graph);
    const n = labels.length;
    if (n === 0) return 0;
    for (let k = 1; k <= n; k++) {
        const seq: number[] = [];
        const rec = (t: number): boolean => {
            if (t === k) {
                for (let v = 0; v < n; v++) {
                    let best = Number.POSITIVE_INFINITY;
                    for (let i = 0; i < seq.length; i++) {
                        const d = dist[seq[i]][v];
                        if (d >= 0) best = Math.min(best, i + d);
                    }
                    if (best > k - 1) return false;
                }
                return true;
            }
            for (let s = 0; s < n; s++) {
                seq.push(s);
                if (rec(t + 1)) return true;
                seq.pop();
            }
            return false;
        };
        if (rec(0)) return k;
    }
    return n;
}

describe("Graph Burning", () => {
    it("emits graph frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
        }
    });

    it("matches brute force on several graphs", () => {
        const cases: Array<Record<string, string[]>> = [
            (mod.defaultInput as { graph: Record<string, string[]> }).graph, // P6
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] }, // P4
            { H: ["A", "B", "C", "D"], A: ["H"], B: ["H"], C: ["H"], D: ["H"] }, // star
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] }, // C5
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] }, // K4
        ];
        for (const graph of cases) {
            const all = frames({ graph });
            expect(all[all.length - 1].meta.burningNumber).toBe(bruteForceBurning(graph));
        }
    });

    it("reports sources that actually burn the graph in time", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const { labels, dist } = distancesOf(graph);
        const k = Number(finalMeta(mod.defaultInput, "burningNumber"));
        const sources = String(finalMeta(mod.defaultInput, "sources")).split(",").filter(Boolean);
        const index = new Map(labels.map((v, i) => [v, i]));
        for (let v = 0; v < labels.length; v++) {
            let best = Number.POSITIVE_INFINITY;
            sources.forEach((s, i) => {
                const d = dist[index.get(s) as number][v];
                if (d >= 0) best = Math.min(best, i + d);
            });
            expect(best).toBeLessThanOrEqual(k - 1);
        }
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "burningNumber")).toBe(
            finalMeta(mod.defaultInput, "burningNumber"),
        );
        expect(finalMeta(mod.defaultInput, "sources")).toBe(finalMeta(mod.defaultInput, "sources"));
    });
});
