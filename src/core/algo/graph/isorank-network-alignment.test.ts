/**
 * isorank-network-alignment.test.ts - One-round reference oracle, matching
 * validity, symmetry on identical graphs, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./isorank-network-alignment";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function neighborhood(adjacency: Adj, vertices: string[], vertex: string): number[] {
    const index = new Map(vertices.map((label, i) => [label, i] as const));
    const around = new Set<string>(adjacency[vertex] ?? []);
    for (const [source, targets] of Object.entries(adjacency)) {
        if (targets.map(String).includes(vertex)) around.add(source);
    }
    return [...around].map((target) => index.get(target) ?? -1).filter((value) => value >= 0);
}

function normalize(matrix: number[][]): number[][] {
    let total = 0;
    for (const row of matrix) for (const value of row) total += value;
    if (total <= 0) return matrix;
    return matrix.map((row) => row.map((value) => value / total));
}

/** Independent reimplementation of one IsoRank round. */
function referenceRound(
    graphA: Adj,
    graphB: Adj,
    alpha: number,
): { matrix: number[][]; rows: number; cols: number } {
    const verticesA = verticesOf(graphA);
    const verticesB = verticesOf(graphB);
    const rows = verticesA.length;
    const cols = verticesB.length;
    const degreeA = verticesA.map((vertex) => neighborhood(graphA, verticesA, vertex).length);
    const degreeB = verticesB.map((vertex) => neighborhood(graphB, verticesB, vertex).length);
    const neighborA = verticesA.map((vertex) => neighborhood(graphA, verticesA, vertex));
    const neighborB = verticesB.map((vertex) => neighborhood(graphB, verticesB, vertex));

    let seed: number[][] = Array.from({ length: rows }, (_row, i) =>
        Array.from({ length: cols }, (_col, j) => (degreeA[i] === degreeB[j] ? 1 : 0)),
    );
    if (seed.every((row) => row.every((value) => value === 0))) {
        seed = Array.from({ length: rows }, () => new Array<number>(cols).fill(1));
    }
    seed = normalize(seed);

    const spread = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < cols; j += 1) {
            let total = 0;
            for (const left of neighborA[i])
                for (const right of neighborB[j]) total += seed[left][right];
            spread[i][j] = total;
        }
    }
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < cols; j += 1) {
            const scale = degreeA[i] * degreeB[j];
            if (scale > 0) spread[i][j] /= scale;
        }
    }
    const normalized = normalize(spread);
    const matrix = normalize(
        normalized.map((row, i) => row.map((value, j) => alpha * value + (1 - alpha) * seed[i][j])),
    );
    return { matrix, rows, cols };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("IsoRank Network Alignment", () => {
    it("matches an independent one-round computation", () => {
        const input = mod.defaultInput as { graphA: Adj; graphB: Adj; alpha: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const reference = referenceRound(input.graphA, input.graphB, input.alpha);
        const afterFirstRound = frames.find(
            (frame) => frame.meta["iteration"] === 1 && frame.codeLineNumber === 5,
        );
        expect(afterFirstRound).toBeDefined();
        const matrix = afterFirstRound?.meta["matrix"] as number[];
        expect(matrix.length).toBe(reference.rows * reference.cols);
        for (let i = 0; i < reference.rows; i += 1) {
            for (let j = 0; j < reference.cols; j += 1) {
                expect(matrix[i * reference.cols + j]).toBeCloseTo(reference.matrix[i][j], 10);
            }
        }
    });

    it("extracts a valid matching", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const matching = frames[frames.length - 1]?.meta["matching"] as Array<[string, string]>;
        const left = matching.map(([a]) => a);
        const right = matching.map(([, b]) => b);
        expect(new Set(left).size).toBe(left.length);
        expect(new Set(right).size).toBe(right.length);
    });

    it("keeps the score matrix symmetric when both graphs are identical", () => {
        const graph = (mod.defaultInput as { graphA: Adj }).graphA;
        const frames = [...mod.run({ graphA: graph, graphB: graph, alpha: 0.5, iterations: 4 })];
        const final = frames[frames.length - 1]?.meta;
        const matrix = final?.["matrix"] as number[];
        const n = Number(final?.["rows"]);
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                expect(matrix[i * n + j]).toBeCloseTo(matrix[j * n + i], 10);
            }
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
