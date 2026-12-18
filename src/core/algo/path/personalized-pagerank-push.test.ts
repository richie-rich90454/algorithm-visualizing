import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./personalized-pagerank-push";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
        usedLines.add(frame.codeLineNumber!);
    });
    expect(usedLines.size).toBe(module.pseudocode!.length);
}

/** Independent oracle: solve (I - (1-alpha) P^T) p = alpha e_s directly. */
function exactPageRank(
    vertices: string[],
    edges: Array<[string, string]>,
    seeds: string[],
    alpha: number,
): number[] {
    const index = new Map(vertices.map((vertex, position) => [vertex, position]));
    const degree = new Array(vertices.length).fill(0);
    const adjacency: number[][] = vertices.map(() => []);
    for (const [a, b] of edges) {
        const ia = index.get(a)!;
        const ib = index.get(b)!;
        adjacency[ia]!.push(ib);
        adjacency[ib]!.push(ia);
        degree[ia] += 1;
        degree[ib] += 1;
    }
    const n = vertices.length;
    const matrix: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            const transition = adjacency[j]!.includes(i) ? 1 / degree[j]! : 0;
            return (i === j ? 1 : 0) - (1 - alpha) * transition;
        }),
    );
    const rhs = new Array(n).fill(0);
    for (const seed of seeds) rhs[index.get(seed)!] += alpha / seeds.length;

    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(matrix[row]![col]!) > Math.abs(matrix[pivot]![col]!)) pivot = row;
        }
        [matrix[col], matrix[pivot]] = [matrix[pivot]!, matrix[col]!];
        [rhs[col], rhs[pivot]] = [rhs[pivot]!, rhs[col]!];
        const divisor = matrix[col]![col]!;
        for (let k = col; k < n; k += 1) matrix[col]![k]! /= divisor;
        rhs[col]! /= divisor;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = matrix[row]![col]!;
            if (factor === 0) continue;
            for (let k = col; k < n; k += 1) matrix[row]![k]! -= factor * matrix[col]![k]!;
            rhs[row]! -= factor * rhs[col]!;
        }
    }
    return rhs;
}

describe("Personalized PageRank (Push)", () => {
    it("terminates with well-formed frames", () => {
        checkFrames([...module.run(module.defaultInput)]);
    });

    it("matches the exact linear-system solution", () => {
        const vertices = ["A", "B", "C", "D", "E", "F"];
        const edges: Array<[string, string]> = [
            ["A", "B"],
            ["A", "C"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
            ["E", "F"],
            ["D", "F"],
        ];
        const seeds = ["A"];
        const alpha = 0.15;
        const epsilon = 0.02;
        const frames = [...module.run({ vertices, edges, seeds, alpha, epsilon })];
        checkFrames(frames);
        const last = frames[frames.length - 1]!;
        const estimate = last.meta.p as Record<string, number>;
        const exact = exactPageRank(vertices, edges, seeds, alpha);
        vertices.forEach((vertex, position) => {
            expect(Math.abs((estimate[vertex] ?? 0) - exact[position]!)).toBeLessThan(0.05);
        });
        const residual = last.meta.r as Record<string, number>;
        const residualSum = Object.values(residual).reduce((sum, value) => sum + value, 0);
        const estimateSum = Object.values(estimate).reduce((sum, value) => sum + value, 0);
        expect(estimateSum + residualSum).toBeCloseTo(1, 6);
    });

    it("falls back to a positive epsilon for degenerate thresholds", () => {
        const frames = [...module.run({ ...(module.defaultInput as object), epsilon: 0 })];
        expect(frames.length).toBeGreaterThan(0);
        const last = frames[frames.length - 1]!;
        expect(last.meta.epsilon).toBe(0.02);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...module.run(module.defaultInput)]);
        const second = JSON.stringify([...module.run(module.defaultInput)]);
        expect(first).toBe(second);
    });
});
