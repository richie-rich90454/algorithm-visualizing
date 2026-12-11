import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-edge-disjoint-spanning-trees";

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

type Pair = [string, string];

interface Task {
    vertices: string[];
    edges: Pair[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: search for k edge-disjoint spanning trees directly. */
function bruteForce(task: Task): number {
    const n = task.vertices.length;
    const index = new Map(task.vertices.map((v, i) => [v, i]));

    const allTrees = (available: number[]): number[][] => {
        const trees: number[][] = [];
        const parent = Array.from({ length: n }, (_, i) => i);
        const find = (x: number): number => {
            while (parent[x] !== x) x = parent[x] as number;
            return x;
        };
        const chosen: number[] = [];
        const pick = (from: number): void => {
            if (chosen.length === n - 1) {
                trees.push([...chosen]);
                return;
            }
            for (let i = from; i < available.length; i += 1) {
                const edge = available[i] as number;
                const [u, v] = task.edges[edge] as Pair;
                const a = find(index.get(u) ?? 0);
                const b = find(index.get(v) ?? 0);
                if (a === b) continue;
                parent[a] = b;
                chosen.push(edge);
                pick(i + 1);
                chosen.pop();
                parent[a] = a;
            }
        };
        pick(0);
        return trees;
    };

    const pack = (k: number, available: number[]): boolean => {
        if (k === 0) return true;
        for (const tree of allTrees(available)) {
            const rest = available.filter((e) => !tree.includes(e));
            if (pack(k - 1, rest)) return true;
        }
        return false;
    };

    const available = task.edges.map((_, i) => i);
    for (let k = Math.floor(task.edges.length / Math.max(1, n - 1)); k >= 1; k -= 1) {
        if (pack(k, available)) return k;
    }
    return 0;
}

function taskFrom(input: Record<string, unknown>): Task {
    return {
        vertices: input.vertices as string[],
        edges: input.edges as Pair[],
    };
}

describe("Maximum Edge-Disjoint Spanning Trees", () => {
    it("matches the constructive oracle on the default input", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta.best).toBe(bruteForce(task));
        expect(bruteForce(task)).toBe(2);
    });

    it("matches the oracle on random small graphs", () => {
        let seed = 13579;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 3 + (rand() % 3);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Pair[] = [];
            for (let i = 1; i < n; i += 1) {
                edges.push([vertices[rand() % i] as string, vertices[i] as string]);
            }
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 100 < 30) {
                        edges.push([vertices[i] as string, vertices[j] as string]);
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
