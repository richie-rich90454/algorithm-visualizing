/**
 * tree-maximum-cut.test.ts - Independent exhaustive oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-maximum-cut";

interface Spec {
    id: string;
    left: string | null;
    right: string | null;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every two-coloring and count crossing edges. */
function bruteForce(nodes: Spec[]): number {
    const ids = nodes.map((node) => node.id);
    const edges: Array<[string, string]> = [];
    for (const node of nodes) {
        for (const child of [node.left, node.right]) {
            if (child !== null) edges.push([node.id, child]);
        }
    }
    let best = 0;
    for (let mask = 0; mask < 1 << ids.length; mask += 1) {
        const side = new Map(ids.map((id, index) => [id, (mask >> index) & 1]));
        let cut = 0;
        for (const [u, v] of edges) {
            if (side.get(u) !== side.get(v)) cut += 1;
        }
        if (cut > best) best = cut;
    }
    return best;
}

const DEFAULT: Spec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D", right: "E" },
    { id: "C", left: "F", right: null },
    { id: "D", left: null, right: null },
    { id: "E", left: null, right: null },
    { id: "F", left: null, right: null },
];

describe("TreeMaximumCut", () => {
    it("matches the exhaustive oracle on several trees", () => {
        const trees: Spec[][] = [
            DEFAULT,
            [
                { id: "A", left: "B", right: null },
                { id: "B", left: "C", right: null },
                { id: "C", left: "D", right: null },
                { id: "D", left: null, right: null },
            ],
            [
                { id: "S", left: "L1", right: "L2" },
                { id: "L1", left: null, right: null },
                { id: "L2", left: "L3", right: null },
                { id: "L3", left: null, right: null },
            ],
            [
                { id: "A", left: "B", right: "C" },
                { id: "B", left: "D", right: "E" },
                { id: "C", left: "F", right: "G" },
                { id: "D", left: null, right: null },
                { id: "E", left: null, right: null },
                { id: "F", left: null, right: null },
                { id: "G", left: null, right: null },
            ],
        ];
        for (const nodes of trees) {
            const frames = collect({ root: nodes[0]?.id, nodes });
            expect(frames.at(-1)?.meta["maximumCut"]).toBe(bruteForce(nodes));
        }
    });

    it("cuts every edge of a path and of a star", () => {
        const path: Spec[] = [
            { id: "A", left: "B", right: null },
            { id: "B", left: "C", right: null },
            { id: "C", left: "D", right: null },
            { id: "D", left: null, right: null },
        ];
        expect(collect({ root: "A", nodes: path }).at(-1)?.meta["maximumCut"]).toBe(3);

        const star: Spec[] = [
            { id: "S", left: "L1", right: "L2" },
            { id: "L1", left: "L3", right: null },
            { id: "L2", left: null, right: null },
            { id: "L3", left: null, right: null },
        ];
        expect(collect({ root: "S", nodes: star }).at(-1)?.meta["maximumCut"]).toBe(3);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
