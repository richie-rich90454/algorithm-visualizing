/**
 * hydra-game.test.ts – Independent object-tree simulation, tree matching after
 * every step, defeat check, frame shape, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./hydra-game";
import type { VisualFrame } from "@/types";

interface HNode {
    kids: HNode[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function fromArray(tree: unknown): HNode {
    return { kids: Array.isArray(tree) ? tree.map(fromArray) : [] };
}

function toArray(node: HNode): unknown[] {
    return node.kids.map(toArray);
}

function cloneNode(node: HNode): HNode {
    return { kids: node.kids.map(cloneNode) };
}

function findRightmost(
    node: HNode,
    parent: HNode | null,
    grand: HNode | null,
): { leaf: HNode; parent: HNode | null; grand: HNode | null } | null {
    for (let i = node.kids.length - 1; i >= 0; i -= 1) {
        const child = node.kids[i] as HNode;
        if (child.kids.length === 0) return { leaf: child, parent: node, grand: parent };
        const deeper = findRightmost(child, node, parent);
        if (deeper) return deeper;
    }
    return null;
}

/** Independent simulation; returns the serialized tree after every step. */
function simulate(tree: unknown, steps: number): string[] {
    const root = fromArray(tree);
    const snapshots: string[] = [];
    let regrowth = 1;
    for (let s = 0; s < steps && root.kids.length > 0; s += 1) {
        const found = findRightmost(root, null, null);
        if (!found) break;
        if (found.parent === root) {
            root.kids.splice(root.kids.indexOf(found.leaf), 1);
        } else {
            const parent = found.parent as HNode;
            const grand = found.grand as HNode;
            parent.kids.splice(parent.kids.indexOf(found.leaf), 1);
            const index = grand.kids.indexOf(parent);
            grand.kids.splice(index, 1, ...Array.from({ length: regrowth }, () => cloneNode(parent)));
        }
        regrowth += 1;
        snapshots.push(JSON.stringify(toArray(root)));
    }
    return snapshots;
}

const DEFAULT: unknown = [[[], []], [[]]];

describe("Hydra Game", () => {
    it("matches the independent simulation after every step", () => {
        const steps = 6;
        const frames = collect({ tree: DEFAULT, steps });
        const observed = frames
            .filter((frame) => frame.codeLineNumber === 7)
            .map((frame) => frame.meta["tree"] as string);
        expect(observed).toEqual(simulate(DEFAULT, steps));
    });

    it("defeats a small hydra", () => {
        const frames = collect({ tree: [[], []], steps: 5 });
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["defeated"]).toBe(true);
        expect(final.meta["tree"]).toBe("[]");
        expect(simulate([[], []], 5).pop()).toBe("[]");
    });

    it("respects the step budget", () => {
        const frames = collect({ tree: DEFAULT, steps: 2 });
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["defeated"]).toBe(false);
        expect(frames.filter((frame) => frame.codeLineNumber === 7)).toHaveLength(2);
    });

    it("emits well-formed frames with every pseudocode line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            frame.edges.forEach((edge) => {
                const ids = new Set(frame.entities.map((entity) => entity.id));
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            });
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
