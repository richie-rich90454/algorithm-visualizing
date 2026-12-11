/**
 * block-cut-tree.test.ts - Correctness, frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./block-cut-tree";
import type { VisualFrame } from "@/types";

type Edge = [string, string];

function connectedComponents(vertices: string[], edges: Edge[], removed: string | null): number {
    const active = vertices.filter((vertex) => vertex !== removed);
    const adjacency = new Map<string, string[]>(active.map((vertex) => [vertex, []]));
    for (const [u, v] of edges) {
        if (u === removed || v === removed) {
            continue;
        }
        adjacency.get(u)?.push(v);
        adjacency.get(v)?.push(u);
    }
    const seen = new Set<string>();
    let count = 0;
    for (const vertex of active) {
        if (seen.has(vertex)) {
            continue;
        }
        count += 1;
        const queue = [vertex];
        seen.add(vertex);
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const neighbor of adjacency.get(current) ?? []) {
                if (!seen.has(neighbor)) {
                    seen.add(neighbor);
                    queue.push(neighbor);
                }
            }
        }
    }
    return count;
}

/** Brute force: articulations by vertex removal, blocks by maximal biconnected edge subsets. */
function bruteBlocks(vertices: string[], edges: Edge[]): { blocks: string[]; articulations: string[] } {
    const base = connectedComponents(vertices, edges, null);
    const articulations = vertices
        .filter((vertex) => connectedComponents(vertices, edges, vertex) > base)
        .sort();

    const m = edges.length;
    const isBiconnected = (mask: number): boolean => {
        const subVertices = new Set<string>();
        let edgeCount = 0;
        for (let e = 0; e < m; e += 1) {
            if ((mask >> e) & 1) {
                edgeCount += 1;
                const [u, v] = edges[e] as Edge;
                subVertices.add(u);
                subVertices.add(v);
            }
        }
        if (edgeCount === 0) {
            return false;
        }
        if (edgeCount === 1) {
            return true;
        }
        const adjacency = new Map<string, string[]>();
        for (const vertex of subVertices) {
            adjacency.set(vertex, []);
        }
        for (let e = 0; e < m; e += 1) {
            if ((mask >> e) & 1) {
                const [u, v] = edges[e] as Edge;
                adjacency.get(u)?.push(v);
                adjacency.get(v)?.push(u);
            }
        }
        const reachable = (removed: string | null): number => {
            const active = [...subVertices].filter((vertex) => vertex !== removed);
            if (active.length === 0) {
                return 0;
            }
            const seen = new Set<string>([active[0] as string]);
            const queue = [active[0] as string];
            while (queue.length > 0) {
                const current = queue.shift() as string;
                for (const neighbor of adjacency.get(current) ?? []) {
                    if (neighbor !== removed && !seen.has(neighbor)) {
                        seen.add(neighbor);
                        queue.push(neighbor);
                    }
                }
            }
            return seen.size;
        };
        if (reachable(null) !== subVertices.size) {
            return false;
        }
        for (const vertex of subVertices) {
            if (reachable(vertex) !== subVertices.size - 1) {
                return false;
            }
        }
        return true;
    };

    const good: number[] = [];
    for (let mask = 1; mask < 1 << m; mask += 1) {
        if (isBiconnected(mask)) {
            good.push(mask);
        }
    }
    const maximal = good.filter(
        (mask) => !good.some((other) => other !== mask && (mask & other) === mask),
    );
    const blocks = new Set<string>();
    for (const mask of maximal) {
        const members = new Set<string>();
        for (let e = 0; e < m; e += 1) {
            if ((mask >> e) & 1) {
                const [u, v] = edges[e] as Edge;
                members.add(u);
                members.add(v);
            }
        }
        blocks.add([...members].sort().join(","));
    }
    for (const vertex of vertices) {
        if (!edges.some(([u, v]) => u === vertex || v === vertex)) {
            blocks.add(vertex);
        }
    }
    return { blocks: [...blocks].sort(), articulations };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Block-Cut Tree", () => {
    it("finds the blocks and articulation points of the default graph", () => {
        const input = mod.defaultInput as { edges: Edge[] };
        const vertices = [...new Set(input.edges.flatMap(([u, v]) => [u, v]))].sort();
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        const expected = bruteBlocks(vertices, input.edges);
        expect(expected.blocks).toEqual(["A,B,C", "C,D", "D,E,F"]);
        expect(expected.articulations).toEqual(["C", "D"]);
        expect([...(finalMeta?.["blockVertices"] as string[])].sort()).toEqual(expected.blocks);
        expect((finalMeta?.["articulationList"] as string).split(",").filter(Boolean).sort()).toEqual(
            expected.articulations,
        );
    });

    it("matches brute force on random graphs", () => {
        let seed = 53;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const pick = (bound: number): number => Math.floor((rand() / 0x80000000) * bound);
        for (let t = 0; t < 40; t += 1) {
            const n = 1 + pick(5);
            const vertices = Array.from({ length: n }, (_, i) => `v${i}`);
            const edges: Edge[] = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (pick(3) === 0) {
                        edges.push([vertices[i] as string, vertices[j] as string]);
                    }
                }
            }
            const frames = [...mod.run({ vertices, edges })];
            checkFrames(frames);
            const finalMeta = frames[frames.length - 1]?.meta;
            const expected = bruteBlocks(vertices, edges);
            expect([...(finalMeta?.["blockVertices"] as string[])].sort()).toEqual(expected.blocks);
            expect((finalMeta?.["articulationList"] as string).split(",").filter(Boolean).sort()).toEqual(
                expected.articulations,
            );

            // The incidence graph must be a forest: nodes minus edges equals components.
            const blockKeys = finalMeta?.["blockVertices"] as string[];
            const treeNodes = (finalMeta?.["treeNodes"] as string).split(",").filter(Boolean);
            const treeEdges = finalMeta?.["treeEdgeList"] as string[];
            expect(treeNodes.length - treeEdges.length).toBe(
                connectedComponents(vertices, edges, null),
            );
            const pairs = treeEdges.map((pair) => {
                const [blockId, vertex] = pair.split("|") as [string, string];
                return `${blockKeys[Number(blockId.slice(1))]}|${vertex}`;
            });
            const expectedPairs: string[] = [];
            for (const block of expected.blocks) {
                for (const vertex of block.split(",")) {
                    expectedPairs.push(`${block}|${vertex}`);
                }
            }
            expect(pairs.sort()).toEqual(expectedPairs.sort());
        }
    });

    it("handles an empty graph and terminates cleanly", () => {
        const empty = [...mod.run({ vertices: [], edges: [] })];
        checkFrames(empty);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
