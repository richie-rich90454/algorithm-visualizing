/**
 * spanning-tree-interdiction.test.ts – Exhaustive oracle and shape tests.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import spanningTreeInterdiction from "./spanning-tree-interdiction";

interface InterdictionInput {
    vertices: string[];
    edges: Array<[string, string, number]>;
    removals: number;
}

/** Independent Kruskal used by the oracle. */
function mstWeight(input: InterdictionInput, removed: Set<number>): number {
    const parent = new Map(input.vertices.map((vertex) => [vertex, vertex]));
    const find = (x: string): string => {
        let current = x;
        while (parent.get(current) !== current) {
            current = parent.get(current) as string;
        }
        return current;
    };
    let total = 0;
    let used = 0;
    const order = input.edges
        .map((_, i) => i)
        .filter((i) => !removed.has(i))
        .sort((a, b) => (input.edges[a]?.[2] ?? 0) - (input.edges[b]?.[2] ?? 0) || a - b);
    for (const edgeIndex of order) {
        const [u, v, w] = input.edges[edgeIndex] as [string, string, number];
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent.set(ru, rv);
            total += w;
            used += 1;
        }
    }
    return used === input.vertices.length - 1 ? total : Infinity;
}

/** Independent oracle: try every removal set of the allowed size. */
function bruteForce(input: InterdictionInput): number {
    let best = -Infinity;
    const choose = (start: number, removed: Set<number>): void => {
        if (removed.size === input.removals) {
            best = Math.max(best, mstWeight(input, removed));
            return;
        }
        for (let i = start; i < input.edges.length; i += 1) {
            removed.add(i);
            choose(i + 1, removed);
            removed.delete(i);
        }
    };
    choose(0, new Set());
    return best;
}

function collectFrames(input: InterdictionInput): VisualFrame[] {
    return [...spanningTreeInterdiction.run(input)];
}

describe("SpanningTreeInterdiction", () => {
    const inputs: InterdictionInput[] = [
        spanningTreeInterdiction.defaultInput as InterdictionInput,
        {
            vertices: ["P", "Q", "R", "S"],
            edges: [
                ["P", "Q", 2],
                ["Q", "R", 1],
                ["R", "S", 2],
                ["S", "P", 1],
                ["P", "R", 3],
            ],
            removals: 1,
        },
    ];

    it("matches the exhaustive interdiction optimum", () => {
        for (const input of inputs) {
            const frames = collectFrames(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.best).toBe(bruteForce(input));
        }
    });

    it("equals the plain MST when no edge may be removed", () => {
        for (const input of inputs) {
            const frames = collectFrames({ ...input, removals: 0 });
            const last = frames[frames.length - 1];
            expect(last?.meta.best).toBe(mstWeight(input, new Set()));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collectFrames(inputs[0] as InterdictionInput);
        const pseudocodeLength = spanningTreeInterdiction.pseudocode?.length ?? 0;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(spanningTreeInterdiction.visualType);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudocodeLength);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            Array.from({ length: pseudocodeLength }, (_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collectFrames(inputs[0] as InterdictionInput);
        const second = collectFrames(inputs[0] as InterdictionInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
