/**
 * minimum-leaf-spanning-tree.test.ts – Oracle checks by exhaustive trees.
 *
 * The oracle enumerates every edge subset, keeps the spanning trees, and counts
 * degree-one vertices directly.
 */

import { describe, expect, it } from "vitest";
import minLeaf from "./minimum-leaf-spanning-tree";
import type { VisualFrame } from "@/types";

interface Input {
    vertices: string[];
    edges: Array<[string, string]>;
}

const input = minLeaf.defaultInput as Input;

const frames = (): VisualFrame[] => [...minLeaf.run(minLeaf.defaultInput)];

const leavesOf = (vertices: string[], edges: Array<[string, string]>, indices: number[]): number => {
    if (indices.length !== vertices.length - 1) {
        return Infinity;
    }
    const degree = new Map<string, number>();
    const adjacency = new Map<string, string[]>();
    for (const index of indices) {
        const [u, v] = edges[index] as [string, string];
        degree.set(u, (degree.get(u) ?? 0) + 1);
        degree.set(v, (degree.get(v) ?? 0) + 1);
        const listU = adjacency.get(u) ?? [];
        listU.push(v);
        adjacency.set(u, listU);
        const listV = adjacency.get(v) ?? [];
        listV.push(u);
        adjacency.set(v, listV);
    }
    if (adjacency.size !== vertices.length) {
        return Infinity;
    }
    const seen = new Set<string>();
    const stack = [vertices[0] as string];
    while (stack.length > 0) {
        const u = stack.pop() as string;
        if (seen.has(u)) {
            continue;
        }
        seen.add(u);
        for (const v of adjacency.get(u) ?? []) {
            stack.push(v);
        }
    }
    if (seen.size !== vertices.length) {
        return Infinity;
    }
    let leaves = 0;
    for (const value of degree.values()) {
        if (value === 1) {
            leaves += 1;
        }
    }
    return leaves;
};

const bruteForce = (): number => {
    let best = Infinity;
    for (let mask = 0; mask < 1 << input.edges.length; mask += 1) {
        const indices: number[] = [];
        for (let index = 0; index < input.edges.length; index += 1) {
            if ((mask & (1 << index)) !== 0) {
                indices.push(index);
            }
        }
        best = Math.min(best, leavesOf(input.vertices, input.edges, indices));
    }
    return best;
};

describe("Minimum Leaf Spanning Tree", () => {
    it("yields well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        for (const frame of list) {
            expect(typeof frame.stepNumber).toBe("number");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.meta).toBe("object");
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(minLeaf.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        const total = minLeaf.pseudocode?.length ?? 0;
        expect(total).toBeGreaterThanOrEqual(5);
        expect(total).toBeLessThanOrEqual(12);
        for (let line = 0; line < total; line += 1) {
            expect(used.has(line), `line ${line} unreferenced`).toBe(true);
        }
    });

    it("matches the exhaustive minimum", () => {
        const final = frames()[frames().length - 1] as VisualFrame;
        expect(final.meta.best).toBe(bruteForce());
    });

    it("returns a spanning tree with the reported leaf count", () => {
        const final = frames()[frames().length - 1] as VisualFrame;
        const indices = final.meta.edges as number[];
        expect(leavesOf(input.vertices, input.edges, indices)).toBe(final.meta.best);
    });

    it("reports three leaves for a star", () => {
        const list = [
            ...minLeaf.run({
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B"],
                    ["A", "C"],
                    ["A", "D"],
                ],
            }),
        ];
        const final = list[list.length - 1] as VisualFrame;
        expect(final.meta.best).toBe(3);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
