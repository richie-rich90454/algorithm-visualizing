/**
 * parallel-dfs.test.ts - Reachability oracle, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./parallel-dfs";
import type { VisualFrame } from "@/types";

/** Independent recursive reachability set. */
function reachable(vertices: number, edges: number[][], source: number): Set<number> {
    const adjacency: number[][] = Array.from({ length: vertices }, () => []);
    for (const [u, v] of edges) {
        if (u === undefined || v === undefined) continue;
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }
    const seen = new Set<number>();
    const visit = (vertex: number): void => {
        if (seen.has(vertex)) return;
        seen.add(vertex);
        for (const neighbor of adjacency[vertex] ?? []) visit(neighbor);
    };
    visit(source);
    return seen;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Parallel depth-first search", () => {
    it("visits exactly the reachable component for several graphs", () => {
        const cases: Array<{ vertices: number; edges: number[][]; source: number; workers: number }> = [
            { vertices: 6, edges: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5]], source: 0, workers: 2 },
            { vertices: 6, edges: [[0, 1], [2, 3], [4, 5]], source: 2, workers: 3 },
            { vertices: 5, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]], source: 4, workers: 4 },
            { vertices: 4, edges: [[0, 1], [0, 1], [1, 2]], source: 3, workers: 1 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const order = final?.["order"] as number[];
            const expected = reachable(input.vertices, input.edges, input.source);
            expect(new Set(order)).toEqual(expected);
            expect(order.length).toBe(new Set(order).size);
            const visited = final?.["visited"] as number[];
            expect(visited.map((value, i) => (value === 1 ? i : -1)).filter((i) => i >= 0)).toEqual(
                Array.from(expected).sort((a, b) => a - b),
            );
        }
    });

    it("terminates with an empty stack", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["stack"]).toEqual([]);
    });

    it("references every pseudocode line on the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
