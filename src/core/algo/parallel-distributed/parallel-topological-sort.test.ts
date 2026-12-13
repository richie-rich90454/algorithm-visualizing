/**
 * parallel-topological-sort.test.ts - DFS-based order check, longest-path levels,
 * cycle detection, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./parallel-topological-sort";
import type { VisualFrame } from "@/types";

/** Independent reference: DFS order, edge validation, and longest-path levels. */
function reference(adjacency: number[][]): { order: number[]; levels: number[]; cyclic: boolean } {
    const count = adjacency.length;
    const color = new Array<number>(count).fill(0);
    const order: number[] = [];
    let cyclic = false;
    const visit = (vertex: number): void => {
        color[vertex] = 1;
        for (const neighbor of adjacency[vertex] ?? []) {
            if (neighbor < 0 || neighbor >= count) continue;
            if (color[neighbor] === 1) cyclic = true;
            else if (color[neighbor] === 0) visit(neighbor);
        }
        color[vertex] = 2;
        order.unshift(vertex);
    };
    for (let vertex = 0; vertex < count; vertex += 1) {
        if (color[vertex] === 0) visit(vertex);
    }
    const levels = new Array<number>(count).fill(-1);
    if (!cyclic) {
        for (const vertex of order) {
            if (levels[vertex] < 0) levels[vertex] = 0;
            for (const neighbor of adjacency[vertex] ?? []) {
                if (neighbor >= 0 && neighbor < count) {
                    levels[neighbor] = Math.max(levels[neighbor] ?? -1, levels[vertex]! + 1);
                }
            }
        }
    }
    return { order, levels, cyclic };
}

function checkFrames(frames: VisualFrame[], count: number, edgeCount: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(count);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(edgeCount);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(frame.edges.every((edge) => ids.has(edge.sourceId) && ids.has(edge.targetId))).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Parallel Topological Sort", () => {
    it("produces a valid order and the longest-path levels for a DAG", () => {
        const adjacency = (mod.defaultInput as { adjacency: number[][] }).adjacency;
        const expected = reference(adjacency);
        const frames = [...mod.run(mod.defaultInput)];
        const edgeCount = adjacency.reduce((sum, list) => sum + list.length, 0);
        checkFrames(frames, adjacency.length, edgeCount);

        const final = frames[frames.length - 1]?.meta;
        const order = final?.["order"] as number[];
        expect(final?.["cyclic"]).toBe(false);
        expect([...order].sort((a, b) => a - b)).toEqual(adjacency.map((_, i) => i));
        const position = new Map(order.map((vertex, index) => [vertex, index]));
        adjacency.forEach((list, from) => {
            for (const to of list) {
                expect(position.get(from)!).toBeLessThan(position.get(to)!);
            }
        });
        expect(final?.["levels"]).toEqual(expected.levels);
    });

    it("reports a cycle when the frontier empties early", () => {
        const adjacency = [[1], [2], [0]];
        const frames = [...mod.run({ adjacency })];
        checkFrames(frames, 3, 3);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["cyclic"]).toBe(true);
        expect(final?.["order"]).toEqual([]);
        expect(reference(adjacency).cyclic).toBe(true);
    });

    it("handles a graph with isolated vertices", () => {
        const adjacency: number[][] = [[], [], []];
        const frames = [...mod.run({ adjacency })];
        checkFrames(frames, 3, 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["cyclic"]).toBe(false);
        expect(final?.["levels"]).toEqual([0, 0, 0]);
    });

    it("emits deterministic frames and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
