import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import betti from "./clique-complex-betti-numbers";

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
    return [...betti.run(input)];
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

function components(graph: Adjacency): number {
    const { vertices, edges } = normalize(graph);
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (v: string): string => {
        let root = v;
        while ((parent.get(root) ?? root) !== root) root = parent.get(root) as string;
        return root;
    };
    for (const [a, b] of edges) parent.set(find(a), find(b));
    return new Set(vertices.map(find)).size;
}

/** Independent f-vector by subset enumeration. */
function fVector(graph: Adjacency): number[] {
    const { vertices, edges } = normalize(graph);
    const n = vertices.length;
    const idx = new Map(vertices.map((v, i) => [v, i]));
    const adj = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of edges) {
        adj[idx.get(a) as number]?.add(idx.get(b) as number);
        adj[idx.get(b) as number]?.add(idx.get(a) as number);
    }
    const counts: number[] = [];
    for (let mask = 1; mask < 2 ** n; mask += 1) {
        let clique = true;
        const members: number[] = [];
        for (let v = 0; v < n; v += 1) if ((mask & (1 << v)) !== 0) members.push(v);
        for (let i = 0; i < members.length && clique; i += 1) {
            for (let j = i + 1; j < members.length; j += 1) {
                if (!adj[members[i] as number]?.has(members[j] as number)) {
                    clique = false;
                    break;
                }
            }
        }
        if (clique) counts[members.length - 1] = (counts[members.length - 1] ?? 0) + 1;
    }
    return counts;
}

/** Independent oracle for triangle-free graphs: the complex is just the graph. */
function triangleFreeReference(graph: Adjacency): number[] {
    const { vertices, edges } = normalize(graph);
    expect(
        fVector(graph)
            .slice(2)
            .every((count) => (count ?? 0) === 0),
    ).toBe(true);
    const beta0 = components(graph);
    return [beta0, edges.length - vertices.length + beta0, 0];
}

const octahedron: Adjacency = {
    A: ["C", "D", "E", "F"],
    B: ["C", "D", "E", "F"],
    C: ["A", "B", "E", "F"],
    D: ["A", "B", "E", "F"],
    E: ["A", "B", "C", "D"],
    F: ["A", "B", "C", "D"],
};

const complete = (n: number): Adjacency => {
    const names = Array.from({ length: n }, (_, i) => String(i));
    return Object.fromEntries(names.map((v) => [v, names.filter((w) => w !== v)]));
};

const cycle = (n: number): Adjacency => {
    const names = Array.from({ length: n }, (_, i) => String(i));
    const graph: Adjacency = {};
    for (let i = 0; i < n; i += 1) {
        graph[names[i] as string] = [
            names[(i + 1) % n] as string,
            names[(i + n - 1) % n] as string,
        ];
    }
    return graph;
};

describe("Clique Complex Betti Numbers", () => {
    it("matches the oracle on random graphs", () => {
        let seed = 606060;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 10; trial += 1) {
            const n = 3 + (trial % 4);
            const names = Array.from({ length: n }, (_, i) => String(i));
            const graph: Adjacency = Object.fromEntries(names.map((v) => [v, [] as string[]]));
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 100 < 50) {
                        graph[names[i] as string]?.push(names[j] as string);
                        graph[names[j] as string]?.push(names[i] as string);
                    }
                }
            }
            const got = String(collect({ graph }).at(-1)?.meta.betti).split(",").map(Number);
            expect(got[0]).toBe(components(graph));
            const f = fVector(graph);
            const euler = f.reduce((total, count, k) => total + (k % 2 === 0 ? count : -count), 0);
            const alternating = got.reduce(
                (total, value, k) => total + (k % 2 === 0 ? value : -value),
                0,
            );
            expect(alternating).toBe(euler);
            for (const value of got) expect(value).toBeGreaterThanOrEqual(0);
        }
    });

    it("matches the exact homology of triangle-free graphs", () => {
        let seed = 5150;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const left = 1 + (trial % 3);
            const right = 1 + ((trial * 2) % 3);
            const names = Array.from({ length: left + right }, (_, i) => String(i));
            const graph: Adjacency = Object.fromEntries(names.map((v) => [v, [] as string[]]));
            for (let i = 0; i < left; i += 1) {
                for (let j = left; j < left + right; j += 1) {
                    if (rand() % 100 < 70) {
                        graph[names[i] as string]?.push(names[j] as string);
                        graph[names[j] as string]?.push(names[i] as string);
                    }
                }
            }
            const got = String(collect({ graph }).at(-1)?.meta.betti).split(",").map(Number);
            expect(got).toEqual(triangleFreeReference(graph).slice(0, got.length));
        }
    });

    it("finds the known homology of the octahedron, a simplex, cycles, and bipartite graphs", () => {
        const octa = String(collect({ graph: octahedron }).at(-1)?.meta.betti)
            .split(",")
            .map(Number);
        expect(octa).toEqual([1, 0, 1]);

        const simplex = String(collect({ graph: complete(4) }).at(-1)?.meta.betti)
            .split(",")
            .map(Number);
        expect(simplex).toEqual([1, 0, 0, 0]);

        for (let n = 4; n <= 7; n += 1) {
            const circle = String(collect({ graph: cycle(n) }).at(-1)?.meta.betti)
                .split(",")
                .map(Number);
            expect(circle.slice(0, 2)).toEqual([1, 1]);
        }

        const twoTriangles: Adjacency = {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B"],
            D: ["E", "F"],
            E: ["D", "F"],
            F: ["D", "E"],
        };
        const got = String(collect({ graph: twoTriangles }).at(-1)?.meta.betti)
            .split(",")
            .map(Number);
        expect(got.slice(0, 2)).toEqual([2, 0]);

        const bipartite: Adjacency = {
            A: ["D", "E", "F"],
            B: ["D", "E", "F"],
            C: ["D", "E", "F"],
            D: ["A", "B", "C"],
            E: ["A", "B", "C"],
            F: ["A", "B", "C"],
        };
        expect(
            String(collect({ graph: bipartite }).at(-1)?.meta.betti)
                .split(",")
                .map(Number),
        ).toEqual(triangleFreeReference(bipartite).slice(0, 2));
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(betti.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(betti.pseudocode!.length);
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
        expect(lines.size).toBe(betti.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(betti.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(betti.defaultInput)));
    });
});
