import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./robust-spanning-tree";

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

type ScenarioEdge = [string, string, ...number[]];

interface Task {
    vertices: string[];
    edges: ScenarioEdge[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every spanning tree and take the min worst case. */
function bruteForce(task: Task): number {
    const index = new Map(task.vertices.map((v, i) => [v, i]));
    const n = task.vertices.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root] as number;
        return root;
    };
    const scenarios = Math.max(1, ...task.edges.map((e) => Math.max(0, e.length - 2)));
    const weight = (e: ScenarioEdge, s: number): number => {
        const raw = e.slice(2) as number[];
        return raw[s] ?? raw[raw.length - 1] ?? 0;
    };
    let best = Infinity;
    const chosen: number[] = [];
    const walk = (depth: number): void => {
        if (chosen.length === n - 1) {
            let worst = 0;
            for (let s = 0; s < scenarios; s += 1) {
                worst = Math.max(
                    worst,
                    chosen.reduce((sum, e) => sum + weight(task.edges[e] as ScenarioEdge, s), 0),
                );
            }
            best = Math.min(best, worst);
            return;
        }
        if (depth >= task.edges.length) return;
        const [u, v] = task.edges[depth] as ScenarioEdge;
        const a = index.get(u) ?? 0;
        const b = index.get(v) ?? 0;
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent[ra] = rb;
            chosen.push(depth);
            walk(depth + 1);
            chosen.pop();
            parent[ra] = ra;
        }
        walk(depth + 1);
    };
    walk(0);
    return best;
}

function taskFrom(input: Record<string, unknown>): Task {
    return {
        vertices: input.vertices as string[],
        edges: input.edges as ScenarioEdge[],
    };
}

describe("Robust Spanning Tree", () => {
    it("matches the exhaustive tree oracle on the default input", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta.best).toBe(bruteForce(task));
    });

    it("matches the oracle on random small graphs", () => {
        let seed = 987654;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 15; trial += 1) {
            const n = 3 + (rand() % 3);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: ScenarioEdge[] = [];
            for (let i = 1; i < n; i += 1) {
                edges.push([vertices[rand() % i] as string, vertices[i] as string, 1 + (rand() % 9), 1 + (rand() % 9)]);
            }
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 100 < 35) {
                        edges.push([
                            vertices[i] as string,
                            vertices[j] as string,
                            1 + (rand() % 9),
                            1 + (rand() % 9),
                        ]);
                    }
                }
            }
            const frames = collect({ vertices, edges });
            expect(frames.at(-1)?.meta.best).toBe(bruteForce({ vertices, edges }));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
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
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
