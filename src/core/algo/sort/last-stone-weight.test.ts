/**
 * last-stone-weight.test.ts - Correctness and frame-contract tests.
 *
 * The oracle keeps a sorted array and pops its largest elements, which is an
 * independent implementation of the same process without any heap.
 */

import { describe, expect, it } from "vitest";
import lastStoneWeight from "./last-stone-weight";

function collect(input: unknown) {
    return [...lastStoneWeight.run(input)];
}

/** Independent oracle: sorted array used as a max-priority list. */
function oracle(weights: number[]): number {
    const stones = [...weights].sort((a, b) => a - b);
    while (stones.length >= 2) {
        const x = stones.pop() as number;
        const y = stones.pop() as number;
        if (x !== y) {
            stones.push(x - y);
            stones.sort((a, b) => a - b);
        }
    }
    return stones.length === 1 ? (stones[0] as number) : 0;
}

describe("Last Stone Weight", () => {
    it("matches the independent oracle on the default input", () => {
        const frames = collect(lastStoneWeight.defaultInput);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        expect(last.meta.lastStone).toBe(oracle(lastStoneWeight.defaultInput as number[]));
        expect(last.meta.lastStone).toBe(1);
    });

    it("matches the oracle on additional inputs, including a single stone", () => {
        for (const input of [[], [5], [2, 2], [10, 4, 4], [3, 3, 3, 3]]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            if (!last) throw new Error("no frames");
            expect(last.meta.lastStone).toBe(oracle(input));
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const frames = collect(lastStoneWeight.defaultInput);
        const lineCount = lastStoneWeight.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toEqual([]);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(lastStoneWeight.defaultInput).map((f) => f.codeLineNumber));
        const lineCount = lastStoneWeight.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = JSON.stringify(collect(lastStoneWeight.defaultInput));
        const second = JSON.stringify(collect(lastStoneWeight.defaultInput));
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of lastStoneWeight.run(lastStoneWeight.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});
