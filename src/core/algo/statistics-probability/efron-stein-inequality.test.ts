/**
 * efron-stein-inequality.test.ts - Independent brute-force variance oracle,
 * tightness, frame shape, coverage, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./efron-stein-inequality";
import type { VisualFrame } from "@/types";

function oracle(n: number, interaction: boolean): { variance: number; bound: number; terms: number[] } {
    const total = 2 ** n;
    const values: number[] = [];
    for (let assignment = 0; assignment < total; assignment += 1) {
        const bits: number[] = [];
        for (let i = 0; i < n; i += 1) {
            bits.push((assignment >> i) & 1);
        }
        let value = bits.reduce((sum, bit) => sum + bit, 0);
        if (interaction) {
            value += (bits[0] ?? 0) * (bits[1] ?? 0);
        }
        values.push(value);
    }
    const mean = values.reduce((sum, value) => sum + value, 0) / total;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / total;
    const terms: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const groups = new Map<number, number[]>();
        for (let assignment = 0; assignment < total; assignment += 1) {
            const key = assignment & ~(1 << i);
            const list = groups.get(key) ?? [];
            list.push(values[assignment] ?? 0);
            groups.set(key, list);
        }
        let term = 0;
        for (const members of groups.values()) {
            const average = members.reduce((sum, value) => sum + value, 0) / members.length;
            for (const value of members) {
                term += (value - average) ** 2;
            }
        }
        terms.push(term / total);
    }
    return { variance, bound: terms.reduce((sum, value) => sum + value, 0), terms };
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Efron-Stein Inequality", () => {
    it("matches an independent brute-force variance computation", () => {
        const input = mod.defaultInput as { n: number; interaction: boolean };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const expected = oracle(input.n, input.interaction);
        expect(Number(final?.meta["variance"])).toBeCloseTo(expected.variance, 5);
        expect(Number(final?.meta["bound"])).toBeCloseTo(expected.bound, 5);
        (final?.meta["terms"] as number[]).forEach((term, i) => {
            expect(term).toBeCloseTo(expected.terms[i] ?? 0, 5);
        });
        expect(expected.bound).toBeGreaterThanOrEqual(expected.variance - 1e-12);
        expect(expected.bound).toBeGreaterThan(expected.variance + 1e-6);
    });

    it("is tight for additive functions", () => {
        const frames = [...mod.run({ n: 4, interaction: false })];
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["bound"])).toBeCloseTo(Number(final?.meta["variance"]), 9);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
