/**
 * boundary-traversal.test.ts - Independent recursive oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./boundary-traversal";

interface Spec {
    id: string;
    left: string | null;
    right: string | null;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle written as three recursive walks. */
function oracle(root: string, nodes: Spec[]): string[] {
    const left = new Map<string, string | null>();
    const right = new Map<string, string | null>();
    for (const node of nodes) {
        left.set(node.id, node.left);
        right.set(node.id, node.right);
    }
    const isLeaf = (id: string) =>
        (left.get(id) ?? null) === null && (right.get(id) ?? null) === null;

    const leftPart: string[] = [];
    const walkLeft = (id: string | null): void => {
        if (id === null) return;
        if (!isLeaf(id)) leftPart.push(id);
        walkLeft(left.get(id) ?? right.get(id) ?? null);
    };
    walkLeft(root);

    const leaves: string[] = [];
    const walkLeaves = (id: string | null): void => {
        if (id === null) return;
        walkLeaves(left.get(id) ?? null);
        if (isLeaf(id)) leaves.push(id);
        walkLeaves(right.get(id) ?? null);
    };
    walkLeaves(root);

    const rightPart: string[] = [];
    const walkRight = (id: string | null): void => {
        if (id === null) return;
        walkRight(right.get(id) ?? left.get(id) ?? null);
        if (!isLeaf(id)) rightPart.push(id);
    };
    walkRight(root);

    return [...leftPart, ...leaves, ...rightPart.filter((id) => id !== root)];
}

const DEFAULT: Spec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D", right: "E" },
    { id: "C", left: "F", right: "G" },
    { id: "D", left: "H", right: "I" },
    { id: "E", left: null, right: null },
    { id: "F", left: null, right: null },
    { id: "G", left: "J", right: "K" },
    { id: "H", left: null, right: null },
    { id: "I", left: null, right: null },
    { id: "J", left: null, right: null },
    { id: "K", left: null, right: null },
];

describe("BoundaryTraversal", () => {
    it("matches the independent recursive oracle", () => {
        const frames = collect({ root: "A", nodes: DEFAULT });
        const last = frames[frames.length - 1];
        expect(last?.meta["order"]).toEqual(oracle("A", DEFAULT));
        expect(oracle("A", DEFAULT)).toEqual([
            "A",
            "B",
            "D",
            "H",
            "I",
            "E",
            "F",
            "J",
            "K",
            "G",
            "C",
        ]);
    });

    it("handles a single node and a path", () => {
        const single = collect({ root: "X", nodes: [{ id: "X", left: null, right: null }] });
        expect(single[single.length - 1]?.meta["order"]).toEqual(["X"]);

        const path: Spec[] = [
            { id: "P", left: "Q", right: null },
            { id: "Q", left: "R", right: null },
            { id: "R", left: null, right: null },
        ];
        const frames = collect({ root: "P", nodes: path });
        expect(frames[frames.length - 1]?.meta["order"]).toEqual(["P", "Q", "R"]);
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
        expect(new Set(frames[frames.length - 1]?.meta["order"] as string[])).toEqual(
            new Set(["A", "B"]),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(100);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
