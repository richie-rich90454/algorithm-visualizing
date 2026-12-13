/**
 * minimum-interference-spanning-tree.test.ts – Oracle checks by exhaustive trees.
 *
 * The oracle enumerates every edge subset, keeps the spanning trees, and scores
 * each one with a direct breadth-first distance computation.
 */

import { describe, expect, it } from "vitest";
import mist from "./minimum-interference-spanning-tree";
import type { VisualFrame } from "@/types";

interface Input {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

const input = mist.defaultInput as Input;

const frames = (): VisualFrame[] => [...mist.run(mist.defaultInput)];

/** Independent interference score for a set of edge indices. */
const score = (indices: number[]): number => {
    if (indices.length !== input.vertices.length - 1) {
        return Infinity;
    }
    const adjacency = new Map<string, Array<[string, number]>>();
    for (const index of indices) {
        const [u, v, w] = input.edges[index] as [string, string, number];
        const listU = adjacency.get(u) ?? [];
        listU.push([v, w]);
        adjacency.set(u, listU);
        const listV = adjacency.get(v) ?? [];
        listV.push([u, w]);
        adjacency.set(v, listV);
    }
    if (adjacency.size !== input.vertices.length) {
        return Infinity;
    }
    let total = 0;
    for (const source of input.vertices) {
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const [v, w] of adjacency.get(u) ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) as number) + w);
                    queue.push(v);
                }
            }
        }
        if (dist.size !== input.vertices.length) {
            return Infinity;
        }
        let radius = 0;
        for (const [, w] of adjacency.get(source) ?? []) {
            radius = Math.max(radius, w);
        }
        let count = 0;
        for (const d of dist.values()) {
            if (d <= radius) {
                count += 1;
            }
        }
        total += count;
    }
    return total;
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
        best = Math.min(best, score(indices));
    }
    return best;
};

describe("Minimum Interference Spanning Tree", () => {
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
            expect(frame.codeLineNumber).toBeLessThan(mist.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        const total = mist.pseudocode?.length ?? 0;
        expect(total).toBeGreaterThanOrEqual(5);
        expect(total).toBeLessThanOrEqual(12);
        for (let line = 0; line < total; line += 1) {
            expect(used.has(line), `line ${line} unreferenced`).toBe(true);
        }
    });

    it("finds the same optimum as exhaustive enumeration", () => {
        const final = frames()[frames().length - 1] as VisualFrame;
        expect(final.meta.best).toBe(bruteForce());
    });

    it("returns a valid spanning tree", () => {
        const final = frames()[frames().length - 1] as VisualFrame;
        const indices = final.meta.edges as number[];
        expect(indices.length).toBe(input.vertices.length - 1);
        expect(score(indices)).toBe(final.meta.best);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates when the graph is already a tree", () => {
        const list = [
            ...mist.run({
                vertices: ["A", "B", "C"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 1],
                ],
            }),
        ];
        const final = list[list.length - 1] as VisualFrame;
        expect(final.meta.best).toBe(7);
    });
});
