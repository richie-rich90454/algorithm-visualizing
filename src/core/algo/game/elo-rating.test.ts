/**
 * elo-rating.test.ts - Independent Elo reference, conservation property,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./elo-rating";
import type { VisualFrame } from "@/types";

interface Match {
    a: number;
    b: number;
    scoreA: number;
}

/** Independent transcription of the Elo update with the standard formula. */
function reference(ratings: number[], matches: Match[], k: number): number[] {
    const result = [...ratings];
    for (const match of matches) {
        const a = match.a % result.length;
        const b = match.b % result.length;
        if (a === b) {
            continue;
        }
        const chance = 1 / (1 + Math.pow(10, (result[b]! - result[a]!) / 400));
        result[a] = result[a]! + k * (match.scoreA - chance);
        result[b] = result[b]! + k * (1 - match.scoreA - (1 - chance));
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.meta["ratings"])).toBe(true);
    });
}

describe("EloRating", () => {
    it("matches an independent reference on several pools and match lists", () => {
        const cases = [
            {
                k: 32,
                ratings: [1600, 1500, 1400, 1300],
                matches: [
                    { a: 0, b: 1, scoreA: 1 },
                    { a: 2, b: 3, scoreA: 0 },
                    { a: 0, b: 2, scoreA: 0.5 },
                    { a: 1, b: 3, scoreA: 1 },
                    { a: 1, b: 2, scoreA: 0.5 },
                ],
            },
            {
                k: 16,
                ratings: [2000, 1200],
                matches: [
                    { a: 0, b: 1, scoreA: 0 },
                    { a: 1, b: 0, scoreA: 1 },
                ],
            },
            {
                k: 40,
                ratings: [1000, 1000, 1000],
                matches: [
                    { a: 0, b: 1, scoreA: 0.5 },
                    { a: 1, b: 2, scoreA: 1 },
                    { a: 2, b: 0, scoreA: 0 },
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta["ratings"] as number[];
            const expected = reference(testCase.ratings, testCase.matches, testCase.k);
            expected.forEach((value, index) => expect(final[index]).toBeCloseTo(value, 9));
        }
    });

    it("conserves the pool total and keeps expected scores complementary", () => {
        const input = mod.defaultInput as { ratings: number[]; matches: Match[]; k: number };
        const frames = [...mod.run(input)];
        const total = input.ratings.reduce((sum, rating) => sum + rating, 0);
        for (const frame of frames) {
            const ratings = frame.meta["ratings"] as number[];
            if (
                frame.codeLineNumber === 0 ||
                frame.codeLineNumber === 5 ||
                frame.codeLineNumber === 6
            ) {
                expect(ratings.reduce((sum, rating) => sum + rating, 0)).toBeCloseTo(total, 9);
            }
            const expectedA = Number(frame.meta["expectedA"]);
            const expectedB = Number(frame.meta["expectedB"]);
            if (expectedA !== 0 || expectedB !== 0) {
                expect(expectedA + expectedB).toBeCloseTo(1, 12);
            }
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
