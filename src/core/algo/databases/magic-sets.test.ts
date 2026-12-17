/**
 * magic-sets.test.ts - BFS oracle, magic-set equality with reachability,
 * answer preservation, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./magic-sets";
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

function reachableNodes(edges: Edge[], start: number): number[] {
    const seen = new Set<number>([start]);
    const queue = [start];
    while (queue.length > 0) {
        const node = queue.shift() as number;
        for (const [from, to] of edges) {
            if (from === node && !seen.has(to)) {
                seen.add(to);
                queue.push(to);
            }
        }
    }
    return [...seen].sort((a, b) => a - b);
}

function lastMeta(frames: VisualFrame[]): Record<string, unknown> {
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("MagicSets", () => {
    it("computes exactly the nodes reachable from the query constant", () => {
        const input = mod.defaultInput as { edges: Edge[]; start: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = lastMeta(frames);
        expect(meta["magic"]).toEqual(reachableNodes(input.edges, input.start));
    });

    it("keeps the answer equal to the unrestricted closure restricted to the constant", () => {
        const edges: Edge[] = [
            [2, 7],
            [7, 2],
            [7, 9],
            [1, 2],
            [9, 4],
        ];
        const start = 1;
        const frames = [...mod.run({ edges, start })];
        const answer = new Set(lastMeta(frames)["answer"] as string[]);
        const nodes = reachableNodes(edges, start);
        for (const node of nodes) {
            if (node === start) continue;
            expect(answer.has(`${start}->${node}`)).toBe(true);
        }
        for (const tuple of answer) expect(nodes).toContain(Number(tuple.split("->")[1]));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
