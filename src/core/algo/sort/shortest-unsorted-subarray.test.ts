/**
 * shortest-unsorted-subarray.test.ts – Companion test for Shortest Unsorted
 * Subarray.
 *
 * The oracle tries every subarray, sorts it, and keeps the shortest one that
 * leaves the whole array sorted. The module's linear two-pass answer must
 * match it on every case.
 */

import { describe, expect, it } from "vitest";
import mod from "./shortest-unsorted-subarray";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function isSorted(values: number[]): boolean {
    for (let i = 1; i < values.length; i += 1) {
        if ((values[i - 1] as number) > (values[i] as number)) return false;
    }
    return true;
}

function bruteForce(values: number[]): number {
    if (isSorted(values)) return 0;
    let best = values.length;
    for (let left = 0; left < values.length; left += 1) {
        for (let right = left; right < values.length; right += 1) {
            const candidate = [...values];
            const piece = candidate.slice(left, right + 1).sort((a, b) => a - b);
            candidate.splice(left, right - left + 1, ...piece);
            if (isSorted(candidate)) best = Math.min(best, right - left + 1);
        }
    }
    return best;
}

const CASES: number[][] = [
    [2, 6, 4, 8, 10, 9, 15],
    [],
    [1],
    [1, 2, 3, 4],
    [4, 3, 2, 1],
    [1, 3, 2, 2, 2],
    [2, 2, 2, 2],
    [1, 2, 4, 3, 5],
    [10, 1, 2, 3, 4],
    [1, 2, 3, 4, 0],
];

describe("Shortest Unsorted Subarray", () => {
    it("agrees with the brute-force subarray oracle", () => {
        for (const values of CASES) {
            const frames = collect(values);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(values)).toBe(bruteForce(values));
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
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^bar-\d+$/);
                expect(entity.type).toBe("bar");
                expect(typeof entity.value).toBe("number");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty, sorted, and reversed arrays", () => {
        for (const input of [[], [1, 2, 3], [3, 2, 1]]) {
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
