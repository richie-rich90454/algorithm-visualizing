/**
 * aldous-broder-spanning-tree.test.ts - Independent spanning-tree validation
 * with union-find, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./aldous-broder-spanning-tree";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function graphEdges(adjacency: Adj): Set<string> {
    const edges = new Set<string>();
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) continue;
            edges.add(u < v ? `${u}-${v}` : `${v}-${u}`);
        }
    }
    return edges;
}

/** Union-find check: the reported tree must be acyclic, spanning, and real. */
function isSpanningTree(adjacency: Adj, treeEdges: string[]): boolean {
    const vertices = verticesOf(adjacency);
    const allowed = graphEdges(adjacency);
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (v: string): string => {
        let root = v;
        while (parent.get(root) !== root) root = parent.get(root) as string;
        while (parent.get(v) !== root) {
            const next = parent.get(v) as string;
            parent.set(v, root);
            v = next;
        }
        return root;
    };
    for (const edge of treeEdges) {
        if (!allowed.has(edge)) return false;
        const [a, b] = edge.split("-") as [string, string];
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        parent.set(ra, rb);
    }
    if (treeEdges.length !== vertices.length - 1) return false;
    const root = find(vertices[0] as string);
    return vertices.every((v) => find(v) === root);
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Aldous-Broder Spanning Tree", () => {
    it("returns a real spanning tree on connected graphs", () => {
        const graphs: Adj[] = [
            {
                A: ["B", "C"],
                B: ["A", "D", "E"],
                C: ["A", "E"],
                D: ["B", "F"],
                E: ["B", "C", "F"],
                F: ["D", "E"],
            },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
        ];
        for (const graph of graphs) {
            for (const seed of [1, 7, 12345]) {
                const frames = collect({ graph, seed });
                checkFrames(frames);
                const last = frames.at(-1) as VisualFrame;
                expect(last.meta["spanning"]).toBe(true);
                const tree = last.meta["treeEdges"] as string[];
                expect(isSpanningTree(graph, tree)).toBe(true);
            }
        }
    });

    it("reports a non-spanning walk on a disconnected graph", () => {
        const graph: Adj = { A: ["B"], B: ["A"], C: ["D"], D: ["C"] };
        const frames = collect({ graph, seed: 3 });
        checkFrames(frames);
        const last = frames.at(-1) as VisualFrame;
        expect(last.meta["spanning"]).toBe(false);
        expect((last.meta["treeEdges"] as string[]).length).toBe(1);
    });

    it("is deterministic for a fixed seed", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
