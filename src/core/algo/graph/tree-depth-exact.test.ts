/**
 * tree-depth-exact.test.ts - Vertex-ranking oracle and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-depth-exact";
import type { VisualFrame } from "@/types";

type Graph = Record<string, string[]>;

function labelsOf(graph: Graph): string[] {
    return [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
}

function adjacency(graph: Graph): boolean[][] {
    const labels = labelsOf(graph);
    const at = new Map(labels.map((l, i) => [l, i] as const));
    const matrix = Array.from({ length: labels.length }, () =>
        new Array<boolean>(labels.length).fill(false),
    );
    for (const [u, targets] of Object.entries(graph)) {
        for (const v of targets) {
            const i = at.get(u);
            const j = at.get(v);
            if (i === undefined || j === undefined || i === j) continue;
            matrix[i]![j] = true;
            matrix[j]![i] = true;
        }
    }
    return matrix;
}

/** Independent oracle: smallest k for which a valid vertex ranking exists. */
function bruteTreeDepth(graph: Graph): number {
    const labels = labelsOf(graph);
    const n = labels.length;
    const adj = adjacency(graph);
    if (n === 0) return 0;
    for (let k = 1; k <= n; k += 1) {
        const rank = new Array<number>(n).fill(0);
        let found = false;
        const valid = (): boolean => {
            for (let r = 1; r <= k; r += 1) {
                const seen = new Array<boolean>(n).fill(false);
                for (let start = 0; start < n; start += 1) {
                    if (seen[start] || rank[start]! > r) continue;
                    let countAtR = 0;
                    const queue = [start];
                    seen[start] = true;
                    while (queue.length > 0) {
                        const v = queue.shift() as number;
                        if (rank[v] === r) countAtR += 1;
                        for (let u = 0; u < n; u += 1) {
                            if (adj[v]![u] && !seen[u] && rank[u]! <= r) {
                                seen[u] = true;
                                queue.push(u);
                            }
                        }
                    }
                    if (countAtR > 1) return false;
                }
            }
            return true;
        };
        const assign = (i: number): void => {
            if (found) return;
            if (i === n) {
                if (valid()) found = true;
                return;
            }
            for (let r = 1; r <= k; r += 1) {
                rank[i] = r;
                assign(i + 1);
                if (found) return;
            }
        };
        assign(0);
        if (found) return k;
    }
    return n;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(list: VisualFrame[], requireAllLines = true): void {
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    if (!requireAllLines) return;
    const referenced = new Set(list.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Tree-Depth (Exact)", () => {
    it("matches the vertex-ranking oracle on the default graph", () => {
        const input = mod.defaultInput as { graph: Graph };
        const list = frames(input);
        checkFrames(list);
        expect(list[list.length - 1]?.meta["treeDepth"]).toBe(bruteTreeDepth(input.graph));
    });

    it("matches the oracle on generated small graphs", () => {
        let seed = 31;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 20; t += 1) {
            const n = 2 + (rand() % 4);
            const labels = Array.from({ length: n }, (_, i) => `v${i}`);
            const graph: Graph = Object.fromEntries(labels.map((l) => [l, [] as string[]]));
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 2 === 0) {
                        graph[labels[i] as string]?.push(labels[j] as string);
                        graph[labels[j] as string]?.push(labels[i] as string);
                    }
                }
            }
            const list = frames({ graph });
            checkFrames(list, false);
            expect(list[list.length - 1]?.meta["treeDepth"]).toBe(bruteTreeDepth(graph));
        }
    });

    it("agrees with closed forms for cliques, paths, and empty graphs", () => {
        const clique: Graph = {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        };
        expect(frames({ graph: clique }).at(-1)?.meta["treeDepth"]).toBe(4);
        const path: Graph = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] };
        expect(frames({ graph: path }).at(-1)?.meta["treeDepth"]).toBe(3);
        const empty: Graph = { A: [], B: [], C: [] };
        expect(frames({ graph: empty }).at(-1)?.meta["treeDepth"]).toBe(1);
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
