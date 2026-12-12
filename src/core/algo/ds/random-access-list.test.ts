/**
 * random-access-list.test.ts – Oracle check, frame shape, termination, determinism.
 *
 * The oracle is a plain JavaScript array. Cons is unshift, tail is shift,
 * lookup is indexing, and head is index 0, so the persistent structure is
 * checked against the simplest mutable sequence without sharing its logic.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./random-access-list";

type ROp =
    | { op: "cons"; value: number }
    | { op: "lookup"; index: number }
    | { op: "head" }
    | { op: "tail" };

const operations: ROp[] = [
    { op: "cons", value: 5 },
    { op: "cons", value: 6 },
    { op: "cons", value: 7 },
    { op: "cons", value: 8 },
    { op: "lookup", index: 2 },
    { op: "tail" },
    { op: "lookup", index: 0 },
    { op: "head" },
    { op: "tail" },
    { op: "cons", value: 9 },
    { op: "lookup", index: 3 },
    { op: "lookup", index: 9 },
];

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function oracle(): {
    arrays: number[][];
    results: Array<number | null>;
} {
    const array: number[] = [];
    const arrays: number[][] = [];
    const results: Array<number | null> = [];
    for (const operation of operations) {
        if (operation.op === "cons") array.unshift(operation.value);
        else if (operation.op === "tail") array.shift();
        else if (operation.op === "head") results.push(array.length > 0 ? array[0] : null);
        else results.push(operation.index < array.length ? array[operation.index] : null);
        arrays.push([...array]);
    }
    return { arrays, results };
}

describe("Random-Access List", () => {
    it("matches the array oracle after every operation", () => {
        const { arrays, results } = oracle();
        const frames = drain({ operations });
        const byOperation = new Map<number, VisualFrame[]>();
        for (const frame of frames) {
            const index = frame.meta.operation as number;
            if (index < 0) continue;
            const list = byOperation.get(index) ?? [];
            list.push(frame);
            byOperation.set(index, list);
        }
        let resultIndex = 0;
        operations.forEach((operation, index) => {
            const last = byOperation.get(index)?.at(-1);
            expect(last).toBeDefined();
            expect(last?.meta.array).toBe(arrays[index].join(","));
            if (operation.op === "lookup" || operation.op === "head") {
                expect(last?.meta.result).toBe(results[resultIndex]);
                resultIndex += 1;
            }
        });
    });

    it("emits well-formed frames whose edges reference live entities", () => {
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
            for (const entity of frame.entities) {
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata.size).toBe("number");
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
