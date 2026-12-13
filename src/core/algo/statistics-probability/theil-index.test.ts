/**
 * theil-index.test.ts - Direct formula and decomposition oracle, frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./theil-index";
import type { VisualFrame } from "@/types";

function reference(incomes: number[], groups: number[]): { theil: number; between: number; within: number } {
    const n = incomes.length;
    const total = incomes.reduce((a, b) => a + b, 0);
    const mean = total / n;
    const theil = incomes.reduce((acc, x) => acc + (x / total) * Math.log(x / mean), 0);
    const labels = [...new Set(groups)].sort((a, b) => a - b);
    let between = 0;
    let within = 0;
    for (const g of labels) {
        const members = incomes.filter((_x, i) => groups[i] === g);
        const sum = members.reduce((a, b) => a + b, 0);
        const groupMean = sum / members.length;
        const share = sum / total;
        between += share * Math.log(groupMean / mean);
        const groupTheil = members.reduce((acc, x) => acc + (x / sum) * Math.log(x / groupMean), 0);
        within += share * groupTheil;
    }
    return { theil, between, within };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Theil Index Decomposition", () => {
    it("matches the direct entropy formula and its decomposition", () => {
        for (const input of [
            { incomes: [10, 20, 20, 40, 60, 90], groups: [0, 0, 0, 1, 1, 1] },
            { incomes: [5, 5, 5, 5], groups: [0, 0, 1, 1] },
            { incomes: [1, 2, 3, 4, 5, 6, 7, 8], groups: [0, 0, 0, 0, 1, 1, 1, 1] },
            { incomes: [100, 1, 10], groups: [2, 2, 0] },
        ]) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const ref = reference(input.incomes, input.groups);
            expect(Number(final?.["theil"])).toBeCloseTo(ref.theil, 10);
            expect(Number(final?.["between"])).toBeCloseTo(ref.between, 10);
            expect(Number(final?.["within"])).toBeCloseTo(ref.within, 10);
        }
    });

    it("reports the between term as zero for a single group", () => {
        const frames = [...mod.run({ incomes: [3, 9, 27], groups: [4, 4, 4] })];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["between"])).toBeCloseTo(0, 10);
        expect(Number(final?.["within"])).toBeCloseTo(Number(final?.["theil"]), 10);
    });

    it("accumulates the running total exactly", () => {
        const input = mod.defaultInput as { incomes: number[]; groups: number[] };
        const frames = [...mod.run(input)];
        const total = input.incomes.reduce((a, b) => a + b, 0);
        const mean = total / input.incomes.length;
        let expected = 0;
        const running = frames.filter((frame) => frame.codeLineNumber === 2).map((frame) => Number(frame.meta["theil"]));
        input.incomes.forEach((x, i) => {
            expected += (x / total) * Math.log(x / mean);
            expect(running[i]).toBeCloseTo(expected, 10);
        });
        expect(running[running.length - 1]).toBeCloseTo(Number(frames[frames.length - 1]?.meta["theil"]), 10);
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        checkFrames([...generator]);
        expect(generator.next().done).toBe(true);
    });
});
