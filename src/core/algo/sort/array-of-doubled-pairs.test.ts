/**
 * array-of-doubled-pairs.test.ts – Companion test for Array of Doubled Pairs.
 *
 * The oracle tries every possible pairing by backtracking: take one element,
 * try it with every element that is its double or its half, and recurse. The
 * module's greedy answer must match on every case.
 */

import { describe, expect, it } from "vitest";
import mod from "./array-of-doubled-pairs";

function canPair(values: number[]): boolean {
    if (values.length === 0) return true;
    const first = values[0] as number;
    for (let index = 1; index < values.length; index += 1) {
        const second = values[index] as number;
        if (second === 2 * first || first === 2 * second) {
            const rest = values.filter((_, position) => position !== 0 && position !== index);
            if (canPair(rest)) return true;
        }
    }
    return false;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("Array of Doubled Pairs", () => {
    const CASES: number[][] = [
        [0, 0, 4, -2, 2, -4],
        [],
        [0],
        [0, 0],
        [0, 0, 0, 0],
        [2, 1],
        [1, 2, 4, 8],
        [1, 1, 2, 2],
        [3, 1, 3, 6],
        [-2, -4, 4, 2],
        [1, 2, 2, 4],
        [2, 4, 1],
        [1, 2, 3, 6],
    ];

    it("agrees with the exhaustive pairing oracle", () => {
        for (const values of CASES) {
            const frames = collect(values);
            const last = frames[frames.length - 1];
            expect(last?.meta.possible, JSON.stringify(values)).toBe(canPair(values));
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
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^pair--?\d+$/);
                expect(entity.type).toBe("bar");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty and single-element inputs", () => {
        const inputs: unknown[] = [[], [5], [-1], [0]];
        for (const input of inputs) {
            let frames = 0;
            for (const frame of mod.run(input)) {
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
