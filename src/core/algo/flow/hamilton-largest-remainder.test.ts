/**
 * hamilton-largest-remainder.test.ts – Independent oracle and property tests.
 */

import { describe, expect, it } from "vitest";
import hamilton, { largestRemainder } from "./hamilton-largest-remainder";

/**
 * Independent O(p²) implementation that scans for the best remainder instead
 * of sorting, using exact integer remainders.
 */
function oracle(votes: number[], seats: number): number[] {
    const total = votes.reduce((sum, value) => sum + value, 0);
    const allocation = votes.map(() => 0);
    if (total <= 0 || votes.length === 0) {
        return allocation;
    }
    const numerators = votes.map((value) => value * seats);
    const remainders = numerators.map((value) => value % total);
    for (const [index, numerator] of numerators.entries()) {
        allocation[index] = Math.floor(numerator / total);
    }
    let leftover = seats - allocation.reduce((sum, value) => sum + value, 0);
    const used = new Set<number>();
    while (leftover > 0) {
        let pick = -1;
        for (let i = 0; i < votes.length; i += 1) {
            if (used.has(i)) {
                continue;
            }
            if (
                pick === -1 ||
                (remainders[i] ?? 0) > (remainders[pick] ?? 0) ||
                ((remainders[i] ?? 0) === (remainders[pick] ?? 0) &&
                    (votes[i] ?? 0) > (votes[pick] ?? 0))
            ) {
                pick = i;
            }
        }
        if (pick === -1) {
            break;
        }
        used.add(pick);
        allocation[pick] = (allocation[pick] ?? 0) + 1;
        leftover -= 1;
    }
    return allocation;
}

const CASES: Array<[number[], number]> = [
    [[34_000, 28_000, 21_000, 17_000], 10],
    [[5, 3, 2], 7],
    [[1, 1, 1], 2],
    [[100], 9],
    [[0, 0, 0], 4],
    [[7, 7, 7, 7], 3],
    [[9, 1], 1],
];

describe("Hamilton Largest Remainder", () => {
    it.each(CASES)("matches the independent oracle for votes %j and %i seats", (votes, seats) => {
        expect(largestRemainder(votes, seats).allocation).toEqual(oracle(votes, seats));
    });

    it("always sums to the seat count and stays within one seat of each quota", () => {
        for (const [votes, seats] of CASES) {
            const result = largestRemainder(votes, seats);
            const total = votes.reduce((sum, value) => sum + value, 0);
            if (total <= 0) {
                expect(result.allocation.every((value) => value === 0)).toBe(true);
                continue;
            }
            expect(result.allocation.reduce((sum, value) => sum + value, 0)).toBe(seats);
            for (const [index, quota] of result.quotas.entries()) {
                const value = result.allocation[index] ?? 0;
                expect(value).toBeGreaterThanOrEqual(Math.floor(quota));
                expect(value).toBeLessThanOrEqual(Math.ceil(quota));
            }
        }
    });

    it("never awards a remainder seat below an unawarded remainder", () => {
        const votes = [34_000, 28_000, 21_000, 17_000];
        const result = largestRemainder(votes, 10);
        const extras = result.allocation.map((value, index) => value - (result.bases[index] ?? 0));
        for (let i = 0; i < votes.length; i += 1) {
            for (let j = 0; j < votes.length; j += 1) {
                if ((extras[i] ?? 0) > 0 && (extras[j] ?? 0) === 0) {
                    expect((result.remainders[i] ?? 0) >= (result.remainders[j] ?? 0)).toBe(true);
                }
            }
        }
    });

    it("yields well-formed frames and terminates", () => {
        const generator = hamilton.run(hamilton.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(frames);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(hamilton.pseudocode?.length ?? 0);
            expect(Array.isArray(frame.meta.allocation)).toBe(true);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("is deterministic for the same input", () => {
        const first = [...hamilton.run(hamilton.defaultInput)];
        const second = [...hamilton.run(hamilton.defaultInput)];
        expect(second).toEqual(first);
    });
});
