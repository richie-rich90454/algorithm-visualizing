/**
 * binary-tree-pruning.test.ts - Independent recursive prune oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./binary-tree-pruning";

interface Spec {
    id: string;
    value: number;
    left: string | null;
    right: string | null;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: rebuild the tree recursively and keep survivors. */
function oracle(root: string, nodes: Spec[]): string[] {
    const left = new Map<string, string | null>();
    const right = new Map<string, string | null>();
    const value = new Map<string, number>();
    for (const node of nodes) {
        left.set(node.id, node.left);
        right.set(node.id, node.right);
        value.set(node.id, node.value);
    }
    const kept: string[] = [];
    const prune = (id: string | null): string | null => {
        if (id === null) return null;
        const l = prune(left.get(id) ?? null);
        const r = prune(right.get(id) ?? null);
        if ((value.get(id) ?? 0) === 0 && l === null && r === null) return null;
        kept.push(id);
        return id;
    };
    prune(root);
    return kept.sort();
}

const DEFAULT: Spec[] = [
    { id: "A", value: 1, left: "B", right: "C" },
    { id: "B", value: 0, left: "D", right: "E" },
    { id: "C", value: 0, left: "F", right: "G" },
    { id: "D", value: 0, left: null, right: null },
    { id: "E", value: 1, left: null, right: null },
    { id: "F", value: 0, left: null, right: null },
    { id: "G", value: 0, left: null, right: null },
];

describe("BinaryTreePruning", () => {
    it("matches the independent recursive oracle", () => {
        const frames = collect({ root: "A", nodes: DEFAULT });
        const last = frames[frames.length - 1];
        const kept = (last?.meta["kept"] as string[]).slice().sort();
        expect(kept).toEqual(oracle("A", DEFAULT));
        expect(kept).toEqual(["A", "B", "E"]);
    });

    it("empties a tree with no ones", () => {
        const zeros: Spec[] = [
            { id: "X", value: 0, left: "Y", right: null },
            { id: "Y", value: 0, left: null, right: null },
        ];
        const frames = collect({ root: "X", nodes: zeros });
        const last = frames[frames.length - 1]!;
        expect((last.meta["kept"] as string[]).length).toBe(0);
        expect(last.entities).toHaveLength(0);
        expect(oracle("X", zeros)).toEqual([]);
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
                { id: "A", value: 0, left: "B", right: null },
                { id: "B", value: 0, left: "A", right: null },
            ],
        });
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["kept"]).toEqual([]);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(100);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
