/**
 * graphon-estimation.test.ts - Independent bin-average oracle, block structure
 * check, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./graphon-estimation";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function edgesOf(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push(key.split("-") as [string, string]);
        }
    }
    return edges;
}

/** Independent recomputation from the reported order and bin sizes. */
function estimateOracle(input: { graph: Adj; bins: number }): number[] {
    const labels = [
        ...new Set([...Object.keys(input.graph), ...Object.values(input.graph).flat()]),
    ];
    const degree = new Map(labels.map((v) => [v, (input.graph[v] ?? []).length]));
    const order = [...labels].sort(
        (a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || a.localeCompare(b),
    );
    const n = order.length;
    const k = Math.max(1, Math.min(input.bins, n));
    const bin = new Map<string, number>();
    const sizes: number[] = [];
    for (let b = 0; b < k; b += 1) {
        const start = Math.floor((b * n) / k);
        const end = Math.floor(((b + 1) * n) / k);
        sizes.push(end - start);
        for (let i = start; i < end; i += 1) bin.set(order[i] as string, b);
    }
    const edges = edgesOf(input.graph);
    const matrix = new Array<number>(k * k).fill(0);
    for (let a = 0; a < k; a += 1) {
        for (let b = a; b < k; b += 1) {
            let count = 0;
            for (const [u, v] of edges) {
                const bu = bin.get(u);
                const bv = bin.get(v);
                if ((bu === a && bv === b) || (bu === b && bv === a)) count += 1;
            }
            const possible =
                a === b
                    ? ((sizes[a] as number) * ((sizes[a] as number) - 1)) / 2
                    : (sizes[a] as number) * (sizes[b] as number);
            const value = possible > 0 ? count / possible : 0;
            matrix[a * k + b] = value;
            matrix[b * k + a] = value;
        }
    }
    return matrix;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Graphon Estimation", () => {
    const graph: Adj = {
        A: ["B", "C", "D"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D", "E"],
        D: ["A", "B", "C"],
        E: ["F", "H", "C"],
        F: ["E", "G"],
        G: ["F", "H"],
        H: ["E", "G"],
    };

    it("matches an independent bin-average computation", () => {
        for (const bins of [1, 2, 3]) {
            const input = { graph, bins };
            const frames = collect(input);
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            const estimate = last.meta["matrix"] as number[];
            const expected = estimateOracle(input);
            expect(estimate.length).toBe(expected.length);
            estimate.forEach((value, index) =>
                expect(value).toBeCloseTo(expected[index] as number, 9),
            );
            expect(estimate.every((value) => value >= 0 && value <= 1)).toBe(true);
            const k = last.meta["bins"] as number;
            for (let a = 0; a < k; a += 1) {
                for (let b = 0; b < k; b += 1) {
                    expect(estimate[a * k + b]).toBeCloseTo(estimate[b * k + a] as number, 12);
                }
            }
        }
    });

    it("separates a dense block from a sparse block", () => {
        const last = collect({ graph, bins: 2 }).at(-1) as VisualFrame;
        const matrix = last.meta["matrix"] as number[];
        expect(matrix[0]).toBeGreaterThan(matrix[3] as number);
        expect(matrix[3]).toBeGreaterThan(matrix[1] as number);
        expect(matrix[1] as number).toBeLessThan(0.1);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
