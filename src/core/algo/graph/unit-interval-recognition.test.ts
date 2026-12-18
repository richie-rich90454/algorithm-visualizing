/**
 * unit-interval-recognition.test.ts – Compares the three-sweep algorithm with
 * an exhaustive search for an umbrella-free ordering.
 */

import { describe, expect, it } from "vitest";
import unitInterval from "./unit-interval-recognition";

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
    const adjacency = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [source, neighbors] of Object.entries(graph)) {
        for (const target of neighbors) {
            const u = index.get(source) as number;
            const v = index.get(target) as number;
            adjacency[u][v] = true;
            adjacency[v][u] = true;
        }
    }
    return adjacency;
}

function permutations(n: number): number[][] {
    const result: number[][] = [];
    const used = new Array<boolean>(n).fill(false);
    const build = (prefix: number[]): void => {
        if (prefix.length === n) {
            result.push([...prefix]);
            return;
        }
        for (let value = 0; value < n; value += 1) {
            if (used[value]) continue;
            used[value] = true;
            prefix.push(value);
            build(prefix);
            prefix.pop();
            used[value] = false;
        }
    };
    build([]);
    return result;
}

/** A graph is proper (unit) interval iff some ordering is umbrella-free. */
function hasUmbrellaFreeOrdering(adjacency: boolean[][]): boolean {
    const n = adjacency.length;
    for (const order of permutations(n)) {
        let ok = true;
        for (let i = 0; i < n && ok; i += 1) {
            for (let j = i + 1; j < n && ok; j += 1) {
                for (let k = j + 1; k < n && ok; k += 1) {
                    if (!adjacency[order[i]][order[k]]) continue;
                    if (!adjacency[order[i]][order[j]] || !adjacency[order[j]][order[k]])
                        ok = false;
                }
            }
        }
        if (ok) return true;
    }
    return false;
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

describe("UnitIntervalRecognition", () => {
    it("emits well-formed graph frames and references every pseudocode line", () => {
        const referenced = new Set<number>();
        let index = 0;
        for (const frame of unitInterval.run(unitInterval.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(unitInterval.pseudocode!.length);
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
        for (let line = 0; line < unitInterval.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("agrees with exhaustive umbrella-free search on random graphs", () => {
        for (let trial = 0; trial < 24; trial += 1) {
            const n = 4 + (trial % 3);
            const graph = graphFromEdges(n, randomEdges(n, 1229 + trial));
            const expected = hasUmbrellaFreeOrdering(adjacencyMatrix(graph));
            const frames = [...unitInterval.run({ graph })];
            const final = frames[frames.length - 1];
            expect(final.meta.unitInterval as boolean).toBe(expected);
        }
    });

    it("accepts a path and rejects a four-cycle and a claw", () => {
        const path = graphFromEdges(5, [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
        ]);
        const cycle = graphFromEdges(4, [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
        ]);
        const claw = graphFromEdges(4, [
            [0, 1],
            [0, 2],
            [0, 3],
        ]);
        const result = (graph: Record<string, string[]>): boolean => {
            const frames = [...unitInterval.run({ graph })];
            return frames[frames.length - 1].meta.unitInterval as boolean;
        };
        expect(result(path)).toBe(true);
        expect(result(cycle)).toBe(false);
        expect(result(claw)).toBe(false);
    });

    it("is deterministic", () => {
        const first = [...unitInterval.run(unitInterval.defaultInput)];
        const second = [...unitInterval.run(unitInterval.defaultInput)];
        expect(second).toEqual(first);
    });
});
