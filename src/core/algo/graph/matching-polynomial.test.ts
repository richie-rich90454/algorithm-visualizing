/**
 * matching-polynomial.test.ts – Compares the DP matching counts with a
 * brute-force enumeration of edge subsets on small graphs.
 */

import { describe, expect, it } from "vitest";
import matchingPolynomial from "./matching-polynomial";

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

function edgesOf(graph: Record<string, string[]>): Array<[number, number]> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const seen = new Set<string>();
    const edges: Array<[number, number]> = [];
    for (const [source, neighbors] of Object.entries(graph)) {
        for (const target of neighbors) {
            const u = index.get(source) as number;
            const v = index.get(target) as number;
            if (u === v) continue;
            const key = `${Math.min(u, v)}-${Math.max(u, v)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push([Math.min(u, v), Math.max(u, v)]);
        }
    }
    return edges;
}

/** Enumerates every edge subset and keeps the ones with disjoint endpoints. */
function bruteForceMatchingCounts(n: number, edges: Array<[number, number]>): number[] {
    const counts = new Array<number>(Math.floor(n / 2) + 1).fill(0);
    const subsets = 1 << edges.length;
    for (let subset = 0; subset < subsets; subset += 1) {
        let covered = 0;
        let size = 0;
        let valid = true;
        for (let e = 0; e < edges.length; e += 1) {
            if ((subset & (1 << e)) === 0) continue;
            const [u, v] = edges[e];
            const bits = (1 << u) | (1 << v);
            if ((covered & bits) !== 0) {
                valid = false;
                break;
            }
            covered |= bits;
            size += 1;
        }
        if (valid) counts[size] += 1;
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
            if (rand() % 2 === 0) {
                adjacency[labels[u]].push(labels[v]);
                adjacency[labels[v]].push(labels[u]);
            }
        }
    }
    return adjacency;
}

describe("MatchingPolynomial", () => {
    it("emits well-formed graph frames and references every pseudocode line", () => {
        const referenced = new Set<number>();
        let index = 0;
        for (const frame of matchingPolynomial.run(matchingPolynomial.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(
                matchingPolynomial.pseudocode!.length,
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
        for (let line = 0; line < matchingPolynomial.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("matches brute-force matching counts on random graphs", () => {
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 4 + (trial % 3);
            const graph = randomGraph(n, 271 + trial);
            const expected = bruteForceMatchingCounts(n, edgesOf(graph));
            const frames = [...matchingPolynomial.run({ graph })];
            const final = frames[frames.length - 1];
            expect(final.meta.matchings as number[]).toEqual(expected);
        }
    });

    it("is deterministic", () => {
        const first = [...matchingPolynomial.run(matchingPolynomial.defaultInput)];
        const second = [...matchingPolynomial.run(matchingPolynomial.defaultInput)];
        expect(second).toEqual(first);
    });
});
