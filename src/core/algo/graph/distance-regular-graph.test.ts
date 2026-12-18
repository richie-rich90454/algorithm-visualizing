/**
 * distance-regular-graph.test.ts – Compares the intersection-array check with
 * a direct definition-based oracle on small graphs.
 */

import { describe, expect, it } from "vitest";
import distanceRegular from "./distance-regular-graph";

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

function adjacencyMatrix(graph: Record<string, string[]>): boolean[][] {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const matrix = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [source, neighbors] of Object.entries(graph)) {
        for (const target of neighbors) {
            const u = index.get(source) as number;
            const v = index.get(target) as number;
            matrix[u][v] = true;
            matrix[v][u] = true;
        }
    }
    return matrix;
}

function distances(adjacency: boolean[][]): number[][] {
    const n = adjacency.length;
    return Array.from({ length: n }, (_, start) => {
        const distance = new Array<number>(n).fill(-1);
        distance[start] = 0;
        const queue = [start];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            for (let v = 0; v < n; v += 1) {
                if (!adjacency[u][v] || distance[v] !== -1) continue;
                distance[v] = distance[u] + 1;
                queue.push(v);
            }
        }
        return distance;
    });
}

/** Directly applies the definition to every ordered pair. */
function isDistanceRegular(adjacency: boolean[][]): boolean {
    const n = adjacency.length;
    const dist = distances(adjacency);
    for (let u = 0; u < n; u += 1) {
        for (let v = 0; v < n; v += 1) {
            if (dist[u][v] === -1) return false;
        }
    }
    const seen = new Map<number, string>();
    for (let u = 0; u < n; u += 1) {
        for (let v = 0; v < n; v += 1) {
            const d = dist[u][v];
            let c = 0;
            let a = 0;
            let b = 0;
            for (let w = 0; w < n; w += 1) {
                if (!adjacency[v][w]) continue;
                if (dist[u][w] === d - 1) c += 1;
                else if (dist[u][w] === d) a += 1;
                else if (dist[u][w] === d + 1) b += 1;
            }
            const key = `${c},${a},${b}`;
            if (seen.has(d) && seen.get(d) !== key) return false;
            seen.set(d, key);
        }
    }
    return true;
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

function randomEdges(n: number, seed: number): Array<[number, number]> {
    let state = seed;
    const rand = (): number => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state;
    };
    const pairs: Array<[number, number]> = [];
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (rand() % 2 === 0) pairs.push([u, v]);
        }
    }
    return pairs;
}

describe("DistanceRegularGraph", () => {
    it("emits well-formed graph frames and references every pseudocode line", () => {
        const referenced = new Set<number>();
        let index = 0;
        for (const frame of distanceRegular.run(distanceRegular.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(distanceRegular.pseudocode!.length);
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
        for (let line = 0; line < distanceRegular.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("agrees with the definition-based oracle on random graphs", () => {
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 4 + (trial % 3);
            const graph = graphFromEdges(n, randomEdges(n, 4093 + trial));
            const expected = isDistanceRegular(adjacencyMatrix(graph));
            const frames = [...distanceRegular.run({ graph })];
            const final = frames[frames.length - 1];
            expect(final.meta.distanceRegular as boolean).toBe(expected);
        }
    });

    it("accepts a six-cycle and K4 and rejects a four-vertex path", () => {
        const cycle = graphFromEdges(6, [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
            [4, 5],
            [5, 0],
        ]);
        const complete = graphFromEdges(4, [
            [0, 1],
            [0, 2],
            [0, 3],
            [1, 2],
            [1, 3],
            [2, 3],
        ]);
        const path = graphFromEdges(4, [
            [0, 1],
            [1, 2],
            [2, 3],
        ]);
        const result = (graph: Record<string, string[]>): boolean => {
            const frames = [...distanceRegular.run({ graph })];
            return frames[frames.length - 1].meta.distanceRegular as boolean;
        };
        expect(result(cycle)).toBe(true);
        expect(result(complete)).toBe(true);
        expect(result(path)).toBe(false);
    });

    it("is deterministic", () => {
        const first = [...distanceRegular.run(distanceRegular.defaultInput)];
        const second = [...distanceRegular.run(distanceRegular.defaultInput)];
        expect(second).toEqual(first);
    });
});
