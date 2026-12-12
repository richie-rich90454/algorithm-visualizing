/**
 * randomized-meldable-heap.test.ts – Oracle check, frame shape, termination,
 * determinism.
 *
 * The oracle keeps a sorted array: push inserts, pop removes the maximum. The
 * heap property is checked directly on every frame's edges.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./randomized-meldable-heap";

type HeapOp = { op: "push"; value: number } | { op: "pop" };

const operations: HeapOp[] = [
    { op: "push", value: 4 },
    { op: "push", value: 9 },
    { op: "push", value: 2 },
    { op: "push", value: 7 },
    { op: "pop" },
    { op: "push", value: 6 },
    { op: "pop" },
    { op: "pop" },
    { op: "pop" },
    { op: "pop" },
];

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function oracle(): { pops: number[]; final: number[] } {
    const sorted: number[] = [];
    const pops: number[] = [];
    for (const operation of operations) {
        if (operation.op === "push") {
            sorted.push(operation.value);
            sorted.sort((a, b) => a - b);
        } else {
            pops.push(sorted.pop() ?? -1);
        }
    }
    return { pops, final: sorted };
}

describe("Randomized Meldable Heap", () => {
    it("pops the maximum exactly like a sorted array", () => {
        const expected = oracle();
        const frames = drain({ operations });
        const popFrames = frames.filter((frame) => frame.meta.result !== undefined);
        expect(popFrames.map((frame) => frame.meta.result)).toEqual(expected.pops);
        const last = frames[frames.length - 1];
        expect(last.meta.contents).toBe(expected.final.join(","));
    });

    it("keeps the heap property on every frame", () => {
        for (const frame of drain(mod.defaultInput)) {
            const values = new Map(frame.entities.map((entity) => [entity.id, Number(entity.value)]));
            for (const edge of frame.edges) {
                expect(values.get(edge.sourceId)).toBeGreaterThanOrEqual(values.get(edge.targetId) as number);
            }
        }
    });

    it("emits well-formed frames whose edges reference live nodes", () => {
        const frames = drain(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic", () => {
        expect(drain(mod.defaultInput)).toEqual(drain(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
