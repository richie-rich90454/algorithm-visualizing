/**
 * domination-polynomial.test.ts – Compares the enumeration with a direct
 * definition-based brute force on small graphs.
 */

import { describe, expect, it } from "vitest";
import dominationPolynomial from "./domination-polynomial";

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

function bruteForceCounts(graph: Record<string, string[]>): number[] {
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
    const counts = new Array<number>(n + 1).fill(0);
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let dominates = true;
        for (let v = 0; v < n && dominates; v += 1) {
            if ((mask & (1 << v)) !== 0) continue;
            let covered = false;
            for (let u = 0; u < n; u += 1) {
                if ((mask & (1 << u)) !== 0 && adjacency[u][v]) {
                    covered = true;
                    break;
                }
            }
            if (!covered) dominates = false;
        }
        if (dominates) {
            let size = 0;
            for (let v = 0; v < n; v += 1) if ((mask & (1 << v)) !== 0) size += 1;
            counts[size] += 1;
        }
    }
    return counts;
}

function randomGraph(n: number, seed: number): Record<string, string[]> {
    let state = seed;
    const rand = (): number => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state;
    };
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const adjacency: Record<string, string[]> = Object.fromEntries(
        labels.map((label) => [label, []]),
    );
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (rand() % 3 !== 0) {
                adjacency[labels[u]].push(labels[v]);
                adjacency[labels[v]].push(labels[u]);
            }
        }
    }
    return adjacency;
}

describe("DominationPolynomial", () => {
    it("emits well-formed graph frames and references every pseudocode line", () => {
        const referenced = new Set<number>();
        let index = 0;
        for (const frame of dominationPolynomial.run(dominationPolynomial.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(
                dominationPolynomial.pseudocode!.length,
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
        for (let line = 0; line < dominationPolynomial.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("matches the definition-based brute force on random graphs", () => {
        for (let trial = 0; trial < 16; trial += 1) {
            const n = 4 + (trial % 4);
            const graph = randomGraph(n, 419 + trial);
            const expected = bruteForceCounts(graph);
            const frames = [...dominationPolynomial.run({ graph })];
            const final = frames[frames.length - 1];
            expect(final.meta.counts as number[]).toEqual(expected);
            expect(final.meta.dominatingSets as number).toBe(expected.reduce((a, b) => a + b, 0));
        }
    });

    it("is deterministic", () => {
        const first = [...dominationPolynomial.run(dominationPolynomial.defaultInput)];
        const second = [...dominationPolynomial.run(dominationPolynomial.defaultInput)];
        expect(second).toEqual(first);
    });
});
