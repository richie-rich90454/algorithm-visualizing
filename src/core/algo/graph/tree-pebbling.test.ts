/**
 * tree-pebbling.test.ts – Compares the bottom-up transfer with an exhaustive
 * search over pebble configurations on small trees.
 */

import { describe, expect, it } from "vitest";
import treePebbling from "./tree-pebbling";

const VALID_STATES = new Set([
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

function treeEdges(graph: Record<string, string[]>): Array<[number, number]> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const seen = new Set<string>();
    const edges: Array<[number, number]> = [];
    for (const [source, neighbors] of Object.entries(graph)) {
        for (const target of neighbors) {
            const u = index.get(source) as number;
            const v = index.get(target) as number;
            const key = `${Math.min(u, v)}-${Math.max(u, v)}`;
            if (u === v || seen.has(key)) continue;
            seen.add(key);
            edges.push([Math.min(u, v), Math.max(u, v)]);
        }
    }
    return edges;
}

/** Exhaustive BFS over configurations, allowing moves in any direction. */
function canReachRoot(
    n: number,
    edges: Array<[number, number]>,
    root: number,
    initial: number[],
): boolean {
    const seen = new Set<string>([initial.join(",")]);
    const queue: number[][] = [initial];
    while (queue.length > 0) {
        const config = queue.shift() as number[];
        if (config[root] >= 1) return true;
        for (const [u, v] of edges) {
            for (const [from, to] of [
                [u, v],
                [v, u],
            ]) {
                if (config[from] < 2) continue;
                const next = [...config];
                next[from] -= 2;
                next[to] += 1;
                const key = next.join(",");
                if (seen.has(key)) continue;
                seen.add(key);
                queue.push(next);
            }
        }
    }
    return false;
}

function randomTree(n: number, seed: number): Array<[number, number]> {
    let state = seed;
    const rand = (): number => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state;
    };
    const edges: Array<[number, number]> = [];
    for (let v = 1; v < n; v += 1) edges.push([v, rand() % v]);
    return edges;
}

function graphFromEdges(n: number, pairs: Array<[number, number]>): Record<string, string[]> {
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const adjacency: Record<string, string[]> = Object.fromEntries(
        labels.map((label) => [label, []]),
    );
    for (const [u, v] of pairs) {
        adjacency[labels[u]].push(labels[v]);
        adjacency[labels[v]].push(labels[u]);
    }
    return adjacency;
}

describe("TreePebbling", () => {
    it("emits well-formed graph frames and references every pseudocode line", () => {
        const referenced = new Set<number>();
        let index = 0;
        for (const frame of treePebbling.run(treePebbling.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(treePebbling.pseudocode!.length);
            expect(frame.layout).toBe("graph");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
            index += 1;
        }
        expect(index).toBeGreaterThan(0);
        for (let line = 0; line < treePebbling.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("agrees with exhaustive configuration search on random trees", () => {
        for (let trial = 0; trial < 24; trial += 1) {
            const n = 4 + (trial % 2);
            const edges = randomTree(n, 1777 + trial);
            let state = 31 + trial;
            const rand = (): number => {
                state = (state * 1103515245 + 12345) & 0x7fffffff;
                return state;
            };
            const total = rand() % 7;
            const counts = new Array<number>(n).fill(0);
            for (let i = 0; i < total; i += 1) counts[rand() % n] += 1;
            const pebbles: Record<string, number> = {};
            counts.forEach((count, i) => {
                if (count > 0) pebbles[String.fromCharCode(65 + i)] = count;
            });
            const expected = canReachRoot(n, edges, 0, counts);
            const frames = [
                ...treePebbling.run({ graph: graphFromEdges(n, edges), root: "A", pebbles }),
            ];
            const final = frames[frames.length - 1];
            expect(final.meta.rootReachable as boolean).toBe(expected);
        }
    });

    it("needs the full power of two on a path", () => {
        const graph = graphFromEdges(4, [
            [0, 1],
            [1, 2],
            [2, 3],
        ]);
        const run = (amount: number): boolean => {
            const frames = [...treePebbling.run({ graph, root: "A", pebbles: { D: amount } })];
            return frames[frames.length - 1].meta.rootReachable as boolean;
        };
        expect(run(8)).toBe(true);
        expect(run(7)).toBe(false);
    });

    it("is deterministic", () => {
        const first = [...treePebbling.run(treePebbling.defaultInput)];
        const second = [...treePebbling.run(treePebbling.defaultInput)];
        expect(second).toEqual(first);
    });
});
