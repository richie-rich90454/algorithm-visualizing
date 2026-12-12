/**
 * sparse-merkle-tree.test.ts - Independent root and proof oracle, tamper
 * detection, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sparse-merkle-tree";
import type { VisualFrame } from "@/types";

interface Input {
    depth: number;
    keys: number[];
    values: number[];
    query: number;
}

function hashText(text: string): number {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
}

/** Rebuild the tree from scratch with the same level layout. */
function reference(input: Input): { root: number; levels: number[][]; position: number } {
    const leafCount = 1 << input.depth;
    const levels: number[][] = [Array.from({ length: leafCount }, () => hashText("empty"))];
    for (let k = 0; k < input.keys.length; k += 1) {
        const key = input.keys[k] ?? 0;
        const position = ((key % leafCount) + leafCount) % leafCount;
        levels[0]![position] = hashText(`${key}:${input.values[k] ?? k}`);
    }
    for (let level = 1; level <= input.depth; level += 1) {
        const lower = levels[level - 1] ?? [];
        levels.push(Array.from({ length: leafCount >> level }, (_v, index) => hashText(`${lower[2 * index]}|${lower[2 * index + 1]}`)));
    }
    return {
        root: levels[input.depth]?.[0] ?? 0,
        levels,
        position: ((input.query % leafCount) + leafCount) % leafCount,
    };
}

/** Fold a leaf and a proof to a candidate root. */
function fold(leaf: number, position: number, proof: number[]): number {
    let node = leaf;
    let index = position;
    for (const sibling of proof) {
        node = index % 2 === 0 ? hashText(`${node}|${sibling}`) : hashText(`${sibling}|${node}`);
        index >>= 1;
    }
    return node;
}

function checkFrames(frames: VisualFrame[], depth: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const nodes = (1 << (depth + 1)) - 1;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBe(nodes);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(nodes - 1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("SparseMerkleTree", () => {
    it("matches an independently rebuilt root and proof", () => {
        const cases: Input[] = [
            { depth: 4, keys: [1, 6, 11], values: [10, 20, 30], query: 6 },
            { depth: 3, keys: [0, 2], values: [7, 9], query: 5 },
            { depth: 4, keys: [3], values: [42], query: 3 },
            { depth: 2, keys: [1, 1], values: [4, 8], query: 1 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.depth);
            const referenceTree = reference(input);
            const finalMeta = frames[frames.length - 1]?.meta;
            expect(finalMeta?.["root"]).toBe(referenceTree.root);
            expect(finalMeta?.["valid"]).toBe(true);
            const proof = finalMeta?.["proof"] as number[];
            expect(proof.length).toBe(input.depth);
            const leaf = referenceTree.levels[0]?.[referenceTree.position] ?? 0;
            expect(fold(leaf, referenceTree.position, proof)).toBe(referenceTree.root);
            expect(finalMeta?.["present"]).toBe(leaf !== hashText("empty"));
        }
    });

    it("detects a tampered sibling", () => {
        const input: Input = { depth: 4, keys: [1, 6, 11], values: [10, 20, 30], query: 6 };
        const frames = [...mod.run(input)];
        const finalMeta = frames[frames.length - 1]?.meta;
        const proof = finalMeta?.["proof"] as number[];
        const referenceTree = reference(input);
        const leaf = referenceTree.levels[0]?.[referenceTree.position] ?? 0;
        const tampered = proof.map((value, index) => (index === 1 ? value ^ 1 : value));
        expect(fold(leaf, referenceTree.position, tampered)).not.toBe(referenceTree.root);
    });

    it("proves non-inclusion for an empty leaf", () => {
        const input: Input = { depth: 4, keys: [1, 6, 11], values: [10, 20, 30], query: 2 };
        const frames = [...mod.run(input)];
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(finalMeta?.["present"]).toBe(false);
        expect(finalMeta?.["valid"]).toBe(true);
        const proof = finalMeta?.["proof"] as number[];
        const referenceTree = reference(input);
        expect(fold(hashText("empty"), referenceTree.position, proof)).toBe(referenceTree.root);
    });

    it("is deterministic across repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
        expect(first[first.length - 1]?.meta["root"]).toBe(second[second.length - 1]?.meta["root"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
