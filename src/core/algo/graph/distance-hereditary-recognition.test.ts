/**
 * distance-hereditary-recognition.test.ts – Checks the reduction against the
 * defining property: every induced subgraph preserves original distances.
 */

import { describe, expect, it } from "vitest";
import distanceHereditary from "./distance-hereditary-recognition";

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

function bfs(adjacency: boolean[][], allowed: boolean[], start: number): number[] {
    const n = adjacency.length;
    const distance = new Array<number>(n).fill(-1);
    distance[start] = 0;
    const queue = [start];
    while (queue.length > 0) {
        const u = queue.shift() as number;
        for (let v = 0; v < n; v += 1) {
            if (!allowed[v] || !adjacency[u][v] || distance[v] !== -1) continue;
            distance[v] = distance[u] + 1;
            queue.push(v);
        }
    }
    return distance;
}

/** Directly checks that every induced subgraph is isometric. */
function isDistanceHereditary(graph: Record<string, string[]>): boolean {
    const adjacency = adjacencyMatrix(graph);
    const n = adjacency.length;
    const full = new Array<boolean>(n).fill(true);
    const original = Array.from({ length: n }, (_, u) => bfs(adjacency, full, u));
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const allowed = Array.from({ length: n }, (_, i) => (mask & (1 << i)) !== 0);
        for (let u = 0; u < n; u += 1) {
            if (!allowed[u]) continue;
            const induced = bfs(adjacency, allowed, u);
            for (let v = 0; v < n; v += 1) {
                if (!allowed[v] || induced[v] === -1) continue;
                if (induced[v] !== original[u][v]) return false;
            }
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

describe("DistanceHereditaryRecognition", () => {
    it("emits well-formed graph frames and references every pseudocode line", () => {
        const referenced = new Set<number>();
        let index = 0;
        for (const frame of distanceHereditary.run(distanceHereditary.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(
                distanceHereditary.pseudocode!.length,
            );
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
        for (let line = 0; line < distanceHereditary.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("agrees with the induced-subgraph distance oracle on random graphs", () => {
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 4 + (trial % 4);
            const graph = graphFromEdges(n, randomEdges(n, 997 + trial));
            const expected = isDistanceHereditary(graph);
            const frames = [...distanceHereditary.run({ graph })];
            const final = frames[frames.length - 1];
            expect(final.meta.distanceHereditary as boolean).toBe(expected);
        }
    });

    it("accepts a four-cycle and rejects the house graph", () => {
        const cycle = graphFromEdges(4, [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
        ]);
        const house = graphFromEdges(5, [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
            [2, 4],
            [3, 4],
        ]);
        const cycleFrames = [...distanceHereditary.run({ graph: cycle })];
        const houseFrames = [...distanceHereditary.run({ graph: house })];
        expect(cycleFrames[cycleFrames.length - 1].meta.distanceHereditary).toBe(true);
        expect(houseFrames[houseFrames.length - 1].meta.distanceHereditary).toBe(false);
    });

    it("is deterministic", () => {
        const first = [...distanceHereditary.run(distanceHereditary.defaultInput)];
        const second = [...distanceHereditary.run(distanceHereditary.defaultInput)];
        expect(second).toEqual(first);
    });
});
