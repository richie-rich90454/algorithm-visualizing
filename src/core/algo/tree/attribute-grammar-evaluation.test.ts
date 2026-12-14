/**
 * attribute-grammar-evaluation.test.ts - Independent recursive value and depth
 * oracle, cycle detection, frame shape, pseudocode coverage, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./attribute-grammar-evaluation";

interface Node {
    id: string;
    label: string;
    children?: Node[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent semantic oracle for the default arithmetic grammar. */
function oracleValue(node: Node, factor: number): number {
    const children = node.children ?? [];
    switch (node.label) {
        case "num":
            return 1;
        case "add":
            return children.reduce((sum, child) => sum + oracleValue(child, factor), 0);
        case "mul":
            return children.reduce((product, child) => product * oracleValue(child, factor), 1);
        case "scale":
            return oracleValue(children[0]!, factor) * factor;
        case "boost":
            return oracleValue(children[0]!, factor * 2);
        default:
            return 0;
    }
}

/** Independent depth oracle. */
function oracleDepth(node: Node, depth: number, out: Map<string, number>): void {
    out.set(node.id, depth);
    for (const child of node.children ?? []) oracleDepth(child, depth + 1, out);
}

describe("AttributeGrammarEvaluation", () => {
    it("matches the independent value and depth oracles", () => {
        const tree = (mod.defaultInput as { tree: Node }).tree;
        const final = collect(mod.defaultInput).at(-1)!;
        const root = final.meta["rootSynthesized"] as Record<string, number>;
        expect(root["value"]).toBe(oracleValue(tree, 1));
        expect(root["value"]).toBe(3);

        const values = final.meta["values"] as Record<string, number>;
        const depths = new Map<string, number>();
        oracleDepth(tree, 0, depths);
        for (const [id, depth] of depths) {
            expect(values[`${id}:depth`]).toBe(depth);
        }
    });

    it("detects a dependency cycle instead of looping", () => {
        const frames = collect({
            tree: { id: "loop", label: "loop" },
            rules: {
                loop: [
                    { name: "a", kind: "inherited", op: "copy", deps: ["self.b"] },
                    { name: "b", kind: "synthesized", op: "copy", deps: ["self.a"] },
                ],
            },
        });
        const final = frames.at(-1)!;
        expect(final.meta["cycle"]).toBe(true);
        const cycleFrame = frames.find((frame) => frame.meta["cycle"] === true);
        expect(cycleFrame).toBeDefined();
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
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
