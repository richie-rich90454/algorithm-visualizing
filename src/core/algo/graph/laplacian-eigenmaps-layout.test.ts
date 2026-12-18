/**
 * laplacian-eigenmaps-layout.test.ts – Structural checks and an eigenpair oracle.
 */

import { describe, expect, it } from "vitest";
import eigen from "./laplacian-eigenmaps-layout";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...eigen.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = eigen.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(eigen.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
}

function defaultGraph(): Record<string, string[]> {
    return (eigen.defaultInput as { graph: Record<string, string[]> }).graph;
}

/** Independent normalized Laplacian, built straight from the adjacency list. */
function normalizedLaplacian(graph: Record<string, string[]>): {
    labels: string[];
    matrix: number[][];
} {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const degree = labels.map((label) => new Set(graph[label] ?? []).size);
    const matrix = Array.from({ length: labels.length }, (_, i) =>
        Array.from({ length: labels.length }, (_, j) => {
            if (i === j) return 1;
            const u = labels[i] as string;
            const v = labels[j] as string;
            if (!(graph[u] ?? []).includes(v)) return 0;
            return -1 / Math.sqrt((degree[i] ?? 1) * (degree[j] ?? 1));
        }),
    );
    return { labels, matrix };
}

function residual(matrix: number[][], vector: number[], lambda: number): number {
    let sum = 0;
    for (let i = 0; i < matrix.length; i += 1) {
        let value = 0;
        for (let j = 0; j < matrix.length; j += 1)
            value += (matrix[i]?.[j] ?? 0) * (vector[j] ?? 0);
        sum += (value - lambda * (vector[i] ?? 0)) ** 2;
    }
    return Math.sqrt(sum);
}

describe("Laplacian Eigenmaps Layout", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(eigen.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        checkFrameShape(frames);
    });

    it("is deterministic and keeps coordinates finite", () => {
        const a = framesOf(eigen.defaultInput).map((f) => f.entities.map((e) => [e.x, e.y]));
        const b = framesOf(eigen.defaultInput).map((f) => f.entities.map((e) => [e.x, e.y]));
        expect(a).toEqual(b);
        const final = framesOf(eigen.defaultInput).at(-1);
        const spread = new Set(
            (final?.entities ?? []).map((e) => `${e.x.toFixed(5)},${e.y.toFixed(5)}`),
        );
        expect(spread.size).toBeGreaterThan(1);
    });

    it("returns ascending eigenvalues with a zero eigenvalue", () => {
        const final = framesOf(eigen.defaultInput).at(-1);
        const values = final?.meta.eigenvalues as number[];
        expect(values.length).toBe(6);
        for (let i = 1; i < values.length; i += 1)
            expect(values[i]!).toBeGreaterThanOrEqual(values[i - 1]! - 1e-9);
        expect(Math.abs(values[0]!)).toBeLessThan(1e-8);
    });

    it("reported eigenpairs satisfy L v = lambda v", () => {
        const final = framesOf(eigen.defaultInput).at(-1);
        const values = final?.meta.eigenvalues as number[];
        const vectors = final?.meta.eigenvectors as number[][];
        const { matrix } = normalizedLaplacian(defaultGraph());
        for (const component of [1, 2]) {
            const vector = vectors.map((row) => row[component] ?? 0);
            expect(residual(matrix, vector, values[component]!)).toBeLessThan(1e-6);
        }
    });
});
