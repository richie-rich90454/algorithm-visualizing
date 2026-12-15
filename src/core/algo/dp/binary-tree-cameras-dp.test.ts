/**
 * binary-tree-cameras-dp.test.ts - Exhaustive dominating-set oracle, frame
 * shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./binary-tree-cameras-dp";

/** Build parent/child adjacency with the same level-order rules as the module. */
function parse(raw: unknown[]): { nodes: number[]; neighbors: Map<number, Set<number>> } {
    const exists = new Set<number>();
    for (let index = 0; index < raw.length; index += 1) {
        const value = raw[index];
        if (value !== null && value !== undefined && Number.isFinite(Number(value))) {
            exists.add(index);
        }
    }
    const valid = new Set<number>();
    for (let index = 0; index < raw.length; index += 1) {
        if (!exists.has(index)) continue;
        if (index === 0 || valid.has(Math.floor((index - 1) / 2))) valid.add(index);
    }
    const nodes = [...valid].sort((a, b) => a - b);
    const neighbors = new Map<number, Set<number>>();
    for (const node of nodes) neighbors.set(node, new Set());
    for (const node of nodes) {
        if (node === 0) continue;
        const parent = Math.floor((node - 1) / 2);
        neighbors.get(node)?.add(parent);
        neighbors.get(parent)?.add(node);
    }
    return { nodes, neighbors };
}

/** Try every camera subset and keep the smallest that dominates the tree. */
function brute(raw: unknown[]): number {
    const { nodes, neighbors } = parse(raw);
    const count = nodes.length;
    if (count === 0) return 0;
    let best = count;
    for (let mask = 0; mask < 1 << count; mask += 1) {
        let bits = 0;
        for (let bit = 0; bit < count; bit += 1) if (mask & (1 << bit)) bits += 1;
        if (bits >= best) continue;
        let dominates = true;
        for (let bit = 0; bit < count && dominates; bit += 1) {
            const node = nodes[bit] as number;
            if (mask & (1 << bit)) continue;
            let watched = false;
            for (const neighbor of neighbors.get(node) ?? []) {
                const other = nodes.indexOf(neighbor);
                if (other >= 0 && mask & (1 << other)) watched = true;
            }
            if (!watched) dominates = false;
        }
        if (dominates) best = bits;
    }
    return best;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Binary Tree Cameras", () => {
    it("matches an exhaustive dominating-set search on small trees", () => {
        let seed = 2024;
        const next = (limit: number): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed % limit;
        };
        for (let trial = 0; trial < 24; trial += 1) {
            const length = 1 + next(10);
            const tree = Array.from({ length }, () => (next(4) === 0 ? null : next(9) + 1));
            if (!tree.some((value) => value !== null)) tree[0] = 1;
            const fs = frames({ tree });
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["answer"])).toBe(brute(tree));
        }
    });

    it("uses three cameras on the default tree", () => {
        const fs = frames(mod.defaultInput);
        expect(Number(fs[fs.length - 1]?.meta["answer"])).toBe(3);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const fs = frames(mod.defaultInput);
        const pc = mod.pseudocode ?? [];
        expect(pc.length).toBeGreaterThanOrEqual(5);
        expect(pc.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        fs.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pc.length);
            used.add(frame.codeLineNumber as number);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.meta).toBeDefined();
        });
        expect(used.size).toBe(pc.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.length).toBeGreaterThan(2);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
