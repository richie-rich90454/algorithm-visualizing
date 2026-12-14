/**
 * tree-adjoining-grammar.test.ts - Independent yield oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-adjoining-grammar";

interface Node {
    id: string;
    label: string;
    foot?: boolean;
    children?: Node[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function leaves(node: Node): string[] {
    if ((node.children ?? []).length === 0) return [node.label];
    return (node.children ?? []).flatMap(leaves);
}

function find(node: Node, id: string): Node | null {
    if (node.id === id) return node;
    for (const child of node.children ?? []) {
        const hit = find(child, id);
        if (hit) return hit;
    }
    return null;
}

/**
 * Independent oracle: walk the auxiliary tree, replacing the foot subtree by
 * the detached subtree's leaves. The rest of the auxiliary yield is untouched.
 */
function oracleYield(auxiliary: Node, footId: string, detached: string[]): string[] {
    const walk = (node: Node): string[] => {
        if (node.id === footId) return detached;
        if ((node.children ?? []).length === 0) return [node.label];
        return (node.children ?? []).flatMap(walk);
    };
    return walk(auxiliary);
}

function oracleTree(initial: Node, auxiliary: Node, targetId: string, footId: string): string[] {
    const walk = (node: Node): string[] => {
        if (node.id === targetId) {
            return oracleYield(auxiliary, footId, (node.children ?? []).flatMap(leaves));
        }
        if ((node.children ?? []).length === 0) return [node.label];
        return (node.children ?? []).flatMap(walk);
    };
    return walk(initial);
}

describe("TreeAdjoiningGrammarAdjoining", () => {
    it("matches an independent yield oracle", () => {
        const input = mod.defaultInput as { initial: Node; auxiliary: Node; targetId: string };
        const foot = find(input.auxiliary, "A-Foot")!;
        expect(foot.foot).toBe(true);
        const expected = oracleTree(input.initial, input.auxiliary, input.targetId, foot.id);
        const frames = collect(input);
        expect(frames.at(-1)?.meta["yield"]).toEqual(expected);
        expect(expected).toEqual(["Det", "N", "V", "Adv", "V", "NP"]);
    });

    it("preserves every leaf that is not under the target", () => {
        const input = mod.defaultInput as { initial: Node; auxiliary: Node; targetId: string };
        const target = find(input.initial, input.targetId)!;
        const targetLeaves = new Set(leaves(target));
        const survivors = leaves(input.initial).filter((leaf) => !targetLeaves.has(leaf));
        const finalYield = collect(input).at(-1)?.meta["yield"] as string[];
        for (const leaf of survivors) {
            expect(finalYield).toContain(leaf);
        }
    });

    it("reports no adjoining when the target label does not match", () => {
        const input = mod.defaultInput as { initial: Node; auxiliary: Node };
        const frames = collect({ ...input, targetId: "NP-1" });
        expect(frames.at(-1)?.meta["adjoined"]).toBe(false);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(100);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
