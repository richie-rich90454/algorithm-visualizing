/**
 * stochastic-knapsack-dp.test.ts – Exhaustive policy enumeration, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./stochastic-knapsack-dp";

interface Item {
    weight: number;
    value: number;
    probability: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalAnswer(input: unknown): number {
    const frames = collect(input);
    const last = frames[frames.length - 1]!;
    return Number(last.meta["answer"]);
}

/**
 * Enumerate every deterministic adaptive policy and evaluate it. A policy is a
 * bit per (item, capacity) state saying whether to accept. This searches the
 * policy space directly instead of applying the Bellman recurrence.
 */
function brute(items: Item[], capacity: number): number {
    const n = items.length;
    const width = capacity + 1;
    const policies = 1 << (n * width);
    let best = 0;
    for (let policy = 0; policy < policies; policy += 1) {
        const accepts = (i: number, c: number): boolean =>
            ((policy >> (i * width + c)) & 1) === 1;
        const evaluate = (i: number, c: number): number => {
            if (i === n) {
                return 0;
            }
            const item = items[i]!;
            const reject = evaluate(i + 1, c);
            if (!accepts(i, c) || item.weight > c) {
                return reject;
            }
            return (
                item.probability * (item.value + evaluate(i + 1, c - item.weight)) +
                (1 - item.probability) * reject
            );
        };
        best = Math.max(best, evaluate(0, capacity));
    }
    return best;
}

describe("StochasticKnapsack", () => {
    it("matches exhaustive adaptive-policy enumeration", () => {
        const cases: Array<{ items: Item[]; capacity: number }> = [
            {
                items: [
                    { weight: 2, value: 6, probability: 0.8 },
                    { weight: 3, value: 5, probability: 0.5 },
                    { weight: 1, value: 4, probability: 0.6 },
                ],
                capacity: 4,
            },
            {
                items: [
                    { weight: 1, value: 3, probability: 1 },
                    { weight: 2, value: 5, probability: 0.5 },
                    { weight: 2, value: 7, probability: 0.25 },
                ],
                capacity: 3,
            },
            {
                items: [
                    { weight: 3, value: 9, probability: 0.4 },
                    { weight: 2, value: 4, probability: 0.9 },
                ],
                capacity: 4,
            },
        ];
        for (const testCase of cases) {
            expect(finalAnswer(testCase)).toBeCloseTo(
                brute(testCase.items, testCase.capacity),
                9,
            );
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates with an expected-value answer", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
