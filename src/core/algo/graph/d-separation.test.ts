import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import dSeparation from "./d-separation";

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

type Arc = [string, string];

interface Case {
    edges: Arc[];
    x: string[];
    y: string[];
    z: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...dSeparation.run(input)];
}

/**
 * Independent oracle: enumerate simple paths in the underlying graph and
 * decide blocking directly from the collider rule.
 */
function oracle(c: Case): boolean {
    const vertices = [...new Set(c.edges.flatMap(([a, b]) => [a, b]))].sort();
    const neighbors = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const arcs = new Set<string>();
    for (const [a, b] of c.edges) {
        neighbors.get(a)?.push(b);
        neighbors.get(b)?.push(a);
        arcs.add(`${a}>${b}`);
    }
    const z = new Set(c.z);
    const descendants = new Map<string, Set<string>>();
    for (const v of vertices) {
        const seen = new Set<string>([v]);
        const stack = [v];
        while (stack.length > 0) {
            const u = stack.pop() as string;
            for (const w of neighbors.get(u) ?? []) {
                if (arcs.has(`${u}>${w}`) && !seen.has(w)) {
                    seen.add(w);
                    stack.push(w);
                }
            }
        }
        descendants.set(v, seen);
    }

    const activePathExists = ((): boolean => {
        const target = new Set(c.y);
        const start = new Set(c.x);
        const visit = (path: string[]): boolean => {
            const last = path[path.length - 1] as string;
            if (path.length > 1 && target.has(last)) return true;
            for (const next of neighbors.get(last) ?? []) {
                if (path.includes(next)) continue;
                const extended = [...path, next];
                // Check the newly completed triple, if the previous node is internal.
                if (path.length >= 2) {
                    const [p, w] = [path[path.length - 2] as string, last];
                    const collider = arcs.has(`${p}>${w}`) && arcs.has(`${next}>${w}`);
                    const observed = z.has(w);
                    const opened =
                        collider && [...(descendants.get(w) ?? [])].some((d) => z.has(d));
                    if (collider ? !opened : observed) continue;
                }
                if (visit(extended)) return true;
            }
            return false;
        };
        for (const s of start) {
            if (visit([s])) return true;
        }
        return false;
    })();

    return !activePathExists;
}

function randomCase(seedIn: number, n: number, p: number): { c: Case; seed: number } {
    let seed = seedIn;
    const rand = (): number => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
    };
    const names = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const edges: Arc[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (rand() < p) edges.push([names[i] as string, names[j] as string]);
        }
    }
    const shuffled = [...names].sort(() => rand() - 0.5);
    const x = [shuffled[0] as string];
    const y = [shuffled[1] as string];
    const z = shuffled.slice(2, 2 + (rand() < 0.5 ? 1 : 2));
    return { c: { edges, x, y, z }, seed };
}

describe("d-Separation", () => {
    it("matches the path-blocking oracle on random DAGs", () => {
        let seed = 987654321;
        for (let trial = 0; trial < 24; trial += 1) {
            const generated = randomCase(seed, 3 + (trial % 3), 0.45);
            seed = generated.seed;
            const frames = collect(generated.c);
            const last = frames[frames.length - 1];
            expect(last?.meta.separated).toBe(oracle(generated.c));
        }
    });

    it("handles the collider opening example", () => {
        const base: Arc[] = [
            ["A", "B"],
            ["A", "C"],
            ["B", "D"],
            ["C", "D"],
        ];
        expect(oracle({ edges: base, x: ["B"], y: ["C"], z: ["A"] })).toBe(true);
        expect(oracle({ edges: base, x: ["B"], y: ["C"], z: ["D"] })).toBe(false);
        expect(collect({ edges: base, x: ["B"], y: ["C"], z: ["A"] }).at(-1)?.meta.separated).toBe(
            true,
        );
        expect(collect({ edges: base, x: ["B"], y: ["C"], z: ["D"] }).at(-1)?.meta.separated).toBe(
            false,
        );
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(dSeparation.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(dSeparation.pseudocode!.length);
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
        expect(lines.size).toBe(dSeparation.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(dSeparation.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(dSeparation.defaultInput)));
    });
});
