/**
 * ghost-fork-choice.test.ts - Independent recursive subtree weights and head
 * selection, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ghost-fork-choice";
import type { VisualFrame } from "@/types";

interface Block {
    id: string;
    parent: string | null;
    weight: number;
}

/** Independent recursive subtree sums over a children map. */
function subtreeSums(blocks: Block[]): Record<string, number> {
    const children = new Map<string, string[]>();
    const byId = new Map(blocks.map((block) => [block.id, block]));
    let root = blocks[0]?.id ?? "";
    for (const block of blocks) {
        if (block.parent === null || !byId.has(block.parent)) {
            root = block.id;
            continue;
        }
        const list = children.get(block.parent) ?? [];
        list.push(block.id);
        children.set(block.parent, list);
    }
    const sums: Record<string, number> = {};
    const sum = (id: string): number => {
        const total = (byId.get(id)?.weight ?? 0) + (children.get(id) ?? []).reduce((acc, child) => acc + sum(child), 0);
        sums[id] = total;
        return total;
    };
    sum(root);
    return sums;
}

/** Independent greedy walk expressed as a recursive choice. */
function expectedHead(blocks: Block[]): { head: string; chain: string[] } {
    const children = new Map<string, string[]>();
    const byId = new Map(blocks.map((block) => [block.id, block]));
    let root = blocks[0]?.id ?? "";
    for (const block of blocks) {
        if (block.parent === null || !byId.has(block.parent)) {
            root = block.id;
            continue;
        }
        const list = children.get(block.parent) ?? [];
        list.push(block.id);
        children.set(block.parent, list);
    }
    const sums = subtreeSums(blocks);
    const chain = [root];
    let current = root;
    while ((children.get(current) ?? []).length > 0) {
        const kids = children.get(current) as string[];
        let chosen = kids[0] as string;
        for (const kid of kids) {
            const best = sums[chosen] ?? 0;
            const value = sums[kid] ?? 0;
            if (value > best || (value === best && kid < chosen)) chosen = kid;
        }
        chain.push(chosen);
        current = chosen;
    }
    return { head: current, chain };
}

function checkFrames(frames: VisualFrame[], blocks: Block[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBe(blocks.length);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["nodes"]).toBe(blocks.length);
    });
}

describe("GhostForkChoice", () => {
    it("computes the same subtree weights as a recursive oracle", () => {
        const input = mod.defaultInput as { blocks: Block[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.blocks);
        const final = (frames[frames.length - 1] as VisualFrame).meta;
        expect(final["weights"]).toEqual(subtreeSums(input.blocks));
    });

    it("selects the recursively heaviest head on several trees", () => {
        const trees: Block[][] = [
            [
                { id: "root", parent: null, weight: 0 },
                { id: "A", parent: "root", weight: 1 },
                { id: "A1", parent: "A", weight: 2 },
                { id: "A1a", parent: "A1", weight: 3 },
                { id: "A1b", parent: "A1", weight: 1 },
                { id: "A2", parent: "A", weight: 4 },
                { id: "B", parent: "root", weight: 2 },
                { id: "B1", parent: "B", weight: 1 },
                { id: "B2", parent: "B", weight: 5 },
                { id: "B2a", parent: "B2", weight: 2 },
            ],
            [{ id: "solo", parent: null, weight: 4 }],
            [
                { id: "r", parent: null, weight: 1 },
                { id: "x", parent: "r", weight: 1 },
                { id: "y", parent: "r", weight: 1 },
                { id: "z", parent: "x", weight: 1 },
            ],
            [
                { id: "r", parent: null, weight: 0 },
                { id: "p", parent: "r", weight: 2 },
                { id: "q", parent: "p", weight: 2 },
                { id: "q2", parent: "p", weight: 2 },
                { id: "s", parent: "q", weight: 9 },
            ],
        ];
        for (const blocks of trees) {
            const frames = [...mod.run({ blocks })];
            checkFrames(frames, blocks);
            const expected = expectedHead(blocks);
            const final = (frames[frames.length - 1] as VisualFrame).meta;
            expect(final["head"]).toBe(expected.head);
            expect(final["chain"]).toEqual(expected.chain);
        }
    });

    it("always descends into a child with maximum subtree weight", () => {
        const input = mod.defaultInput as { blocks: Block[] };
        const frames = [...mod.run(input)];
        const final = (frames[frames.length - 1] as VisualFrame).meta;
        const weights = final["weights"] as Record<string, number>;
        const chain = final["chain"] as string[];
        const children = new Map<string, string[]>();
        for (const block of input.blocks) {
            if (block.parent === null) continue;
            const list = children.get(block.parent) ?? [];
            list.push(block.id);
            children.set(block.parent, list);
        }
        for (let i = 1; i < chain.length; i += 1) {
            const parent = chain[i - 1] as string;
            const child = chain[i] as string;
            expect((children.get(parent) ?? []).length).toBeGreaterThan(0);
            for (const sibling of children.get(parent) ?? []) {
                expect(weights[child]).toBeGreaterThanOrEqual(weights[sibling] as number);
            }
        }
    });

    it("produces identical frames on repeated runs", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
