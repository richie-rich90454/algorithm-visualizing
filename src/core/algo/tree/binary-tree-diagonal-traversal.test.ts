import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import diagonal from "./binary-tree-diagonal-traversal";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface Node {
    id: string;
    left?: Node | null;
    right?: Node | null;
}

const ROOT: Node = {
    id: "A",
    left: {
        id: "B",
        left: { id: "D" },
        right: { id: "E", left: { id: "H" } },
    },
    right: {
        id: "C",
        left: { id: "F" },
        right: { id: "G", left: { id: "I" } },
    },
};

/** Independent oracle: diagonal = number of left edges on the root path. */
function oracle(): string[][] {
    const groups = new Map<number, string[]>();
    const visit = (node: Node | null | undefined, d: number): void => {
        if (!node) return;
        if (!groups.has(d)) groups.set(d, []);
        groups.get(d)!.push(node.id);
        visit(node.right, d);
        visit(node.left, d + 1);
    };
    visit(ROOT, 0);
    return [...groups.keys()].sort((a, b) => a - b).map((key) => groups.get(key)!.slice().sort());
}

let cached: VisualFrame[] | null = null;

function frames(): VisualFrame[] {
    if (cached === null) {
        cached = [...diagonal.run(diagonal.defaultInput)];
    }
    return cached;
}

describe("BinaryTreeDiagonalTraversal", () => {
    it("groups every node by left-edge count", () => {
        const expected = oracle();
        const last = frames()[frames().length - 1]!;
        const actual = (last.meta.diagonals as string[][]).map((group) => group.slice().sort());
        expect(actual).toEqual(expected);
    });

    it("outputs every node exactly once", () => {
        const last = frames()[frames().length - 1]!;
        const order = last.meta.order as string[];
        expect(order.length).toBe(9);
        expect(new Set(order).size).toBe(9);
    });

    it("emits well-formed tree frames with in-range pseudocode lines", () => {
        const lines = diagonal.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBe(9);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < diagonal.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates on cyclic right links", () => {
        const root: Node = { id: "A", right: { id: "B", right: { id: "A" } } };
        const all = [...diagonal.run({ root })];
        const last = all[all.length - 1]!;
        expect(new Set(last.meta.order as string[])).toEqual(new Set(["A", "B"]));
    });

    it("terminates and is deterministic", () => {
        const first = [...diagonal.run(diagonal.defaultInput)];
        const second = [...diagonal.run(diagonal.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
