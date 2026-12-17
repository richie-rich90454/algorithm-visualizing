/**
 * strong-product-graph.test.ts - Independent adjacency-rule oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./strong-product-graph";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function normalize(adjacency: Adj): Map<string, Set<string>> {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) continue;
            sets.get(u)?.add(v);
            sets.get(v)?.add(u);
        }
    }
    return sets;
}

/** Independent oracle: apply the strong product definition directly. */
function expectedEdges(left: Adj, right: Adj): Set<string> {
    const g = normalize(left);
    const h = normalize(right);
    const pairs: Array<[string, string]> = [];
    for (const u of g.keys()) for (const v of h.keys()) pairs.push([u, v]);
    const edges = new Set<string>();
    for (let i = 0; i < pairs.length; i += 1) {
        for (let j = i + 1; j < pairs.length; j += 1) {
            const [u1, v1] = pairs[i] as [string, string];
            const [u2, v2] = pairs[j] as [string, string];
            const leftAdjacent = u1 !== u2 && (g.get(u1)?.has(u2) ?? false);
            const rightAdjacent = v1 !== v2 && (h.get(v1)?.has(v2) ?? false);
            const adjacent =
                (u1 === u2 && rightAdjacent) ||
                (v1 === v2 && leftAdjacent) ||
                (leftAdjacent && rightAdjacent);
            if (adjacent) {
                const a = `${u1}${v1}`;
                const b = `${u2}${v2}`;
                edges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
            }
        }
    }
    return edges;
}

function actualEdges(frame: VisualFrame): Set<string> {
    const byId = new Map(frame.entities.map((entity) => [entity.id, entity]));
    const edges = new Set<string>();
    for (const edge of frame.edges) {
        const a = byId.get(edge.sourceId)?.label as string;
        const b = byId.get(edge.targetId)?.label as string;
        edges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
    }
    return edges;
}

describe("StrongProductGraph", () => {
    it("matches the adjacency-rule oracle on several factor pairs", () => {
        const pairs: Array<[Adj, Adj]> = [
            [
                { A: ["B"], B: ["A", "C"], C: ["B"] },
                { "1": ["2"], "2": ["1", "3"], "3": ["2"] },
            ],
            [
                { A: ["B"], B: ["A"] },
                { X: ["Y"], Y: ["X"] },
            ],
            [
                { A: ["B", "C"], B: ["A"], C: ["A"] },
                { P: ["Q"], Q: ["P"] },
            ],
            [
                { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
                { X: ["Y", "Z"], Y: ["X"], Z: ["X"] },
            ],
        ];
        for (const [left, right] of pairs) {
            const last = collect({ left, right }).at(-1) as VisualFrame;
            expect(actualEdges(last)).toEqual(expectedEdges(left, right));
        }
    });

    it("turns K2 ⊠ K2 into K4", () => {
        const k2: Adj = { A: ["B"], B: ["A"] };
        const last = collect({ left: k2, right: { X: ["Y"], Y: ["X"] } }).at(-1) as VisualFrame;
        expect(last.entities.length).toBe(4);
        expect(last.edges.length).toBe(6);
    });

    it("emits well-formed graph frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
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
