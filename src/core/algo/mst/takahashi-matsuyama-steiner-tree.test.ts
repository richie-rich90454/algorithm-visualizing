/**
 * takahashi-matsuyama-steiner-tree.test.ts – Exact Steiner-tree oracle via
 * subset dynamic programming, plus connectivity and approximation bounds.
 */

import { describe, expect, it } from "vitest";
import mod from "./takahashi-matsuyama-steiner-tree";

type Edge = [string, string, number];

interface SteinerInput {
    vertices?: string[];
    edges: Edge[];
    terminals: string[];
    root?: string;
}

/** Dreyfus-Wagner exact Steiner tree for small instances. */
function steinerOptimum(vertices: string[], edges: Edge[], terminals: string[]): number {
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const n = vertices.length;
    const adjacency: Array<Array<[number, number]>> = Array.from({ length: n }, () => []);
    for (const [u, v, w] of edges) {
        const a = index.get(u);
        const b = index.get(v);
        if (a !== undefined && b !== undefined) {
            adjacency[a]?.push([b, w]);
            adjacency[b]?.push([a, w]);
        }
    }
    const t = terminals.length;
    const dp: number[][] = Array.from({ length: 1 << t }, () => new Array(n).fill(Infinity));
    terminals.forEach((terminal, i) => {
        const at = index.get(terminal);
        if (at !== undefined) {
            dp[1 << i]![at] = 0;
        }
    });
    for (let mask = 1; mask < 1 << t; mask += 1) {
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            const other = mask ^ sub;
            if (sub > other) {
                continue;
            }
            for (let v = 0; v < n; v += 1) {
                const merged = (dp[sub]![v] as number) + (dp[other]![v] as number);
                if (merged < (dp[mask]![v] as number)) {
                    dp[mask]![v] = merged;
                }
            }
        }
        // Dijkstra-style closure of the merged labels over the graph.
        const done = new Array(n).fill(false);
        for (;;) {
            let best = -1;
            let bestValue = Infinity;
            for (let v = 0; v < n; v += 1) {
                if (!done[v] && (dp[mask]![v] as number) < bestValue) {
                    bestValue = dp[mask]![v] as number;
                    best = v;
                }
            }
            if (best < 0) {
                break;
            }
            done[best] = true;
            for (const [neighbor, weight] of adjacency[best] ?? []) {
                const relaxed = bestValue + weight;
                if (relaxed < (dp[mask]![neighbor] as number)) {
                    dp[mask]![neighbor] = relaxed;
                }
            }
        }
    }
    return Math.min(...dp[(1 << t) - 1]!);
}

describe("Takahashi-Matsuyama Steiner Tree", () => {
    it("stays between the optimum and twice the optimum on the default input", () => {
        const input = mod.defaultInput as unknown as SteinerInput;
        const vertices = [...new Set(input.edges.flatMap(([u, v]) => [u, v]))];
        const optimum = steinerOptimum(vertices, input.edges, input.terminals);
        const frames = [...mod.run(input)];
        const weight = frames[frames.length - 1]?.meta["weight"] as number;
        expect(weight).toBeGreaterThanOrEqual(optimum);
        expect(weight).toBeLessThanOrEqual(2 * optimum);
    });

    it("connects every terminal and respects the bound on generated graphs", () => {
        let seed = 31337;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const n = 4 + Math.floor(random() * 4);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Edge[] = [];
            for (let i = 0; i + 1 < n; i += 1) {
                edges.push([vertices[i] as string, vertices[i + 1] as string, 1 + Math.floor(random() * 9)]);
            }
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (random() < 0.5) {
                        edges.push([
                            vertices[i] as string,
                            vertices[j] as string,
                            1 + Math.floor(random() * 9),
                        ]);
                    }
                }
            }
            const terminalCount = 2 + Math.floor(random() * Math.min(3, n - 1));
            const terminals = [...vertices].slice(0, terminalCount);
            const frames = [...mod.run({ vertices, edges, terminals })];
            const final = frames[frames.length - 1];
            const weight = final?.meta["weight"] as number;
            const optimum = steinerOptimum(vertices, edges, terminals);
            expect(weight, `trial ${trial}`).toBeGreaterThanOrEqual(optimum);
            expect(weight, `trial ${trial}`).toBeLessThanOrEqual(2 * optimum);

            const parent = new Map(vertices.map((vertex) => [vertex, vertex]));
            const find = (x: string): string => {
                let root = x;
                while (parent.get(root) !== root) {
                    root = parent.get(root) as string;
                }
                return root;
            };
            for (const edge of final?.edges ?? []) {
                if (edge.state === "sorted") {
                    parent.set(
                        find(edge.sourceId.replace("node-", "")),
                        find(edge.targetId.replace("node-", "")),
                    );
                }
            }
            const roots = new Set(terminals.map((terminal) => find(terminal)));
            expect(roots.size, `trial ${trial} connectivity`).toBe(1);
        }
    });

    it("emits well-formed frames that use every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pseudo = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudo.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
