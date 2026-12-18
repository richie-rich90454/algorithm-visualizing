/**
 * bst-validation.test.ts - checks for the bounds-based BST validator.
 */

import { describe, expect, it } from "vitest";
import module from "./bst-validation";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const NODES = [
    { id: "A", key: 10, left: "B", right: "C" },
    { id: "B", key: 5, left: "D", right: "E" },
    { id: "C", key: 15, left: "F", right: "G" },
    { id: "D", key: 2 },
    { id: "E", key: 12 },
    { id: "F", key: 11 },
    { id: "G", key: 20 },
];

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

/** Independent oracle: a tree is a BST iff its inorder keys strictly increase. */
function inorderIsIncreasing(): boolean {
    const byId = new Map(NODES.map((node) => [node.id, node]));
    const keys: number[] = [];
    const visit = (id: string | undefined): void => {
        if (!id) {
            return;
        }
        const node = byId.get(id);
        if (!node) {
            return;
        }
        visit(node.left);
        keys.push(node.key);
        visit(node.right);
    };
    visit("A");
    return keys.every((key, index) => index === 0 || (keys[index - 1] as number) < key);
}

describe("BSTValidation", () => {
    it("matches the inorder oracle", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.valid).toBe(inorderIsIncreasing());
        expect(last.meta.valid).toBe(false);
        expect(last.meta.violations).toContain("E");
        expect(last.meta.checked).toBe(NODES.length);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates on a cyclic child map", () => {
        const all = [
            ...module.run({
                root: "A",
                nodes: [
                    { id: "A", key: 1, left: "B" },
                    { id: "B", key: 2, left: "A" },
                ],
            }),
        ];
        expect(all.length).toBeGreaterThan(0);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
