/**
 * acyclic-orientation.test.ts – Structural checks plus an acyclicity oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./acyclic-orientation";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(mod.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
}

function undirectedPairs(graph: Record<string, string[]>): Set<string> {
    const pairs = new Set<string>();
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) pairs.add([u, v].sort().join("|"));
    }
    return pairs;
}

describe("Acyclic Orientation", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
    });

    it("is deterministic", () => {
        const a = framesOf(mod.defaultInput).at(-1);
        const b = framesOf(mod.defaultInput).at(-1);
        expect(a?.meta.orientations).toBe(b?.meta.orientations);
        expect(a?.meta.order).toBe(b?.meta.order);
    });

    it("orients every edge exactly once", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const expected = undirectedPairs(graph);
        const final = framesOf(mod.defaultInput).at(-1);
        const oriented = String(final?.meta.orientations)
            .split(";")
            .filter(Boolean)
            .map((entry) => entry.split(">") as [string, string]);
        expect(oriented.length).toBe(expected.size);
        const seen = new Set(oriented.map(([u, v]) => [u, v].sort().join("|")));
        expect(seen).toEqual(expected);
    });

    it("produces an acyclic orientation consistent with the removal order", () => {
        const final = framesOf(mod.defaultInput).at(-1);
        const oriented = String(final?.meta.orientations)
            .split(";")
            .filter(Boolean)
            .map((entry) => entry.split(">") as [string, string]);
        const order = String(final?.meta.order).split(",");
        const position = new Map(order.map((label, index) => [label, index]));

        for (const [u, v] of oriented) expect(position.get(u)!).toBeLessThan(position.get(v)!);

        const out = new Map<string, string[]>();
        const indegree = new Map<string, number>();
        for (const label of order) {
            out.set(label, []);
            indegree.set(label, 0);
        }
        for (const [u, v] of oriented) {
            out.get(u)?.push(v);
            indegree.set(v, (indegree.get(v) ?? 0) + 1);
        }
        const queue = order.filter((label) => (indegree.get(label) ?? 0) === 0);
        let removed = 0;
        while (queue.length > 0) {
            const u = queue.shift() as string;
            removed += 1;
            for (const v of out.get(u) ?? []) {
                indegree.set(v, (indegree.get(v) ?? 0) - 1);
                if ((indegree.get(v) ?? 0) === 0) queue.push(v);
            }
        }
        expect(removed).toBe(order.length);
    });
});
