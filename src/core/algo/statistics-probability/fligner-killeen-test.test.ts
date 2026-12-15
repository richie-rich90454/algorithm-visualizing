/**
 * fligner-killeen.test.ts - Independent ranking, chi-square tail, frames, determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { chiSquareUpper, flignerKilleen, median, normalInv } from "./fligner-killeen-test";
import type { VisualFrame } from "@/types";

function referenceMedian(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Average ranks computed by sorting tagged values, independent of the module. */
function referenceRanks(values: number[]): number[] {
    const tagged = values.map((value, index) => ({ value, index }));
    tagged.sort((a, b) => a.value - b.value);
    const ranks = new Array<number>(values.length).fill(0);
    let i = 0;
    while (i < tagged.length) {
        let j = i;
        while (j + 1 < tagged.length && Math.abs(tagged[j + 1]!.value - tagged[i]!.value) < 1e-12) {
            j += 1;
        }
        const average = (i + j + 2) / 2;
        for (let k = i; k <= j; k += 1) {
            ranks[tagged[k]!.index] = average;
        }
        i = j + 1;
    }
    return ranks;
}

/** Direct formula for the Fligner-Killeen statistic. */
function referenceStatistic(groups: number[][]): number {
    const medians = groups.map(referenceMedian);
    const flat: Array<{ value: number; group: number }> = [];
    groups.forEach((group, gi) => group.forEach((value) => flat.push({ value, group: gi })));
    const deviations = flat.map((entry) => Math.abs(entry.value - (medians[entry.group] ?? 0)));
    const ranks = referenceRanks(deviations);
    const n = flat.length;
    const scores = ranks.map((rank) => normalInv((rank - 0.5) / n));
    const overall = scores.reduce((sum, value) => sum + value, 0) / n;
    let between = 0;
    groups.forEach((group, gi) => {
        const members = flat
            .map((entry, index) => ({ entry, index }))
            .filter((pair) => pair.entry.group === gi);
        const mean = members.reduce((sum, pair) => sum + scores[pair.index]!, 0) / members.length;
        between += group.length * (mean - overall) ** 2;
    });
    const total = scores.reduce((sum, value) => sum + (value - overall) ** 2, 0);
    return ((n - 1) * between) / total;
}

function checkFrames(frames: VisualFrame[], observations: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(observations * 5);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Fligner-Killeen test", () => {
    it("inverts the normal CDF accurately", () => {
        expect(normalInv(0.5)).toBeCloseTo(0, 7);
        expect(normalInv(0.975)).toBeCloseTo(1.959963985, 6);
        expect(normalInv(0.025)).toBeCloseTo(-1.959963985, 6);
        expect(normalInv(0.9)).toBeCloseTo(1.281551566, 6);
    });

    it("matches the closed-form chi-square tail for two degrees of freedom", () => {
        for (const x of [0.5, 1, 2, 5, 9]) {
            expect(chiSquareUpper(2, x)).toBeCloseTo(Math.exp(-x / 2), 10);
        }
        expect(chiSquareUpper(1, 0)).toBe(1);
    });

    it("agrees with an independent ranking and statistic", () => {
        const groups = [
            [1.1, 1.9, 2.2, 2.8, 3.1],
            [0.5, 1.5, 2.5, 3.5, 4.0],
            [1.0, 2.0, 2.2, 2.4, 3.0],
        ];
        const result = flignerKilleen(groups);
        expect(result.statistic).toBeCloseTo(referenceStatistic(groups), 10);
        expect(result.df).toBe(2);
        expect(result.pValue).toBeCloseTo(Math.exp(-result.statistic / 2), 10);
        expect(result.pValue).toBeGreaterThanOrEqual(0);
        expect(result.pValue).toBeLessThanOrEqual(1);
        expect(result.medians).toEqual(groups.map(referenceMedian));
        expect(median([3, 1, 2])).toBe(2);
    });

    it("emits well-formed frames that cover every pseudocode line and terminate", () => {
        const input = mod.defaultInput as { groups: number[][] };
        const frames = [...mod.run(input)];
        const observations = input.groups.reduce((sum, group) => sum + group.length, 0);
        checkFrames(frames, observations);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
            expect(lines.has(i)).toBe(true);
        }
        const first = frames.map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
