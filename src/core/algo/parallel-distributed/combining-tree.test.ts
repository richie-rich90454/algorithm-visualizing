/** combining-tree.test.ts - Return-value permutation, frame shape, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./combining-tree";
import type { VisualFrame } from "@/types";

interface Input {
    operations: number;
    leaves: number;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    const leaves = 2 ** Math.floor(Math.log2(input.leaves));
    const nodes = 2 * leaves - 1;
    expect(frames.length).toBeGreaterThan(4);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBe(nodes);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(nodes - 1);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

/** Brute-force sequential fetch-and-add for the same number of unit operations. */
function sequential(operations: number): number[] {
    const values: number[] = [];
    let counter = 0;
    for (let op = 0; op < operations; op += 1) {
        values.push(counter);
        counter += 1;
    }
    return values;
}

describe("Combining Tree", () => {
    it("returns a permutation of the sequential fetch-and-add values", () => {
        for (const operations of [1, 2, 3, 5, 8, 13, 16]) {
            for (const leaves of [2, 4, 8]) {
                const input: Input = { operations, leaves };
                const frames = [...mod.run(input)];
                checkFrames(frames, input);
                const final = frames[frames.length - 1]?.meta;
                const returns = final?.["returns"] as number[];
                expect([...returns].sort((a, b) => a - b)).toEqual(sequential(operations));
                expect(new Set(returns).size).toBe(operations);
                expect(Number(final?.["rootTotal"])).toBe(operations);
            }
        }
    });

    it("keeps every node counter equal to the requests beneath it", () => {
        const input: Input = { operations: 8, leaves: 4 };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const counter = final?.["counter"] as number[];
        expect(counter[0]).toBe(8);
        expect(counter.reduce((sum, value) => sum + value, 0)).toBe(8 * 3);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
