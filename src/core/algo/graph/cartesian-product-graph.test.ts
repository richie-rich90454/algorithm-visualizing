/**
 * cartesian-product-graph.test.ts – Definition check, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cartesian-product-graph";

type Adjacency = Record<string, string[]>;

function verticesOf(adjacency: Adjacency): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function adjacent(adjacency: Adjacency, a: string, b: string): boolean {
    return (adjacency[a] ?? []).includes(b) || (adjacency[b] ?? []).includes(a);
}

function edgeKey(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Cartesian Product Graph", () => {
    it("produces exactly the Cartesian product on the default input", () => {
        const input = mod.defaultInput as { left: Adjacency; right: Adjacency };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;

        const leftVertices = verticesOf(input.left);
        const rightVertices = verticesOf(input.right);
        expect(final.entities.length).toBe(leftVertices.length * rightVertices.length);

        const expected = new Set<string>();
        for (const h1 of leftVertices) {
            for (const k1 of rightVertices) {
                for (const h2 of leftVertices) {
                    for (const k2 of rightVertices) {
                        const sameK = k1 === k2 && adjacent(input.left, h1, h2);
                        const sameH = h1 === h2 && adjacent(input.right, k1, k2);
                        if (sameK || sameH) {
                            expected.add(edgeKey(`node-${h1}|${k1}`, `node-${h2}|${k2}`));
                        }
                    }
                }
            }
        }

        const actual = new Set(final.edges.map((edge) => edgeKey(edge.sourceId, edge.targetId)));
        expect(actual).toEqual(expected);
    });

    it("gives every product vertex the sum of the factor degrees", () => {
        const input = mod.defaultInput as { left: Adjacency; right: Adjacency };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1] as VisualFrame;
        const degree = new Map<string, number>();
        for (const edge of final.edges) {
            degree.set(edge.sourceId, (degree.get(edge.sourceId) ?? 0) + 1);
            degree.set(edge.targetId, (degree.get(edge.targetId) ?? 0) + 1);
        }
        for (const entity of final.entities) {
            const h = entity.metadata["left"] as string;
            const k = entity.metadata["right"] as string;
            const expected = (input.left[h]?.length ?? 0) + (input.right[k]?.length ?? 0);
            expect(degree.get(entity.id) ?? 0).toBe(expected);
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
