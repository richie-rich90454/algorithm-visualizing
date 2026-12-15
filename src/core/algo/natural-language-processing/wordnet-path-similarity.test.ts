/**
 * wordnet-path-similarity.test.ts - Independent breadth-first depth and
 * ancestor-intersection oracle, symmetry, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./wordnet-path-similarity";

interface Input {
    edges: [string, string][];
    pairs: [string, string][];
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function oracle(): Array<{ a: string; b: string; lcs: string; path: number; wuPalmer: number; leacock: number }> {
    const parent = new Map<string, string>();
    for (const [from, to] of input.edges) if (!parent.has(to)) parent.set(to, from);
    const nodes = [...new Set(input.edges.flat())];

    const depths = new Map<string, number>();
    const queue: string[] = nodes.filter((node) => !parent.has(node));
    for (const node of queue) depths.set(node, 0);
    for (let head = 0; head < queue.length; head += 1) {
        const node = queue[head]!;
        for (const [from, to] of input.edges) {
            if (from === node && !depths.has(to)) {
                depths.set(to, (depths.get(node) ?? 0) + 1);
                queue.push(to);
            }
        }
    }
    for (const node of nodes) if (!depths.has(node)) depths.set(node, 0);
    const maxDepth = Math.max(1, ...depths.values());

    const ancestors = (name: string): Set<string> => {
        const set = new Set<string>();
        let cursor: string | undefined = name;
        while (cursor && !set.has(cursor)) {
            set.add(cursor);
            cursor = parent.get(cursor);
        }
        return set;
    };

    return input.pairs.map(([a, b]) => {
        const setA = ancestors(a);
        const setB = ancestors(b);
        const shared = [...setA].filter((node) => setB.has(node));
        const lcs = shared.reduce((best, node) => ((depths.get(node) ?? 0) > (depths.get(best) ?? 0) ? node : best), shared[0] ?? "");
        const path = (depths.get(a) ?? 0) + (depths.get(b) ?? 0) - 2 * (depths.get(lcs) ?? 0);
        const wuPalmer = path === 0 && a === b ? 1 : (2 * (depths.get(lcs) ?? 0)) / ((depths.get(a) ?? 0) + (depths.get(b) ?? 0) || 1);
        const leacock = path > 0 ? -Math.log(path / (2 * maxDepth)) : Number.POSITIVE_INFINITY;
        return { a, b, lcs, path, wuPalmer, leacock };
    });
}

describe("WordNet path similarity", () => {
    it("matches the independent ancestor-intersection oracle", () => {
        const expected = oracle();
        const produced = collect().at(-1)!.meta["results"] as Array<{ a: string; b: string; lcs: string; path: number; wuPalmer: number; leacock: number }>;
        expect(produced).toHaveLength(expected.length);
        produced.forEach((entry, index) => {
            const want = expected[index]!;
            expect(entry.a).toBe(want.a);
            expect(entry.b).toBe(want.b);
            expect(entry.lcs).toBe(want.lcs);
            expect(entry.path).toBe(want.path);
            expect(entry.wuPalmer).toBeCloseTo(want.wuPalmer, 8);
            expect(entry.leacock).toBeCloseTo(want.leacock, 8);
        });
    });

    it("is symmetric in the pair order", () => {
        const forward = collect({ ...input, pairs: [["dog", "oak"]] }).at(-1)!.meta["results"] as Array<{ wuPalmer: number; leacock: number }>;
        const backward = collect({ ...input, pairs: [["oak", "dog"]] }).at(-1)!.meta["results"] as Array<{ wuPalmer: number; leacock: number }>;
        expect(forward[0]!.wuPalmer).toBeCloseTo(backward[0]!.wuPalmer, 12);
        expect(forward[0]!.leacock).toBeCloseTo(backward[0]!.leacock, 12);
    });

    it("scores an ancestor-descendant pair by the shared depth", () => {
        const entry = (collect({ ...input, pairs: [["cat", "mammal"]] }).at(-1)!.meta["results"] as Array<{ lcs: string; path: number; wuPalmer: number }>)[0]!;
        expect(entry.lcs).toBe("mammal");
        expect(entry.path).toBe(1);
        expect(entry.wuPalmer).toBeCloseTo((2 * 4) / (5 + 4), 8);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        const nodes = new Set(input.edges.flat());
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities).toHaveLength(nodes.size);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.edges).toHaveLength(input.edges.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
