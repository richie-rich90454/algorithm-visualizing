/**
 * robust-shortest-path.test.ts – Independent optimality check.
 *
 * Recomputes each scenario's optimum with Dijkstra, enumerates all simple
 * paths independently, and confirms the returned route has minimum worst-case
 * regret. Also checks frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { robustShortestPath, type RobustEdge } from "./robust-shortest-path";

const NODES = ["A", "B", "C", "D"];
const EDGES: RobustEdge[] = [
    ["A", "B", 1, 3],
    ["A", "C", 3, 1],
    ["B", "D", 1, 3],
    ["B", "C", 1, 1],
    ["C", "D", 3, 1],
];

function dijkstra(edges: RobustEdge[], start: string, scenario: number): Map<string, number> {
    const nodes = [...new Set(edges.flatMap(([u, v]) => [u, v]))];
    const dist = new Map<string, number>(nodes.map((n) => [n, Infinity]));
    const done = new Set<string>();
    dist.set(start, 0);
    while (done.size < nodes.length) {
        let u: string | null = null;
        let best = Infinity;
        for (const n of nodes) {
            if (!done.has(n) && (dist.get(n) as number) < best) {
                best = dist.get(n) as number;
                u = n;
            }
        }
        if (u === null) break;
        done.add(u);
        for (const [a, b, w1, w2] of edges) {
            const w = scenario === 0 ? w1 : w2;
            if (a === u && (dist.get(u) as number) + w < (dist.get(b) as number)) {
                dist.set(b, (dist.get(u) as number) + w);
            }
        }
    }
    return dist;
}

function allPaths(edges: RobustEdge[], start: string, target: string): string[][] {
    const adj = new Map<string, string[]>();
    for (const [u, v] of edges) {
        adj.set(u, [...(adj.get(u) ?? []), v]);
    }
    const out: string[][] = [];
    const dfs = (u: string, path: string[]): void => {
        if (u === target) {
            out.push([...path]);
            return;
        }
        for (const v of adj.get(u) ?? []) {
            if (!path.includes(v)) dfs(v, [...path, v]);
        }
    };
    dfs(start, [start]);
    return out;
}

function pathCost(path: string[], scenario: number): number {
    let total = 0;
    for (let i = 0; i + 1 < path.length; i += 1) {
        const edge = EDGES.find(([a, b]) => a === path[i] && b === path[i + 1]);
        total += edge ? (scenario === 0 ? edge[2] : edge[3]) : Infinity;
    }
    return total;
}

describe("Robust Shortest Path", () => {
    it("returns the minimum worst-case-regret path", () => {
        const result = robustShortestPath(NODES, EDGES, "A", "D");
        expect(result).not.toBeNull();
        const opt = [0, 1].map((s) => dijkstra(EDGES, "A", s).get("D") as number);
        const regretOf = (path: string[]): number =>
            Math.max(...[0, 1].map((s) => pathCost(path, s) - opt[s]!));
        const bestRegret = Math.min(...allPaths(EDGES, "A", "D").map(regretOf));
        expect(result!.regret).toBe(bestRegret);
        expect(regretOf(result!.path)).toBe(result!.regret);
    });

    it("returns null when the target is unreachable", () => {
        expect(robustShortestPath(["A", "B"], [], "A", "B")).toBeNull();
    });

    it("emits well-shaped frames", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(4);
            expect(frame.edges).toHaveLength(5);
            expect(frame.description.length).toBeGreaterThan(0);
        }
        const last = frames[frames.length - 1]!;
        expect(last.meta["regret"]).toBe(robustShortestPath(NODES, EDGES, "A", "D")!.regret);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
    });
});
