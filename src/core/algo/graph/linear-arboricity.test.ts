import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import linearArboricity from "./linear-arboricity";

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
    return [...linearArboricity.run(input)];
}

function edgeList(graph: Adjacency): Array<[string, string]> {
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const [a, neighbors] of Object.entries(graph)) {
        for (const b of neighbors) {
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (a !== b && !seen.has(key)) {
                seen.add(key);
                out.push([a, b]);
            }
        }
    }
    return out;
}

/** Independent oracle: try every edge coloring with k colors, k ascending. */
function reference(graph: Adjacency): number {
    const edges = edgeList(graph);
    const m = edges.length;
    if (m === 0) return 0;
    for (let k = 1; k <= m; k += 1) {
        const color = Array.from({ length: m }, () => 0);
        const valid = (): boolean => {
            for (let c = 0; c < k; c += 1) {
                const deg = new Map<string, number>();
                const parent = new Map<string, string>();
                const find = (v: string): string => {
                    let root = v;
                    while ((parent.get(root) ?? root) !== root) root = parent.get(root) as string;
                    return root;
                };
                for (let e = 0; e < m; e += 1) {
                    if (color[e] !== c) continue;
                    const [u, v] = edges[e] as [string, string];
                    if ((deg.get(u) ?? 0) >= 2 || (deg.get(v) ?? 0) >= 2) return false;
                    if (find(u) === find(v)) return false;
                    parent.set(find(u), find(v));
                    deg.set(u, (deg.get(u) ?? 0) + 1);
                    deg.set(v, (deg.get(v) ?? 0) + 1);
                }
            }
            return true;
        };
        const total = k ** m;
        for (let code = 0; code < total; code += 1) {
            let value = code;
            for (let e = 0; e < m; e += 1) {
                color[e] = value % k;
                value = Math.floor(value / k);
            }
            if (valid()) return k;
        }
    }
    return m;
}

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

const star = (d: number): Adjacency => {
    const graph: Adjacency = { c: [] };
    for (let i = 0; i < d; i += 1) {
        graph.c?.push(`l${i}`);
        graph[`l${i}`] = ["c"];
    }
    return graph;
};

describe("Linear Arboricity", () => {
    it("matches the exhaustive-coloring oracle on random graphs", () => {
        let seed = 777001;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const n = 3 + (trial % 3);
            const names = Array.from({ length: n }, (_, i) => String(i));
            const graph: Adjacency = Object.fromEntries(names.map((v) => [v, [] as string[]]));
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 100 < 40) {
                        graph[names[i] as string]?.push(names[j] as string);
                        graph[names[j] as string]?.push(names[i] as string);
                    }
                }
            }
            expect(collect({ graph }).at(-1)?.meta.linearArboricity).toBe(reference(graph));
        }
    });

    it("matches the known values for paths, cycles, stars, and complete graphs", () => {
        for (let n = 2; n <= 6; n += 1) {
            expect(collect({ graph: path(n) }).at(-1)?.meta.linearArboricity).toBe(1);
            expect(reference(path(n))).toBe(1);
        }
        for (let n = 3; n <= 6; n += 1) {
            expect(collect({ graph: cycle(n) }).at(-1)?.meta.linearArboricity).toBe(2);
            expect(reference(cycle(n))).toBe(2);
        }
        for (let d = 1; d <= 4; d += 1) {
            expect(collect({ graph: star(d) }).at(-1)?.meta.linearArboricity).toBe(
                Math.ceil(d / 2),
            );
            expect(reference(star(d))).toBe(Math.ceil(d / 2));
        }
        for (let n = 3; n <= 5; n += 1) {
            expect(collect({ graph: complete(n) }).at(-1)?.meta.linearArboricity).toBe(
                Math.ceil(n / 2),
            );
            expect(reference(complete(n))).toBe(Math.ceil(n / 2));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(linearArboricity.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(linearArboricity.pseudocode!.length);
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
        expect(lines.size).toBe(linearArboricity.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(linearArboricity.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(linearArboricity.defaultInput)));
    });
});
