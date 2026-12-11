/**
 * loop-nesting-tree.test.ts - Independent dominator reachability oracle, back
 * edges, natural loops, nesting parents, frame shape, coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./loop-nesting-tree";
import type { VisualFrame } from "@/types";

interface Graph {
    nodes: string[];
    edges: Array<[string, string]>;
    entry: string;
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reachableWithout(graph: Graph, removed: string | null): Set<string> {
    const out = new Map<string, string[]>(graph.nodes.map((node) => [node, []]));
    for (const [a, b] of graph.edges) {
        if (a === removed || b === removed) continue;
        out.get(a)?.push(b);
    }
    const seen = new Set<string>([graph.entry]);
    const queue = [graph.entry];
    for (let head = 0; head < queue.length; head += 1) {
        for (const next of out.get(queue[head] as string) ?? []) {
            if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    seen.delete(removed ?? "");
    return seen;
}

function oracleDominators(graph: Graph): Map<string, string[]> {
    const reachable = [...reachableWithout(graph, null)].sort();
    const result = new Map<string, string[]>();
    for (const u of reachable) {
        const dominators: string[] = [];
        for (const v of reachable) {
            if (v === u || !reachableWithout(graph, v).has(u)) dominators.push(v);
        }
        result.set(u, dominators.sort());
    }
    return result;
}

function parseLoops(entries: string[]): Map<string, Set<string>> {
    const result = new Map<string, Set<string>>();
    for (const entry of entries) {
        const header = entry.slice(0, entry.indexOf(":"));
        const body = entry.slice(entry.indexOf("[") + 1, entry.lastIndexOf("]"));
        result.set(header, new Set(body.length > 0 ? body.split(",") : []));
    }
    return result;
}

function expectedLoops(graph: Graph, dominators: Map<string, string[]>): Map<string, Set<string>> {
    const inAdj = new Map<string, string[]>(graph.nodes.map((node) => [node, []]));
    for (const [a, b] of graph.edges) inAdj.get(b)?.push(a);
    const merged = new Map<string, Set<string>>();
    for (const [u, v] of graph.edges) {
        const domU = dominators.get(u) ?? [];
        if (!domU.includes(v)) continue;
        const body = new Set<string>([v]);
        const stack = [u];
        while (stack.length > 0) {
            const x = stack.pop() as string;
            if (body.has(x)) continue;
            body.add(x);
            for (const p of inAdj.get(x) ?? []) {
                if (!body.has(p)) stack.push(p);
            }
        }
        const existing = merged.get(v);
        if (existing) {
            for (const block of body) existing.add(block);
        } else {
            merged.set(v, body);
        }
    }
    return merged;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
    });
}

describe("Loop Nesting Tree", () => {
    it("matches the dominator, back-edge, and natural-loop oracles", () => {
        const cases: Graph[] = [
            {
                nodes: (mod.defaultInput as { nodes: string[] }).nodes,
                edges: (mod.defaultInput as { edges: Array<[string, string]> }).edges,
                entry: "A",
            },
            {
                nodes: ["A", "B", "C", "D"],
                edges: [["A", "B"], ["B", "C"], ["C", "B"], ["C", "D"]],
                entry: "A",
            },
            {
                nodes: ["A", "B", "C", "D", "E"],
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                    ["C", "B"],
                    ["C", "D"],
                    ["D", "E"],
                    ["E", "D"],
                ],
                entry: "A",
            },
            {
                nodes: ["A", "B", "C"],
                edges: [["A", "B"], ["B", "C"]],
                entry: "A",
            },
            {
                nodes: ["A", "B", "C"],
                edges: [["A", "B"], ["B", "C"], ["C", "A"]],
                entry: "A",
            },
        ];
        for (const graph of cases) {
            const frames = framesFor(graph);
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const dominators = last.meta["dominators"] as Record<string, string[]>;
            const expectedDom = oracleDominators(graph);
            expect(Object.keys(dominators).sort()).toEqual([...expectedDom.keys()].sort());
            for (const [node, set] of expectedDom) {
                expect((dominators[node] ?? []).slice().sort()).toEqual(set);
            }
            const expectedBackEdges = graph.edges
                .filter(([u, v]) => (expectedDom.get(u) ?? []).includes(v))
                .map(([u, v]) => `${u}->${v}`)
                .sort();
            expect((last.meta["backEdges"] as string[]).slice().sort()).toEqual(expectedBackEdges);
            const loops = parseLoops(last.meta["loops"] as string[]);
            const expected = expectedLoops(graph, expectedDom);
            expect([...loops.keys()].sort()).toEqual([...expected.keys()].sort());
            for (const [header, body] of expected) {
                expect([...(loops.get(header) ?? new Set())].sort()).toEqual([...body].sort());
            }
        }
    });

    it("nests every loop in the smallest loop containing its header", () => {
        const frames = framesFor(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        const loops = parseLoops(last.meta["loops"] as string[]);
        const parents = new Map(
            (last.meta["parents"] as string[]).map((entry) => {
                const [child, parent] = entry.split("<-") as [string, string];
                return [child, parent] as const;
            }),
        );
        for (const [header] of loops) {
            const parent = parents.get(header);
            let expected = "root";
            let bestSize = Infinity;
            for (const [other, body] of loops) {
                if (other === header) continue;
                if (body.has(header) && body.size < bestSize) {
                    bestSize = body.size;
                    expected = other;
                }
            }
            expect(parent).toBe(expected);
        }
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(framesFor(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect(framesFor(mod.defaultInput)).toEqual(framesFor(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
