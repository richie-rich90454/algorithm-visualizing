/**
 * maximum-number-of-consecutive-values-you-can-make.test.ts - Companion test.
 *
 * The oracle enumerates every subset sum into a set, then walks upward from 0
 * until the first missing value. It never sorts or uses a running total.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-number-of-consecutive-values-you-can-make";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function oracle(coins: number[]): number {
    const sums = new Set<number>([0]);
    for (const coin of coins) {
        for (const sum of [...sums]) sums.add(sum + coin);
    }
    let value = 0;
    while (sums.has(value)) value += 1;
    return value;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Maximum Number of Consecutive Values You Can Make", () => {
    it("matches the subset-sum oracle", () => {
        const random = seeded(1618);
        for (let trial = 0; trial < 150; trial += 1) {
            const n = Math.floor(random() * 15);
            const coins = Array.from({ length: n }, () => 1 + Math.floor(random() * 10));
            const frames = collect(coins);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(coins)).toBe(oracle(coins));
        }
    });

    it("handles empty, single, and duplicate coins", () => {
        const cases: Array<[number[], number]> = [
            [[], 1],
            [[5], 1],
            [[1], 2],
            [[1, 1, 1], 4],
            [[2, 2, 2], 1],
            [[1, 2, 3, 4], 11],
        ];
        for (const [coins, expected] of cases) {
            const frames = collect(coins);
            expect(frames[frames.length - 1]?.meta.answer, JSON.stringify(coins)).toBe(expected);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^coin-\d+$/);
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on degenerate inputs", () => {
        for (const input of [[], [0], [1000000], [1, 1, 1, 1, 1, 1, 1, 1]]) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
