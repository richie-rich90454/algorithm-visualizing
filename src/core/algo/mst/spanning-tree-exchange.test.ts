/**
 * spanning-tree-exchange.test.ts – Verifies every intermediate set against an
 * exhaustive enumeration of spanning trees.
 */

import { describe, expect, it } from "vitest";
import spanningTreeExchange from "./spanning-tree-exchange";
import type { VisualFrame } from "@/types";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
    treeA: number[];
    treeB: number[];
}

const task = spanningTreeExchange.defaultInput as Task;

function collect(input: unknown = spanningTreeExchange.defaultInput): VisualFrame[] {
    return [...spanningTreeExchange.run(input)];
}

function isTree(vertices: string[], edges: Array<[string, string]>, chosen: number[]): boolean {
    if (chosen.length !== vertices.length - 1) {
        return false;
    }
    const parent = new Map<string, string>(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while ((parent.get(root) ?? root) !== root) {
            root = parent.get(root) ?? root;
        }
        return root;
    };
    for (const index of chosen) {
        const edge = edges[index];
        if (!edge) {
            return false;
        }
        const [u, v] = edge;
        const ru = find(u);
        const rv = find(v);
        if (ru === rv) {
            return false;
        }
        parent.set(ru, rv);
    }
    const root = find(vertices[0] ?? "");
    return vertices.every((v) => find(v) === root);
}

function allTrees(): Set<string> {
    const result = new Set<string>();
    const total = task.edges.length;
    const need = task.vertices.length - 1;
    const choose = (start: number, chosen: number[]): void => {
        if (chosen.length === need) {
            if (isTree(task.vertices, task.edges.map(([u, v]) => [u, v]), chosen)) {
                result.add([...chosen].sort((a, b) => a - b).join(","));
            }
            return;
        }
        for (let index = start; index < total; index += 1) {
            chosen.push(index);
            choose(index + 1, chosen);
            chosen.pop();
        }
    };
    choose(0, []);
    return result;
}

function currentOf(frame: VisualFrame): string {
    return String(frame.meta.current);
}

describe("SpanningTreeExchange", () => {
    const frames = collect();
    const trees = allTrees();

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(spanningTreeExchange.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (spanningTreeExchange.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("restores a spanning tree after every exchange", () => {
        expect(trees.has([...task.treeA].sort((a, b) => a - b).join(","))).toBe(true);
        expect(trees.has([...task.treeB].sort((a, b) => a - b).join(","))).toBe(true);
        for (const frame of frames) {
            const indices = currentOf(frame).split(",").map(Number);
            if (frame.codeLineNumber === 2 || frame.codeLineNumber === 3) {
                // The target edge has just been inserted: V edges, exactly one cycle.
                expect(indices.length).toBe(task.vertices.length);
                const connected = new Set<string>();
                const adjacency = new Map<string, string[]>();
                for (const index of indices) {
                    const [u, v] = task.edges[index] as [string, string, number];
                    connected.add(u);
                    connected.add(v);
                    adjacency.set(u, [...(adjacency.get(u) ?? []), v]);
                    adjacency.set(v, [...(adjacency.get(v) ?? []), u]);
                }
                const seen = new Set<string>([task.vertices[0] as string]);
                const stack = [task.vertices[0] as string];
                while (stack.length) {
                    const vertex = stack.pop() as string;
                    for (const next of adjacency.get(vertex) ?? []) {
                        if (!seen.has(next)) {
                            seen.add(next);
                            stack.push(next);
                        }
                    }
                }
                expect(connected.size).toBe(task.vertices.length);
                expect(seen.size).toBe(task.vertices.length);
            } else {
                expect(trees.has(currentOf(frame))).toBe(true);
            }
        }
    });

    it("performs exactly |A minus B| exchanges and ends at B", () => {
        const final = frames[frames.length - 1] as VisualFrame;
        expect(currentOf(final)).toBe([...task.treeB].sort((a, b) => a - b).join(","));
        const expected = task.treeA.filter((index) => !task.treeB.includes(index)).length;
        expect(Number(final.meta.exchanges)).toBe(expected);
        const removals = frames.filter((frame) => frame.meta.removed !== undefined);
        expect(removals.length).toBe(expected);
        let previous = new Set(task.treeA);
        for (const frame of frames) {
            if (frame.codeLineNumber === 4) {
                const next = new Set(currentOf(frame).split(",").map(Number));
                const removed = [...previous].filter((index) => !next.has(index));
                const added = [...next].filter((index) => !previous.has(index));
                expect(removed.length).toBe(1);
                expect(added.length).toBe(1);
                expect(task.treeB).toContain(added[0]);
                expect(task.treeB).not.toContain(removed[0]);
                previous = next;
            }
        }
    });

    it("terminates and is deterministic", () => {
        const again = collect();
        expect(JSON.stringify(again)).toBe(JSON.stringify(frames));
        expect(frames.length).toBeGreaterThan(1);
    });
});
