/**
 * two-stacks-in-series-sortable.test.ts – Compares the machine search with an
 * independent exhaustive oracle that makes no pruning assumptions.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./two-stacks-in-series-sortable";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(typeof frame.description).toBe("string");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.meta).toBeDefined();
    });
}

function checkEveryLineReferenced(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

function multiset(values: number[]): number[] {
    return [...values].sort((a, b) => a - b);
}

/** Independent oracle: plain depth-first search over every legal operation. */
function oracleSortable(values: number[]): boolean {
    const n = values.length;
    const target = [...values].sort((a, b) => a - b);
    const seen = new Set<string>();
    const dfs = (i: number, s1: number[], s2: number[], k: number): boolean => {
        if (k === n) return i === n && s1.length === 0 && s2.length === 0;
        const key = `${i}|${s1.join(",")}|${s2.join(",")}|${k}`;
        if (seen.has(key)) return false;
        seen.add(key);
        if (s2.length > 0 && s2[s2.length - 1] === target[k]) {
            const next = [...s2];
            next.pop();
            if (dfs(i, s1, next, k + 1)) return true;
        }
        if (s1.length > 0) {
            const next1 = [...s1];
            const value = next1.pop() as number;
            if (dfs(i, next1, [...s2, value], k)) return true;
        }
        if (i < n) {
            if (dfs(i + 1, [...s1, values[i] as number], s2, k)) return true;
        }
        return false;
    };
    return dfs(0, [], [], 0);
}

function permutations(values: number[]): number[][] {
    if (values.length <= 1) return [values];
    const result: number[][] = [];
    values.forEach((value, index) => {
        const rest = [...values.slice(0, index), ...values.slice(index + 1)];
        for (const tail of permutations(rest)) result.push([value, ...tail]);
    });
    return result;
}

describe("Two Stacks in Series Sortable Permutations", () => {
    it("exposes the documented frame shape on the default input", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
    });

    it("agrees with the exhaustive oracle on every permutation of four values", () => {
        for (const values of permutations([0, 1, 2, 3])) {
            const frames = collect(values);
            checkShape(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const expectedSortable = oracleSortable(values);
            expect(last.meta["sortable"]).toBe(expectedSortable);
            if (expectedSortable) {
                expect(last.entities.map((entity) => entity.value as number)).toEqual(
                    multiset(values),
                );
            }
        }
    });

    it("agrees with the oracle on five-value cases", () => {
        const cases: number[][] = [
            [0, 1, 2, 3, 4],
            [4, 3, 2, 1, 0],
            [1, 3, 0, 4, 2],
            [2, 4, 1, 3, 0],
            [3, 0, 4, 1, 2],
            [4, 0, 3, 1, 2],
        ];
        for (const values of cases) {
            const frames = collect(values);
            checkShape(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["sortable"]).toBe(oracleSortable(values));
        }
    });

    it("preserves the multiset at every frame and never mutates the input", () => {
        const values = [3, 1, 4, 2];
        const copy = [...values];
        const frames = collect(values);
        for (const frame of frames) {
            expect(multiset(frame.entities.map((entity) => entity.value as number))).toEqual(
                multiset(values),
            );
        }
        expect(values).toEqual(copy);
    });

    it("is deterministic across two runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
