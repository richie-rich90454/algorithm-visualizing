/**
 * incremental-apsp.test.ts – Tests for incremental all-pairs shortest paths.
 */

import { describe, expect, it } from "vitest";
import incremental from "./incremental-apsp";
import type { VisualFrame } from "@/types";

type Input = {
    vertices: string[];
    edges: Array<[string, string, number]>;
    insertions: Array<[string, string, number]>;
};

function collect(input: unknown = incremental.defaultInput): VisualFrame[] {
    return [...incremental.run(input)];
}

/** Independent Floyd-Warshall after the first `count` insertions. */
function freshApsp(input: Input, count: number): number[][] {
    const index = new Map(input.vertices.map((v, i) => [v, i]));
    const n = input.vertices.length;
    const d: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    const add = ([a, b, w]: [string, string, number]): void => {
        const u = index.get(a);
        const v = index.get(b);
        if (u === undefined || v === undefined) {
            return;
        }
        d[u]![v] = Math.min(d[u]![v] ?? Infinity, w);
        d[v]![u] = Math.min(d[v]![u] ?? Infinity, w);
    };
    input.edges.forEach(add);
    input.insertions.slice(0, count).forEach(add);
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const via = (d[i]![k] ?? Infinity) + (d[k]![j] ?? Infinity);
                if (via < (d[i]![j] ?? Infinity)) {
                    d[i]![j] = via;
                }
            }
        }
    }
    return d.map((row) => row.map((x) => (x === Infinity ? -1 : x)));
}

describe("Incremental APSP", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        const n = (incremental.defaultInput as Input).vertices.length;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("matrix");
            expect(frame.entities.length).toBe(n * n);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? 0).toBeLessThan(incremental.pseudocode?.length ?? 0);
        });
    });

    it("terminates", () => {
        expect(collect().length).toBeLessThan(1000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("keeps the matrix equal to a fresh APSP after every insertion", () => {
        const input = incremental.defaultInput as Input;
        const summaries = collect()
            .filter((f) => f.codeLineNumber === 5)
            .map((f) => f.meta.distances as number[][]);
        expect(summaries.length).toBe(input.insertions.length);
        summaries.forEach((matrix, i) => {
            expect(matrix).toEqual(freshApsp(input, i + 1));
        });
    });

    it("never increases a distance and keeps the matrix symmetric", () => {
        const summaries = collect()
            .filter((f) => f.codeLineNumber === 5)
            .map((f) => f.meta.distances as number[][]);
        for (let k = 1; k < summaries.length; k += 1) {
            const before = summaries[k - 1] as number[][];
            const after = summaries[k] as number[][];
            for (let i = 0; i < after.length; i += 1) {
                for (let j = 0; j < after.length; j += 1) {
                    const a = after[i]![j] as number;
                    const b = before[i]![j] as number;
                    if (a !== -1 && b !== -1) {
                        expect(a).toBeLessThanOrEqual(b);
                    }
                    expect(after[i]![j]).toBe(after[j]![i]);
                }
            }
        }
    });

    it("exercises both the skip and the improving branches", () => {
        const lines = new Set(collect().map((f) => f.codeLineNumber));
        expect(lines.has(2)).toBe(true);
        expect(lines.has(3)).toBe(true);
        expect(lines.has(4)).toBe(true);
    });
});
