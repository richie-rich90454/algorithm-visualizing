import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./inverse-spanning-tree";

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

type WeightedEdge = [string, string, number];

interface Task {
    vertices: string[];
    edges: WeightedEdge[];
    tree: Array<[string, string]>;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

const key = (a: string, b: string): string => [a, b].sort().join("|");

/** Independent oracle: cycle-property lower bound plus an MST recomputation. */
function oracle(task: Task): { total: number; adjusted: Map<string, number> } {
    const adjacency = new Map<string, Array<[string, number]>>(
        task.vertices.map((v) => [v, []]),
    );
    const weightByKey = new Map<string, number>();
    task.edges.forEach(([a, b, w], index) => {
        adjacency.get(a)?.push([b, index]);
        adjacency.get(b)?.push([a, index]);
        if (!weightByKey.has(key(a, b))) weightByKey.set(key(a, b), w);
    });
    const treeKeys = new Set(task.tree.map(([a, b]) => key(a, b)));
    const adjusted = new Map(weightByKey);
    let total = 0;
    for (const [a, b, w] of task.edges) {
        if (treeKeys.has(key(a, b))) continue;
        // Depth-first walk of the tree path, tracking its maximum.
        let pathMax = -Infinity;
        const stack: Array<[string, number, Set<string>]> = [[a, -Infinity, new Set([a])]];
        while (stack.length > 0) {
            const [u, current, seen] = stack.pop() as [string, number, Set<string>];
            if (u === b) {
                pathMax = current;
                break;
            }
            for (const [v, index] of adjacency.get(u) ?? []) {
                if (seen.has(v) || !treeKeys.has(key(u, v))) continue;
                const next = Math.max(current, task.edges[index]![2]);
                const nextSeen = new Set(seen);
                nextSeen.add(v);
                stack.push([v, next, nextSeen]);
            }
        }
        if (pathMax > w) {
            total += pathMax - w;
            adjusted.set(key(a, b), pathMax);
        }
    }
    return { total, adjusted };
}

/** Independent Kruskal total weight. */
function kruskal(vertices: string[], adjusted: Map<string, number>): number {
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let r = x;
        while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
        while ((parent.get(x) ?? x) !== r) {
            const next = parent.get(x) as string;
            parent.set(x, r);
            x = next;
        }
        return r;
    };
    const sorted = [...adjusted.entries()].sort((a, b) => a[1] - b[1]);
    let total = 0;
    for (const [pair, w] of sorted) {
        const [a, b] = pair.split("|") as [string, string];
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            total += w;
        }
    }
    return total;
}

function taskFrom(input: Record<string, unknown>): Task {
    return {
        vertices: input.vertices as string[],
        edges: input.edges as WeightedEdge[],
        tree: input.tree as Array<[string, string]>,
    };
}

describe("Inverse Minimum Spanning Tree", () => {
    it("matches the oracle on the default input", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const { total, adjusted } = oracle(task);
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta.totalIncrease).toBe(total);
        expect(total).toBe(5);

        const treeWeight = task.tree.reduce(
            (sum, [a, b]) => sum + (adjusted.get(key(a, b)) ?? 0),
            0,
        );
        expect(kruskal(task.vertices, adjusted)).toBe(treeWeight);

        const finalEdges = frames.at(-1)?.edges ?? [];
        for (const edge of finalEdges) {
            const pair = key(edge.sourceId.slice(5), edge.targetId.slice(5));
            expect(Number(edge.label)).toBe(adjusted.get(pair));
        }
    });

    it("matches the oracle on random small graphs", () => {
        let seed = 424242;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const n = 3 + (rand() % 4);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const tree: Array<[string, string]> = [];
            for (let i = 1; i < n; i += 1) {
                tree.push([vertices[rand() % i] as string, vertices[i] as string]);
            }
            const edges: WeightedEdge[] = tree.map(([a, b]) => [a, b, 1 + (rand() % 9)]);
            const used = new Set(tree.map(([a, b]) => key(a, b)));
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    const pair = key(vertices[i] as string, vertices[j] as string);
                    if (!used.has(pair) && rand() % 100 < 35) {
                        used.add(pair);
                        edges.push([vertices[i] as string, vertices[j] as string, 1 + (rand() % 9)]);
                    }
                }
            }
            const task: Task = { vertices, edges, tree };
            const { total, adjusted } = oracle(task);
            const frames = collect(task);
            expect(Number(frames.at(-1)?.meta.totalIncrease)).toBe(total);
            const treeWeight = tree.reduce((sum, [a, b]) => sum + (adjusted.get(key(a, b)) ?? 0), 0);
            expect(kruskal(vertices, adjusted)).toBe(treeWeight);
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
