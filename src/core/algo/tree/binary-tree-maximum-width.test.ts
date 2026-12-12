/**
 * binary-tree-maximum-width.test.ts - Independent DFS position oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./binary-tree-maximum-width";

interface Spec {
    id: string;
    left: string | null;
    right: string | null;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: depth-first walk carrying slot positions. */
function oracle(root: string, nodes: Spec[]): number {
    const left = new Map<string, string | null>();
    const right = new Map<string, string | null>();
    for (const node of nodes) {
        left.set(node.id, node.left);
        right.set(node.id, node.right);
    }
    const byLevel = new Map<number, number[]>();
    const stack: Array<{ id: string; position: number; level: number }> = [
        { id: root, position: 0, level: 0 },
    ];
    while (stack.length > 0) {
        const item = stack.pop() as { id: string; position: number; level: number };
        const bucket = byLevel.get(item.level) ?? [];
        bucket.push(item.position);
        byLevel.set(item.level, bucket);
        const l = left.get(item.id) ?? null;
        const r = right.get(item.id) ?? null;
        if (l !== null) stack.push({ id: l, position: 2 * item.position + 1, level: item.level + 1 });
        if (r !== null) stack.push({ id: r, position: 2 * item.position + 2, level: item.level + 1 });
    }
    let max = 0;
    for (const positions of byLevel.values()) {
        const width = Math.max(...positions) - Math.min(...positions) + 1;
        if (width > max) max = width;
    }
    return max;
}

const DEFAULT: Spec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D", right: null },
    { id: "C", left: null, right: "G" },
    { id: "D", left: "H", right: null },
    { id: "G", left: null, right: null },
    { id: "H", left: null, right: null },
];

describe("BinaryTreeMaximumWidth", () => {
    it("matches the independent DFS oracle", () => {
        const frames = collect({ root: "A", nodes: DEFAULT });
        const last = frames[frames.length - 1];
        expect(last?.meta["maxWidth"]).toBe(oracle("A", DEFAULT));
        expect(oracle("A", DEFAULT)).toBe(4);
    });

    it("agrees with the oracle on a complete tree and a path", () => {
        const complete: Spec[] = [
            { id: "A", left: "B", right: "C" },
            { id: "B", left: "D", right: "E" },
            { id: "C", left: "F", right: "G" },
            { id: "D", left: null, right: null },
            { id: "E", left: null, right: null },
            { id: "F", left: null, right: null },
            { id: "G", left: null, right: null },
        ];
        expect(collect({ root: "A", nodes: complete }).at(-1)?.meta["maxWidth"]).toBe(oracle("A", complete));
        expect(oracle("A", complete)).toBe(4);

        const path: Spec[] = [
            { id: "P", left: "Q", right: null },
            { id: "Q", left: "R", right: null },
            { id: "R", left: null, right: null },
        ];
        expect(collect({ root: "P", nodes: path }).at(-1)?.meta["maxWidth"]).toBe(1);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(100);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
