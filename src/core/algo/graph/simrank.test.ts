import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import simrank from "./simrank";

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
    return [...simrank.run(input)];
}

function adjacencyOf(graph: Record<string, string[]>, labels: string[]): number[][] {
    const index = new Map(labels.map((l, i) => [l, i]));
    const adj: number[][] = labels.map(() => []);
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            const iu = index.get(u);
            const iv = index.get(v);
            if (iu === undefined || iv === undefined || iu === iv) {
                continue;
            }
            if (!adj[iu]?.includes(iv)) {
                adj[iu]?.push(iv);
            }
            if (!adj[iv]?.includes(iu)) {
                adj[iv]?.push(iu);
            }
        }
    }
    return adj;
}

function reference(adj: number[][], damping: number, maxIterations: number): number[][] {
    const n = adj.length;
    const eps = 1e-9;
    let s: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    for (let t = 1; t <= maxIterations; t += 1) {
        const next: number[][] = Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
        );
        let delta = 0;
        for (let a = 0; a < n; a += 1) {
            for (let b = a + 1; b < n; b += 1) {
                const na = adj[a] ?? [];
                const nb = adj[b] ?? [];
                let sum = 0;
                for (const x of na) {
                    for (const y of nb) {
                        sum += s[x]?.[y] ?? 0;
                    }
                }
                const value =
                    na.length && nb.length ? (damping * sum) / (na.length * nb.length) : 0;
                next[a]![b] = value;
                next[b]![a] = value;
                delta = Math.max(delta, Math.abs(value - (s[a]?.[b] ?? 0)));
            }
        }
        s = next;
        if (delta < eps) {
            break;
        }
    }
    return s;
}

describe("SimRank Similarity", () => {
    it("matches an independent reference on small graphs", () => {
        const graph = (simrank.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
        const adj = adjacencyOf(graph, labels);
        const expected = reference(adj, 0.8, 40);
        const frames = collect(simrank.defaultInput);
        const matrix = frames[frames.length - 1]?.meta.matrix as number[][];
        expect(matrix).toHaveLength(labels.length);
        for (let i = 0; i < expected.length; i += 1) {
            for (let j = 0; j < expected.length; j += 1) {
                expect(matrix[i]?.[j]).toBeCloseTo(expected[i]?.[j] ?? 0, 9);
            }
        }
    });

    it("keeps a symmetric unit diagonal inside [0, 1]", () => {
        const frames = collect(simrank.defaultInput);
        const matrix = frames[frames.length - 1]?.meta.matrix as number[][];
        for (let i = 0; i < matrix.length; i += 1) {
            expect(matrix[i]?.[i]).toBeCloseTo(1, 12);
            for (let j = 0; j < matrix.length; j += 1) {
                const value = matrix[i]?.[j] ?? 0;
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(1);
                expect(value).toBeCloseTo(matrix[j]?.[i] ?? 0, 12);
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(simrank.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(simrank.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(simrank.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(simrank.defaultInput).length;
        expect(count).toBeLessThan(5000);
        expect(JSON.stringify(collect(simrank.defaultInput))).toBe(
            JSON.stringify(collect(simrank.defaultInput)),
        );
    });
});
