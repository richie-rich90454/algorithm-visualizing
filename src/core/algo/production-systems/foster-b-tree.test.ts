/**
 * foster-b-tree.test.ts - Structural B-tree oracle, order invariants, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod, { FosterBTree, type FosterNode } from "./foster-b-tree";
import type { VisualFrame } from "@/types";

function inOrder(node: FosterNode): number[] {
    if (node.children.length === 0) {
        return [...node.keys];
    }
    const out: number[] = [];
    node.keys.forEach((key, index) => {
        out.push(...inOrder(node.children[index]!), key);
    });
    out.push(...inOrder(node.children[node.children.length - 1]!));
    return out;
}

/** Check every B-tree invariant without reusing the module's validator. */
function validate(tree: FosterNode, order: number, expected: number[]): void {
    const max = order - 1;
    const min = Math.ceil(order / 2) - 1;
    const leafDepths = new Set<number>();
    const walk = (
        node: FosterNode,
        depth: number,
        lower: number,
        upper: number,
        isRoot: boolean,
    ): void => {
        expect(node.keys.length).toBeLessThanOrEqual(max);
        if (!isRoot) {
            expect(node.keys.length).toBeGreaterThanOrEqual(min);
        } else if (expected.length > 0) {
            expect(node.keys.length).toBeGreaterThanOrEqual(1);
        }
        for (let i = 0; i < node.keys.length; i += 1) {
            expect(node.keys[i]!).toBeGreaterThan(lower);
            expect(node.keys[i]!).toBeLessThan(upper);
            if (i > 0) {
                expect(node.keys[i]!).toBeGreaterThan(node.keys[i - 1]!);
            }
        }
        if (node.children.length === 0) {
            leafDepths.add(depth);
            return;
        }
        expect(node.children.length).toBe(node.keys.length + 1);
        node.children.forEach((child, index) => {
            walk(
                child,
                depth + 1,
                index === 0 ? lower : node.keys[index - 1]!,
                index === node.keys.length ? upper : node.keys[index]!,
                false,
            );
        });
    };
    walk(tree, 0, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, true);
    expect(leafDepths.size).toBe(1);
    expect(inOrder(tree)).toEqual([...expected].sort((a, b) => a - b));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        for (const entity of frame.entities) {
            const parentId = String(entity.metadata["parentId"]);
            if (parentId !== "root") {
                expect(ids.has(`node-${parentId}`)).toBe(true);
                expect(
                    frame.edges.some(
                        (edge) =>
                            edge.targetId === entity.id && edge.sourceId === `node-${parentId}`,
                    ),
                ).toBe(true);
            }
        }
    });
}

describe("Foster B-tree", () => {
    const input = mod.defaultInput as { order: number; inserts: number[]; deletes: number[] };

    it("keeps every B-tree invariant after a mixed sequence", () => {
        const tree = new FosterBTree(input.order);
        const present: number[] = [];
        for (const key of input.inserts) {
            tree.insert(key);
            present.push(key);
            validate(tree.root, input.order, present);
        }
        for (const key of input.deletes) {
            tree.delete(key);
            const at = present.indexOf(key);
            if (at >= 0) present.splice(at, 1);
            validate(tree.root, input.order, present);
        }
        expect(tree.stats.adopted).toBeGreaterThan(0);
        expect(tree.stats.splits).toBeGreaterThan(0);
        expect(tree.stats.borrows).toBeGreaterThan(0);
        expect(tree.stats.merges).toBeGreaterThan(0);
    });

    it("stays valid for order three under repeated inserts and deletes", () => {
        const tree = new FosterBTree(3);
        const present: number[] = [];
        const inserts = [7, 3, 9, 1, 5, 8, 2, 6, 4, 10, 11, 12];
        const deletes = [5, 9, 1, 12, 7, 3];
        for (const key of inserts) {
            tree.insert(key);
            present.push(key);
            validate(tree.root, 3, present);
        }
        for (const key of deletes) {
            tree.delete(key);
            present.splice(present.indexOf(key), 1);
            validate(tree.root, 3, present);
        }
    });

    it("matches a sorted-array oracle", () => {
        const tree = new FosterBTree(5);
        const oracle: number[] = [];
        for (const key of [42, 4, 17, 4, 88, 23, 1, 56, 9, 33]) {
            tree.insert(key);
            if (!oracle.includes(key)) oracle.push(key);
        }
        for (const key of [17, 88, 1]) {
            tree.delete(key);
            oracle.splice(oracle.indexOf(key), 1);
        }
        expect(tree.keysInOrder()).toEqual([...oracle].sort((a, b) => a - b));
    });

    it("emits well-formed frames covering every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });
});
