import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import curvature from "./ollivier-ricci-curvature";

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

type Adjacency = Record<string, string[]>;

function collect(input: unknown): VisualFrame[] {
    return [...curvature.run(input)];
}

function normalize(graph: Adjacency): { vertices: string[]; edges: Array<[string, string]> } {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, neighbors] of Object.entries(graph)) {
        for (const b of neighbors) {
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (a !== b && !seen.has(key)) {
                seen.add(key);
                edges.push([a, b]);
            }
        }
    }
    return { vertices, edges };
}

function measure(graph: Adjacency, v: string): Map<string, number> {
    const { vertices } = normalize(graph);
    const degree = graph[v]?.length ?? 0;
    const mass = new Map<string, number>(vertices.map((w) => [w, 0]));
    if (degree === 0) {
        mass.set(v, 1);
        return mass;
    }
    mass.set(v, 0.5);
    for (const w of graph[v] ?? []) mass.set(w, (mass.get(w) ?? 0) + 0.5 / degree);
    return mass;
}

/** Tree oracle: W1 is the sum of the absolute net mass across every edge. */
function treeW1(graph: Adjacency, u: string, v: string): number {
    const { edges } = normalize(graph);
    const mu = measure(graph, u);
    const nu = measure(graph, v);
    let total = 0;
    for (const [a, b] of edges) {
        const neighbors = new Map<string, string[]>();
        for (const [p, q] of edges) {
            if (p === a && q === b) continue;
            neighbors.set(p, [...(neighbors.get(p) ?? []), q]);
            neighbors.set(q, [...(neighbors.get(q) ?? []), p]);
        }
        const side = new Set<string>();
        const stack = [a];
        while (stack.length > 0) {
            const x = stack.pop() as string;
            if (side.has(x)) continue;
            side.add(x);
            for (const y of neighbors.get(x) ?? []) stack.push(y);
        }
        let net = 0;
        for (const x of side) net += (mu.get(x) ?? 0) - (nu.get(x) ?? 0);
        total += Math.abs(net);
    }
    return total;
}

function edgeCurvatures(frames: VisualFrame[]): Map<string, number> {
    const last = frames.at(-1);
    const values = (last?.meta.curvatures as number[]) ?? [];
    const names = String(last?.meta.edgeList ?? "").split(",");
    return new Map(names.map((name, i) => [name, values[i] ?? 0]));
}

const complete = (n: number): Adjacency => {
    const names = Array.from({ length: n }, (_, i) => String(i));
    return Object.fromEntries(names.map((v) => [v, names.filter((w) => w !== v)]));
};

const randomTree = (n: number, rand: () => number): Adjacency => {
    const names = Array.from({ length: n }, (_, i) => String(i));
    const graph: Adjacency = Object.fromEntries(names.map((v) => [v, [] as string[]]));
    for (let i = 1; i < n; i += 1) {
        const parent = names[rand() % i] as string;
        graph[names[i] as string]?.push(parent);
        graph[parent]?.push(names[i] as string);
    }
    return graph;
};

describe("Ollivier-Ricci Curvature", () => {
    it("matches the tree net-flow oracle on random trees", () => {
        let seed = 20261213;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 6; trial += 1) {
            const graph = randomTree(3 + (trial % 5), rand);
            const got = edgeCurvatures(collect({ graph }));
            for (const [a, b] of normalize(graph).edges) {
                const expected = 1 - treeW1(graph, a, b);
                expect(Math.abs((got.get(`${a}-${b}`) ?? Number.NaN) - expected)).toBeLessThan(
                    1e-5,
                );
            }
        }
    });

    it("matches the closed form on complete graphs and the triangle", () => {
        for (let n = 3; n <= 5; n += 1) {
            const expected = 1 - (n - 2) / (2 * (n - 1));
            for (const value of edgeCurvatures(collect({ graph: complete(n) })).values()) {
                expect(Math.abs(value - expected)).toBeLessThan(1e-5);
            }
        }
        for (const value of edgeCurvatures(collect({ graph: complete(3) })).values()) {
            expect(Math.abs(value - 0.75)).toBeLessThan(1e-5);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(curvature.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(curvature.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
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
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(curvature.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(curvature.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(curvature.defaultInput)));
    });
});
