/**
 * binary-tree-to-doubly-linked-list.test.ts - Independent inorder oracle,
 * cycle check, frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./binary-tree-to-doubly-linked-list";

interface Spec {
    id: string;
    left: string | null;
    right: string | null;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent recursive inorder oracle. */
function inorder(root: string, nodes: Spec[]): string[] {
    const left = new Map<string, string | null>();
    const right = new Map<string, string | null>();
    for (const node of nodes) {
        left.set(node.id, node.left);
        right.set(node.id, node.right);
    }
    const out: string[] = [];
    const walk = (id: string | null): void => {
        if (id === null) return;
        walk(left.get(id) ?? null);
        out.push(id);
        walk(right.get(id) ?? null);
    };
    walk(root);
    return out;
}

const DEFAULT: Spec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D", right: "E" },
    { id: "C", left: "F", right: "G" },
    { id: "D", left: null, right: null },
    { id: "E", left: null, right: null },
    { id: "F", left: null, right: null },
    { id: "G", left: null, right: null },
];

describe("BinaryTreeToDoublyLinkedList", () => {
    it("matches the independent inorder oracle", () => {
        const frames = collect({ root: "A", nodes: DEFAULT });
        const last = frames[frames.length - 1];
        expect(last?.meta["list"]).toEqual(inorder("A", DEFAULT));
        expect(inorder("A", DEFAULT)).toEqual(["D", "B", "E", "A", "F", "C", "G"]);
    });

    it("closes a single directed cycle over every node", () => {
        const frames = collect({ root: "A", nodes: DEFAULT });
        const last = frames[frames.length - 1]!;
        const next = new Map<string, string>();
        for (const edge of last.edges) {
            if (edge.label === "next") {
                expect(edge.directed).toBe(true);
                expect(next.has(edge.sourceId)).toBe(false);
                next.set(edge.sourceId, edge.targetId);
            }
        }
        expect(next.size).toBe(DEFAULT.length);
        const start = "node-D";
        let cursor = start;
        const visited: string[] = [];
        for (let i = 0; i < DEFAULT.length; i += 1) {
            visited.push(cursor);
            cursor = next.get(cursor) as string;
        }
        expect(cursor).toBe(start);
        expect(new Set(visited).size).toBe(DEFAULT.length);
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

    it("terminates on a cyclic child map", () => {
        const frames = collect({
            root: "A",
            nodes: [
                { id: "A", left: "B", right: null },
                { id: "B", left: "A", right: null },
            ],
        });
        expect(frames.length).toBeGreaterThan(0);
        const last = frames[frames.length - 1]!;
        expect(new Set(last.meta["list"] as string[])).toEqual(new Set(["A", "B"]));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(100);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
