import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import zigzag from "./binary-tree-zigzag-traversal";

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
        left: { id: "D", left: { id: "H" }, right: { id: "I" } },
        right: { id: "E" },
    },
    right: {
        id: "C",
        left: { id: "F" },
        right: { id: "G" },
    },
};

/** Independent oracle: collect levels by depth, then reverse alternate ones. */
function oracle(): string[][] {
    const byDepth: string[][] = [];
    const visit = (node: Node | null | undefined, depth: number): void => {
        if (!node) return;
        (byDepth[depth] ??= []).push(node.id);
        visit(node.left, depth + 1);
        visit(node.right, depth + 1);
    };
    visit(ROOT, 0);
    return byDepth.map((level, depth) => (depth % 2 === 1 ? level.slice().reverse() : level));
}

let cached: VisualFrame[] | null = null;

function frames(): VisualFrame[] {
    if (cached === null) {
        cached = [...zigzag.run(zigzag.defaultInput)];
    }
    return cached;
}

describe("BinaryTreeZigzagTraversal", () => {
    it("matches the depth-collection oracle", () => {
        const last = frames()[frames().length - 1]!;
        expect(last.meta.levels).toEqual(oracle());
    });

    it("emits every node exactly once across the levels", () => {
        const last = frames()[frames().length - 1]!;
        const levels = last.meta.levels as string[][];
        const flat = levels.flat();
        expect(flat.length).toBe(9);
        expect(new Set(flat).size).toBe(9);
    });

    it("emits well-formed tree frames with in-range pseudocode lines", () => {
        const lines = zigzag.pseudocode!.length;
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
        for (let line = 0; line < zigzag.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates on a cyclic id graph", () => {
        const root: Node = { id: "A", left: { id: "B", left: { id: "A" } } };
        const frames = [...zigzag.run({ root })];
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]!.meta.order).toEqual(["A", "B"]);
    });

    it("terminates and is deterministic", () => {
        const first = [...zigzag.run(zigzag.defaultInput)];
        const second = [...zigzag.run(zigzag.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
