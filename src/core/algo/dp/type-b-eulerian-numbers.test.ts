/**
 * type-b-eulerian-numbers.test.ts - Descent-count oracle over signed
 * permutations, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./type-b-eulerian-numbers";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Every signed permutation of 1..n, generated independently of the module. */
function signedPermutations(n: number): number[][] {
    const out: number[][] = [];
    const withSigns = (base: number[], index: number, current: number[]): void => {
        if (index === base.length) {
            out.push([...current]);
            return;
        }
        const value = base[index] as number;
        current.push(value);
        withSigns(base, index + 1, current);
        current.pop();
        current.push(-value);
        withSigns(base, index + 1, current);
        current.pop();
    };
    const permute = (chosen: number[], remaining: number[]): void => {
        if (remaining.length === 0) {
            withSigns(chosen, 0, []);
            return;
        }
        for (let i = 0; i < remaining.length; i += 1) {
            const next = remaining[i] as number;
            permute(
                [...chosen, next],
                remaining.filter((_, index) => index !== i),
            );
        }
    };
    permute([], Array.from({ length: n }, (_, index) => index + 1));
    return out;
}

/** Descents with the type B convention that the sequence starts at 0. */
function descentCount(word: number[]): number {
    let count = 0;
    let previous = 0;
    for (const value of word) {
        if (previous > value) count += 1;
        previous = value;
    }
    return count;
}

function oracleRow(n: number): number[] {
    const row = new Array<number>(n + 1).fill(0);
    for (const word of signedPermutations(n)) {
        const k = descentCount(word);
        row[k] = (row[k] ?? 0) + 1;
    }
    return row;
}

describe("Type B Eulerian numbers", () => {
    it("matches the signed-permutation descent oracle", () => {
        for (let n = 1; n <= 4; n += 1) {
            const frames = collect({ n });
            const final = frames[frames.length - 1];
            expect(final?.meta["row"]).toEqual(oracleRow(n));
        }
    });

    it("sums each row to 2^n * n! and stays symmetric", () => {
        for (let n = 1; n <= 5; n += 1) {
            const row = collect({ n }).at(-1)?.meta["row"] as number[];
            const factorial = Array.from({ length: n }, (_, i) => i + 1).reduce(
                (product, value) => product * value,
                1,
            );
            expect(row.reduce((sum, value) => sum + value, 0)).toBe(2 ** n * factorial);
            expect(row).toEqual([...row].reverse());
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(first));
    });
});
