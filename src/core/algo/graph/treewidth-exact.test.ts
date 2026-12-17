import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import treewidthExact from "./treewidth-exact";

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
    return [...treewidthExact.run(input)];
}

/** Independent oracle: enumerate every elimination order. */
function reference(graph: Adjacency): number {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const base: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [from, neighbors] of Object.entries(graph)) {
        const i = index.get(from) as number;
        for (const to of neighbors) {
            const j = index.get(to);
            if (j === undefined || i === j) continue;
            base[i]?.add(j);
            base[j]?.add(i);
        }
    }

    const widthOf = (order: number[]): number => {
        const work = base.map((set) => new Set(set));
        let width = 0;
        for (const v of order) {
            const neighbors = [...(work[v] ?? [])];
            width = Math.max(width, neighbors.length);
            for (let i = 0; i < neighbors.length; i += 1) {
                for (let j = i + 1; j < neighbors.length; j += 1) {
                    work[neighbors[i] as number]?.add(neighbors[j] as number);
                    work[neighbors[j] as number]?.add(neighbors[i] as number);
                }
            }
            for (const w of neighbors) work[w]?.delete(v);
        }
        return width;
    };

    let best = Number.POSITIVE_INFINITY;
    const used = new Set<number>();
    const order: number[] = [];
    const recurse = (): void => {
        if (order.length === n) {
            best = Math.min(best, widthOf(order));
            return;
        }
        for (let v = 0; v < n; v += 1) {
            if (used.has(v)) continue;
            used.add(v);
            order.push(v);
            recurse();
            order.pop();
            used.delete(v);
        }
    };
    recurse();
    return best;
}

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

const complete = (n: number): Adjacency => {
    const names = Array.from({ length: n }, (_, i) => String(i));
    return Object.fromEntries(names.map((v) => [v, names.filter((w) => w !== v)]));
};

const path = (n: number): Adjacency => {
    const names = Array.from({ length: n }, (_, i) => String(i));
    const graph: Adjacency = {};
    for (let i = 0; i < n; i += 1) {
        graph[names[i] as string] = [names[i - 1], names[i + 1]].filter(
            (w): w is string => w !== undefined,
        );
    }
    return graph;
};

describe("Treewidth (Exact)", () => {
    it("matches the permutation oracle on random graphs", () => {
        let seed = 24680;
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
                    if (rand() % 100 < 45) {
                        graph[names[i] as string]?.push(names[j] as string);
                        graph[names[j] as string]?.push(names[i] as string);
                    }
                }
            }
            expect(collect({ graph }).at(-1)?.meta.treewidth).toBe(reference(graph));
        }
    });

    it("matches known values for paths, cycles, and complete graphs", () => {
        for (let n = 2; n <= 6; n += 1) {
            expect(collect({ graph: path(n) }).at(-1)?.meta.treewidth).toBe(1);
            expect(reference(path(n))).toBe(1);
        }
        for (let n = 3; n <= 6; n += 1) {
            expect(collect({ graph: cycle(n) }).at(-1)?.meta.treewidth).toBe(2);
            expect(reference(cycle(n))).toBe(2);
        }
        for (let n = 2; n <= 5; n += 1) {
            expect(collect({ graph: complete(n) }).at(-1)?.meta.treewidth).toBe(n - 1);
            expect(reference(complete(n))).toBe(n - 1);
        }
        expect(collect({ graph: { A: [], B: [], C: [] } }).at(-1)?.meta.treewidth).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(treewidthExact.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(treewidthExact.pseudocode!.length);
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
        expect(lines.size).toBe(treewidthExact.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(treewidthExact.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(treewidthExact.defaultInput)));
    });
});
