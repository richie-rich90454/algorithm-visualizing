import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import cheeger from "./cheeger-constant-exact";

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
    return [...cheeger.run(input)];
}

/** Independent oracle: plain subset enumeration over edge lists. */
function reference(graph: Adjacency): number {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const edges: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const [a, neighbors] of Object.entries(graph)) {
        for (const b of neighbors) {
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (a !== b && !seen.has(key)) {
                seen.add(key);
                edges.push([a, b]);
            }
        }
    }
    const degree = new Map(vertices.map((v) => [v, 0]));
    for (const [a, b] of edges) {
        degree.set(a, (degree.get(a) ?? 0) + 1);
        degree.set(b, (degree.get(b) ?? 0) + 1);
    }
    const half = edges.length;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 1; mask < 2 ** vertices.length; mask += 1) {
        const inside = new Set(vertices.filter((_, i) => (mask & (1 << i)) !== 0));
        let volume = 0;
        for (const v of inside) volume += degree.get(v) ?? 0;
        if (volume === 0 || volume > half) continue;
        let boundary = 0;
        for (const [a, b] of edges) {
            if (inside.has(a) !== inside.has(b)) boundary += 1;
        }
        best = Math.min(best, boundary / volume);
    }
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

describe("Cheeger Constant", () => {
    it("matches the subset oracle on random graphs", () => {
        let seed = 314159;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 8; trial += 1) {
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
            const got = collect({ graph }).at(-1)?.meta.conductance as number;
            expect(Math.abs(got - reference(graph))).toBeLessThan(1e-9);
        }
    });

    it("matches known values for cycles and complete graphs", () => {
        for (let n = 4; n <= 8; n += 2) {
            const got = collect({ graph: cycle(n) }).at(-1)?.meta.conductance as number;
            expect(Math.abs(got - 2 / n)).toBeLessThan(1e-9);
            expect(Math.abs(reference(cycle(n)) - 2 / n)).toBeLessThan(1e-9);
        }
        for (let n = 3; n <= 6; n += 1) {
            const expected = Math.ceil(n / 2) / (n - 1);
            const got = collect({ graph: complete(n) }).at(-1)?.meta.conductance as number;
            expect(Math.abs(got - expected)).toBeLessThan(1e-9);
            expect(Math.abs(reference(complete(n)) - expected)).toBeLessThan(1e-9);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(cheeger.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(cheeger.pseudocode!.length);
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
        expect(lines.size).toBe(cheeger.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(cheeger.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(cheeger.defaultInput)));
    });
});
