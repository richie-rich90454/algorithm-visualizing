/**
 * datalog-semi-naive.test.ts - Brute-force closure oracle, fixpoint invariants,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./datalog-semi-naive";
import type { VisualFrame } from "@/types";

type Edge = [number, number];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    mod.pseudocode?.forEach((_line, index) => expect(used.has(index)).toBe(true));
}

function closure(edges: Edge[]): string[] {
    const reach = new Set(edges.map(([from, to]) => `${from}->${to}`));
    let changed = true;
    while (changed) {
        changed = false;
        for (const tuple of [...reach]) {
            const [from, middle] = tuple.split("->").map(Number);
            for (const [edgeFrom, edgeTo] of edges) {
                if (edgeFrom !== middle) continue;
                const next = `${from}->${edgeTo}`;
                if (!reach.has(next)) {
                    reach.add(next);
                    changed = true;
                }
            }
        }
    }
    return [...reach].sort();
}

function finalReach(frames: VisualFrame[]): string[] {
    return (frames[frames.length - 1]?.meta["reach"] as string[]).slice().sort();
}

describe("SemiNaiveDatalog", () => {
    it("computes the same closure as a brute-force fixpoint", () => {
        const input = mod.defaultInput as { edges: Edge[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(finalReach(frames)).toEqual(closure(input.edges));
    });

    it("produces a relation closed under the edge relation that contains every edge", () => {
        const edges: Edge[] = [
            [1, 2],
            [2, 5],
            [5, 3],
            [3, 1],
            [4, 2],
        ];
        const frames = [...mod.run({ edges })];
        const reach = new Set(finalReach(frames));
        for (const [from, to] of edges) expect(reach.has(`${from}->${to}`)).toBe(true);
        for (const tuple of reach) {
            const [from, middle] = tuple.split("->").map(Number);
            for (const [edgeFrom, edgeTo] of edges) {
                if (edgeFrom === middle) expect(reach.has(`${from}->${edgeTo}`)).toBe(true);
            }
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
