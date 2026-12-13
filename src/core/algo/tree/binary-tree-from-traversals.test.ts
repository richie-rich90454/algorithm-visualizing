/**
 * binary-tree-from-traversals.test.ts - checks for the traversal reconstruction.
 */

import { describe, expect, it } from "vitest";
import module from "./binary-tree-from-traversals";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as Frame[];
}

/** Independent oracle: build postorder directly from the two walks. */
function oraclePostorder(preorder: string[], inorder: string[]): string[] {
    const out: string[] = [];
    const visit = (pre: string[], ino: string[]): void => {
        if (pre.length === 0) {
            return;
        }
        const root = pre[0] as string;
        const split = ino.indexOf(root);
        visit(pre.slice(1, split + 1), ino.slice(0, split));
        visit(pre.slice(split + 1), ino.slice(split + 1));
        out.push(root);
    };
    visit(preorder, inorder);
    return out;
}

const PREORDER = ["A", "B", "D", "E", "C", "F"];
const INORDER = ["D", "B", "E", "A", "C", "F"];

describe("BinaryTreeFromTraversals", () => {
    it("matches an independent postorder oracle", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.postorder).toEqual(oraclePostorder(PREORDER, INORDER));
        expect(last.meta.root).toBe("A");
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(typeof frame.codeLineNumber).toBe("number");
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

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
