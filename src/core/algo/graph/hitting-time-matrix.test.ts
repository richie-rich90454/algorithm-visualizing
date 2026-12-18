import { describe, expect, it } from "vitest";
import mod from "./hitting-time-matrix";

interface Frame {
    meta: Record<string, unknown>;
    entities: Array<{ state: string }>;
    edges: unknown[];
    layout: string;
    codeLineNumber?: number;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function symmetric(graph: Record<string, string[]>): Record<string, string[]> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const sets = new Map(labels.map((l) => [l, new Set<string>()]));
    for (const [u, ns] of Object.entries(graph)) {
        for (const v of ns) {
            if (u === v || !sets.has(v)) continue;
            sets.get(u)?.add(v);
            sets.get(v)?.add(u);
        }
    }
    const out: Record<string, string[]> = {};
    for (const l of labels) out[l] = [...(sets.get(l) as Set<string>)].sort();
    return out;
}

function complete(n: number): Record<string, string[]> {
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const graph: Record<string, string[]> = {};
    for (const label of labels) graph[label] = labels.filter((other) => other !== label);
    return graph;
}

describe("Hitting Times and Kemeny Constant", () => {
    it("emits graph frames with in-range code lines and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan((mod.pseudocode ?? []).length);
        }
    });

    it("gives H(i, j) = n - 1 and K = (n - 1)^2 / n on the complete graph", () => {
        const input = { graph: complete(5) };
        const matrix = finalMeta(input, "matrix") as number[][];
        for (let i = 0; i < 5; i++) {
            for (let j = 0; j < 5; j++) {
                expect(matrix[i][j]).toBeCloseTo(i === j ? 0 : 4, 5);
            }
        }
        expect(Number(finalMeta(input, "kemeny"))).toBeCloseTo(16 / 5, 5);
    });

    it("satisfies the Bellman equations on the default graph", () => {
        const graph = symmetric((mod.defaultInput as { graph: Record<string, string[]> }).graph);
        const labels = Object.keys(graph);
        const matrix = finalMeta(mod.defaultInput, "matrix") as number[][];
        labels.forEach((target, ti) => {
            labels.forEach((start, si) => {
                if (start === target) {
                    expect(matrix[ti][si]).toBe(0);
                    return;
                }
                const expected =
                    1 +
                    graph[start].reduce((sum, k) => sum + matrix[ti][labels.indexOf(k)], 0) /
                        graph[start].length;
                expect(matrix[ti][si]).toBeCloseTo(expected, 5);
            });
        });
    });

    it("marks unreachable targets as -1 in a disconnected graph", () => {
        const input = { graph: { A: ["B"], B: ["A"], C: ["D"], D: ["C"] } };
        const matrix = finalMeta(input, "matrix") as number[][];
        expect(matrix[0][2]).toBe(-1);
        expect(matrix[2][0]).toBe(-1);
        expect(matrix[0][1]).toBeCloseTo(1, 5);
        expect(Number(finalMeta(input, "kemeny"))).toBeCloseTo(0.5, 5);
    });

    it("computes the Kemeny constant of a path from its known value", () => {
        // Path A-B-C has stationary (1/4, 1/2, 1/4) and H(A, .) = (0, 1, 4), so K = 3/2.
        const input = { graph: { A: ["B"], B: ["A", "C"], C: ["B"] } };
        expect(Number(finalMeta(input, "kemeny"))).toBeCloseTo(1.5, 5);
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "matrix")).toEqual(
            finalMeta(mod.defaultInput, "matrix"),
        );
        expect(finalMeta(mod.defaultInput, "kemeny")).toBe(finalMeta(mod.defaultInput, "kemeny"));
    });
});
