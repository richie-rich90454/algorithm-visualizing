/**
 * echo-algorithm.test.ts - Independent tree and BFS-depth oracle, message
 * accounting, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./echo-algorithm";
import type { VisualFrame } from "@/types";

interface EchoInput {
    nodes?: number;
    edges?: number[][];
    root?: number;
}

function reference(input: EchoInput) {
    const nodes = Math.max(2, Math.min(10, Math.floor(Number(input.nodes) || 6)));
    const raw = input.edges && input.edges.length > 0 ? input.edges : [];
    const seen = new Set<string>();
    const edges: number[][] = [];
    for (const [u, v] of raw) {
        if (u === v || u! < 0 || v! < 0 || u! >= nodes || v! >= nodes) continue;
        const key = `${Math.min(u!, v!)}-${Math.max(u!, v!)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push([Math.min(u!, v!), Math.max(u!, v!)]);
    }
    const adjacency: number[][] = Array.from({ length: nodes }, () => []);
    for (const [u, v] of edges) {
        adjacency[u!]!.push(v!);
        adjacency[v!]!.push(u!);
    }
    const root = Math.max(0, Math.min(nodes - 1, Math.floor(Number(input.root) || 0)));
    const distance = new Array<number>(nodes).fill(-1);
    distance[root] = 0;
    const queue = [root];
    while (queue.length > 0) {
        const node = queue.shift()!;
        for (const next of adjacency[node]!) {
            if (distance[next] === -1) {
                distance[next] = (distance[node] ?? 0) + 1;
                queue.push(next);
            }
        }
    }
    return { nodes, edges, adjacency, root, distance };
}

function checkFrames(frames: VisualFrame[], nodes: number, edges: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities).toHaveLength(nodes);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toHaveLength(edges);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Echo algorithm", () => {
    it("builds a spanning tree with breadth-first depths", () => {
        const cases: EchoInput[] = [
            mod.defaultInput as EchoInput,
            { nodes: 5, edges: [[0, 1], [1, 2], [2, 3], [3, 4]], root: 2 },
            { nodes: 5, edges: [[0, 1], [0, 2], [0, 3], [0, 4]], root: 0 },
            { nodes: 4, edges: [[0, 1], [1, 2], [2, 3], [3, 0]], root: 1 },
        ];
        for (const testCase of cases) {
            const { nodes, edges, adjacency, root, distance } = reference(testCase);
            const frames = [...mod.run(testCase)];
            checkFrames(frames, nodes, edges.length);
            const final = frames[frames.length - 1]!.meta;
            const parents = (final["parent"] as number[]).map(Number);
            const treeEdges = (final["treeEdges"] as number[][]).map((pair) => pair.map(Number));
            expect(parents[root]).toBe(root);

            const parentOf = new Map<number, number>();
            for (let node = 0; node < nodes; node += 1) {
                if (node !== root) parentOf.set(node, parents[node]!);
            }
            const uniqueEdges = new Set(
                [...parentOf.entries()].map(([node, parent]) => `${Math.min(node, parent)}-${Math.max(node, parent)}`),
            );
            expect(treeEdges).toHaveLength(nodes - 1);
            expect(uniqueEdges.size).toBe(nodes - 1);
            for (const [node, parent] of parentOf) {
                expect(adjacency[node]).toContain(parent);
                expect(distance[node]).toBe(distance[parent]! + 1);
            }

            const rootSet = new Set<number>([root]);
            let changed = true;
            while (changed) {
                changed = false;
                for (const [node, parent] of parentOf) {
                    if (rootSet.has(parent) && !rootSet.has(node)) {
                        rootSet.add(node);
                        changed = true;
                    }
                }
            }
            expect(rootSet.size).toBe(nodes);
        }
    });

    it("accounts for exactly twice the number of edges in messages", () => {
        const input = mod.defaultInput as EchoInput;
        const { edges } = reference(input);
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["echoMessages"])).toBe(Number(final["reached"]) - 1);
        expect(Number(final["totalMessages"])).toBe(2 * edges.length);
        expect(Number(final["waveMessages"]) + Number(final["echoMessages"])).toBe(2 * edges.length);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
