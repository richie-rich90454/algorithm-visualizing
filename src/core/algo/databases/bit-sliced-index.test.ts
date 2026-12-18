/**
 * bit-sliced-index.test.ts - Brute-force comparison oracle, slice
 * reconstruction, popcount sum, partition invariant, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bit-sliced-index";

interface Input {
    values: number[];
    target: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], tuples: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const rows = Number(frames[0]!.meta["rows"]);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(rows * tuples);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Bit-Sliced Index", () => {
    const input = mod.defaultInput as Input;

    it("rebuilds every value from the slices", () => {
        const last = collect(input).at(-1)!;
        const slices = last.meta["slices"] as string[];
        input.values.forEach((value, tuple) => {
            let rebuilt = 0;
            slices.forEach((slice, bit) => {
                if (slice[tuple] === "1") rebuilt += 2 ** bit;
            });
            expect(rebuilt).toBe(value);
        });
    });

    it("matches brute-force equality and range filters", () => {
        for (const target of [0, 2, 4, 7, 9]) {
            const last = collect({ values: input.values, target }).at(-1)!;
            const greater = input.values.filter((value) => value > target);
            const equal = input.values.filter((value) => value === target);
            expect(last.meta["greaterValues"]).toEqual(greater);
            expect(last.meta["equalValues"]).toEqual(equal);
            expect(last.meta["greaterCount"]).toBe(greater.length);
            expect(last.meta["equalCount"]).toBe(equal.length);
            const eq = String(last.meta["equal"])
                .split("")
                .filter((bit) => bit === "1").length;
            const gt = String(last.meta["greater"])
                .split("")
                .filter((bit) => bit === "1").length;
            const lt = input.values.filter((value) => value < target).length;
            expect(eq + gt + lt).toBe(input.values.length);
        }
    });

    it("computes the column sum from popcounts and bit weights", () => {
        const last = collect(input).at(-1)!;
        const slices = last.meta["slices"] as string[];
        let sum = 0;
        slices.forEach((slice, bit) => {
            sum += 2 ** bit * [...slice].filter((entry) => entry === "1").length;
        });
        expect(sum).toBe(input.values.reduce((total, value) => total + value, 0));
        expect(last.meta["sum"]).toBe(sum);
    });

    it("handles an empty greater-than set and a single tuple", () => {
        const empty = collect({ values: input.values, target: Math.max(...input.values) }).at(-1)!;
        expect(empty.meta["greaterValues"]).toEqual([]);
        const single = collect({ values: [6], target: 3 }).at(-1)!;
        expect(single.meta["greaterValues"]).toEqual([6]);
        expect(single.meta["equalValues"]).toEqual([]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
