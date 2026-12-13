/**
 * planar-dual-mst.test.ts - Independent Kruskal oracle, spanning-tree checks,
 * frame shape, line coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./planar-dual-mst";

type EdgeSpec = [string, string, number];
interface Input {
    vertices: string[];
    edges: EdgeSpec[];
    faces: string[][];
}

/** Independent Kruskal on the primal graph. */
function kruskalWeight(input: Input): number {
    const parent = new Map<string, string>(input.vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) root = parent.get(root) as string;
        return root;
    };
    let total = 0;
    const sorted = input.edges.slice().sort((a, b) => a[2] - b[2]);
    for (const [a, b, w] of sorted) {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            total += w;
        }
    }
    return total;
}

const checkFrames = (frames: VisualFrame[]): void => {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
        }
    });
};

describe("Planar Dual MST", () => {
    it("matches Kruskal on the default embedding", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = kruskalWeight(input);
        expect(expected).toBe(6);
        expect(frames.at(-1)?.meta["weight"]).toBe(expected);
    });

    it("returns a connected acyclic complement with V minus 1 edges", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames.at(-1);
        const ids = String(final?.meta["mstEdges"] ?? "")
            .split(",")
            .filter(Boolean)
            .map(Number);
        expect(ids.length).toBe(input.vertices.length - 1);
        const parent = new Map<string, string>(input.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while (parent.get(root) !== root) root = parent.get(root) as string;
            return root;
        };
        for (const i of ids) {
            const [a, b] = input.edges[i] as EdgeSpec;
            const ra = find(a);
            const rb = find(b);
            expect(ra).not.toBe(rb);
            parent.set(ra, rb);
        }
        expect(new Set(input.vertices.map(find)).size).toBe(1);
        expect(final?.meta["components"]).toBe(1);
    });

    it("matches Kruskal on a triangle embedding with parallel dual edges", () => {
        const input: Input = {
            vertices: ["A", "B", "C"],
            edges: [
                ["A", "B", 1],
                ["B", "C", 2],
                ["C", "A", 3],
            ],
            faces: [
                ["A", "B", "C"],
                ["A", "C", "B"],
            ],
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(frames.at(-1)?.meta["weight"]).toBe(kruskalWeight(input));
    });

    it("keeps a bridge in every spanning tree", () => {
        const input: Input = {
            vertices: ["A", "B", "C"],
            edges: [
                ["A", "B", 2],
                ["B", "C", 5],
            ],
            faces: [["A", "B", "C"]],
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(frames.at(-1)?.meta["weight"]).toBe(7);
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
