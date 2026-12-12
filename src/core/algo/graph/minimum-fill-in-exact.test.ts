/**
 * minimum-fill-in-exact.test.ts - Permutation oracle and PEO certificate check.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-fill-in-exact";
import type { VisualFrame } from "@/types";

type Graph = Record<string, string[]>;

function labelsOf(graph: Graph): string[] {
    return [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
}

function adjacency(graph: Graph): Map<string, Set<string>> {
    const labels = labelsOf(graph);
    const adj = new Map<string, Set<string>>(labels.map((l) => [l, new Set<string>()]));
    for (const [u, targets] of Object.entries(graph)) {
        for (const v of targets) {
            if (!adj.has(u) || !adj.has(v) || u === v) continue;
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
    }
    return adj;
}

/** Independent oracle: try every elimination order and count its fill edges. */
function bruteForce(graph: Graph): number {
    const labels = labelsOf(graph);
    const start = adjacency(graph);
    const used = new Array<boolean>(labels.length).fill(false);
    const order: string[] = [];
    let best = Infinity;
    const costOf = (seq: string[]): number => {
        const adj = new Map([...start].map(([k, v]) => [k, new Set(v)]));
        const remaining = new Set(labels);
        let fill = 0;
        for (const v of seq) {
            const ngb = [...remaining].filter((x) => x !== v && adj.get(v)?.has(x));
            for (let i = 0; i < ngb.length; i += 1) {
                for (let j = i + 1; j < ngb.length; j += 1) {
                    const a = ngb[i] as string;
                    const b = ngb[j] as string;
                    if (!adj.get(a)?.has(b)) {
                        adj.get(a)?.add(b);
                        adj.get(b)?.add(a);
                        fill += 1;
                    }
                }
            }
            remaining.delete(v);
        }
        return fill;
    };
    const walk = (): void => {
        if (order.length === labels.length) {
            best = Math.min(best, costOf(order));
            return;
        }
        for (let i = 0; i < labels.length; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            order.push(labels[i] as string);
            walk();
            order.pop();
            used[i] = false;
        }
    };
    walk();
    return best;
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

describe("Minimum Fill-In (Chordal Completion)", () => {
    it("matches the permutation oracle on the default graph", () => {
        const input = mod.defaultInput as { graph: Graph };
        const list = frames(input);
        checkFrames(list);
        expect(list[list.length - 1]?.meta["fill"]).toBe(bruteForce(input.graph));
    });

    it("matches the oracle on generated small graphs", () => {
        let seed = 23;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 20; t += 1) {
            const n = 3 + (rand() % 4);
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
            expect(list[list.length - 1]?.meta["fill"]).toBe(bruteForce(graph));
        }
    });

    it("produces a perfect elimination order certificate", () => {
        const input = mod.defaultInput as { graph: Graph };
        const list = frames(input);
        const final = list[list.length - 1] as VisualFrame;
        const order = String(final.meta["bestOrder"]).split(",").filter(Boolean);
        const fills = (final.meta["fillEdges"] as string[] | undefined) ?? [];
        const adj = adjacency(input.graph);
        for (const fill of fills) {
            const [u, v] = fill.split("|") as [string, string];
            expect(adj.get(u)?.has(v)).not.toBe(true);
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
        expect(fills.length).toBe(final.meta["fill"]);
        expect(new Set(order).size).toBe(labelsOf(input.graph).length);
        const remaining = new Set(labelsOf(input.graph));
        for (const v of order) {
            const ngb = [...remaining].filter((x) => x !== v && adj.get(v)?.has(x));
            for (let i = 0; i < ngb.length; i += 1) {
                for (let j = i + 1; j < ngb.length; j += 1) {
                    expect(adj.get(ngb[i] as string)?.has(ngb[j] as string)).toBe(true);
                }
            }
            remaining.delete(v);
        }
    });

    it("needs no fill for a tree and one edge for a 4-cycle", () => {
        const tree: Graph = { A: ["B", "C"], B: ["A", "D"], C: ["A"], D: ["B"] };
        const treeFrames = frames({ graph: tree });
        expect(treeFrames[treeFrames.length - 1]?.meta["fill"]).toBe(0);
        const cycle: Graph = { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] };
        const cycleFrames = frames({ graph: cycle });
        expect(cycleFrames[cycleFrames.length - 1]?.meta["fill"]).toBe(1);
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
