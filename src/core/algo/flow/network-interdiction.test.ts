/**
 * network-interdiction.test.ts – Brute-force oracle, shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import networkInterdiction from "./network-interdiction";

interface Graph {
    vertices: string[];
    edges: Array<[string, string, number]>;
    source: string;
    sink: string;
    budget: number;
}

const graph = networkInterdiction.defaultInput as Graph;

/** Independent oracle: residual-matrix Edmonds-Karp. */
const maxFlow = (removed: Set<number>): number => {
    const index = new Map(graph.vertices.map((vertex, position) => [vertex, position]));
    const n = graph.vertices.length;
    const residual: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    graph.edges.forEach(([from, to, capacity], edge) => {
        if (removed.has(edge)) {
            return;
        }
        const u = index.get(from) as number;
        const v = index.get(to) as number;
        residual[u][v] = (residual[u][v] ?? 0) + capacity;
    });

    const s = index.get(graph.source) as number;
    const t = index.get(graph.sink) as number;
    let value = 0;
    for (;;) {
        const parent = Array.from({ length: n }, () => -1);
        parent[s] = s;
        const queue = [s];
        while (queue.length > 0 && parent[t] === -1) {
            const u = queue.shift() as number;
            for (let v = 0; v < n; v += 1) {
                if (parent[v] === -1 && (residual[u][v] ?? 0) > 0) {
                    parent[v] = u;
                    queue.push(v);
                }
            }
        }
        if (parent[t] === -1) {
            break;
        }
        let amount = Infinity;
        for (let v = t; v !== s; v = parent[v] as number) {
            amount = Math.min(amount, residual[parent[v] as number][v] ?? 0);
        }
        for (let v = t; v !== s; v = parent[v] as number) {
            const u = parent[v] as number;
            residual[u][v] = (residual[u][v] ?? 0) - amount;
            residual[v][u] = (residual[v][u] ?? 0) + amount;
        }
        value += amount;
    }
    return value;
};

const oracleBest = (): number => {
    let best = Infinity;
    const e = graph.edges.length;
    for (let mask = 0; mask < 1 << e; mask += 1) {
        const chosen: number[] = [];
        for (let bit = 0; bit < e; bit += 1) {
            if (mask & (1 << bit)) {
                chosen.push(bit);
            }
        }
        if (chosen.length > graph.budget) {
            continue;
        }
        best = Math.min(best, maxFlow(new Set(chosen)));
    }
    return best;
};

const collect = () => [...networkInterdiction.run(networkInterdiction.defaultInput)];

describe("NetworkInterdiction", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(3);
        const lineCount = networkInterdiction.pseudocode?.length ?? 0;
        frames.forEach((frame, step) => {
            expect(frame.stepNumber).toBe(step);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBe(graph.vertices.length);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("graph");
        });
    });

    it("matches the brute-force interdiction oracle", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta.bestFlow).toBe(oracleBest());
        const subset = last?.meta.bestSubset as number[];
        expect(subset.length).toBeLessThanOrEqual(graph.budget);
        expect(maxFlow(new Set(subset))).toBe(oracleBest());
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = new Set((networkInterdiction.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(lines);
    });

    it("terminates and is deterministic across runs", () => {
        const signature = (frames: ReturnType<typeof collect>): string =>
            frames
                .map(
                    (frame) =>
                        `${frame.description}|${frame.codeLineNumber}|` +
                        frame.edges.map((e) => `${e.id}:${e.state}`).join(","),
                )
                .join("\n");
        expect(signature(collect())).toBe(signature(collect()));
    });
});
