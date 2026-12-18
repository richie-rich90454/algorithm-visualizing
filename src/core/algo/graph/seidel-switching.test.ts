/**
 * seidel-switching.test.ts – Verifies the two-graph invariant over every
 * switching set and compares the switched edge list with a direct computation.
 */

import { describe, expect, it } from "vitest";
import seidelSwitching from "./seidel-switching";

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

function oddTriples(matrix: boolean[][]): number[] {
    const n = matrix.length;
    const parities: number[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            for (let k = j + 1; k < n; k += 1) {
                const parity =
                    (matrix[i][j] ? 1 : 0) + (matrix[i][k] ? 1 : 0) + (matrix[j][k] ? 1 : 0);
                parities.push(parity % 2);
            }
        }
    }
    return parities;
}

function switchAt(matrix: boolean[][], inSwitch: boolean[]): boolean[][] {
    const n = matrix.length;
    const result = matrix.map((row) => [...row]);
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (inSwitch[u] === inSwitch[v]) continue;
            result[u][v] = !result[u][v];
            result[v][u] = result[u][v];
        }
    }
    return result;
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

describe("SeidelSwitching", () => {
    it("emits well-formed graph frames and references every pseudocode line", () => {
        const referenced = new Set<number>();
        let index = 0;
        for (const frame of seidelSwitching.run(seidelSwitching.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(seidelSwitching.pseudocode!.length);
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
        for (let line = 0; line < seidelSwitching.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("keeps the two-graph invariant for every switching set", () => {
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 4 + (trial % 3);
            const graph = graphFromEdges(n, randomEdges(n, 2011 + trial));
            const matrix = adjacencyMatrix(graph);
            const original = oddTriples(matrix);
            for (let mask = 0; mask < 1 << n; mask += 1) {
                const inSwitch = Array.from({ length: n }, (_, i) => (mask & (1 << i)) !== 0);
                expect(oddTriples(switchAt(matrix, inSwitch))).toEqual(original);
            }
        }
    });

    it("matches a direct switch of the requested vertex set", () => {
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 4 + (trial % 3);
            const graph = graphFromEdges(n, randomEdges(n, 3019 + trial));
            const matrix = adjacencyMatrix(graph);
            const inSwitch = Array.from({ length: n }, (_, i) => (trial + i) % 2 === 0);
            const switchLabels = inSwitch
                .map((flag, i) => (flag ? String.fromCharCode(65 + i) : ""))
                .filter((label) => label !== "");
            const expectedMatrix = switchAt(matrix, inSwitch);
            const expected: string[] = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (expectedMatrix[u][v]) expected.push(`${u}-${v}`);
                }
            }
            const frames = [...seidelSwitching.run({ graph, switchSet: switchLabels })];
            const final = frames[frames.length - 1];
            expect(final.meta.switchedEdges as string[]).toEqual(expected);
            expect(final.meta.invariantHolds as boolean).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...seidelSwitching.run(seidelSwitching.defaultInput)];
        const second = [...seidelSwitching.run(seidelSwitching.defaultInput)];
        expect(second).toEqual(first);
    });
});
