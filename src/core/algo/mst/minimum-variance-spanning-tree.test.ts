import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./minimum-variance-spanning-tree";

type Edge = [string, string, number];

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

function variance(weights: number[]): number {
    const mean = weights.reduce((sum, w) => sum + w, 0) / weights.length;
    return weights.reduce((sum, w) => sum + (w - mean) ** 2, 0) / weights.length;
}

/** Independent oracle: enumerate every (V-1)-edge subset and test connectivity. */
function bruteForce(vertices: string[], edges: Edge[]): { variance: number; edges: number[] } {
    const needed = vertices.length - 1;
    let best = Infinity;
    let bestEdges: number[] = [];
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const chosen: number[] = [];
        for (let index = 0; index < edges.length; index += 1) {
            if (mask & (1 << index)) chosen.push(index);
        }
        if (chosen.length !== needed) continue;
        const parent = new Map(vertices.map((vertex) => [vertex, vertex]));
        const find = (x: string): string => {
            while (parent.get(x) !== x) x = parent.get(x)!;
            return x;
        };
        let connected = true;
        for (const index of chosen) {
            const [a, b] = edges[index]!;
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) {
                connected = false;
                break;
            }
            parent.set(ra, rb);
        }
        const roots = new Set(vertices.map((vertex) => find(vertex)));
        if (!connected || roots.size !== 1) continue;
        const value = variance(chosen.map((index) => edges[index]![2]));
        if (value < best) {
            best = value;
            bestEdges = chosen;
        }
    }
    return { variance: best, edges: bestEdges };
}

describe("Minimum-Variance Spanning Tree", () => {
    it("terminates with well-formed frames", () => {
        checkFrames([...module.run(module.defaultInput)]);
    });

    it("finds the minimum variance over all spanning trees", () => {
        const vertices = ["A", "B", "C", "D", "E"];
        const edges: Edge[] = [
            ["A", "B", 1],
            ["A", "C", 2],
            ["B", "C", 3],
            ["B", "D", 4],
            ["C", "D", 5],
            ["D", "E", 6],
            ["C", "E", 7],
        ];
        const frames = [...module.run({ vertices, edges })];
        checkFrames(frames);
        const expected = bruteForce(vertices, edges);
        const last = frames[frames.length - 1]!;
        expect(last.meta.best).toBeCloseTo(expected.variance, 9);
        const bestEdges = last.meta.bestEdges as number[];
        expect(bestEdges.length).toBe(4);
        expect(variance(bestEdges.map((index) => edges[index]![2]))).toBeCloseTo(
            expected.variance,
            9,
        );
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...module.run(module.defaultInput)]);
        const second = JSON.stringify([...module.run(module.defaultInput)]);
        expect(first).toBe(second);
    });
});
