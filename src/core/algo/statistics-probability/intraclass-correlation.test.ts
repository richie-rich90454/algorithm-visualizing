/**
 * intraclass-correlation.test.ts - Independent ANOVA oracle, variance identity, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./intraclass-correlation";
import type { VisualFrame } from "@/types";

function reference(ratings: number[][]): { SSB: number; SSW: number; MSB: number; MSW: number; icc: number } {
    const n = ratings.length;
    const k = ratings[0]?.length ?? 0;
    const flat = ratings.flat();
    const grand = flat.reduce((a, b) => a + b, 0) / flat.length;
    const rowMeans = ratings.map((row) => row.reduce((a, b) => a + b, 0) / row.length);
    const SSB = ratings.reduce((acc, _row, r) => acc + k * ((rowMeans[r] ?? 0) - grand) ** 2, 0);
    const SSW = ratings.reduce(
        (acc, row, r) => acc + row.reduce((inner, value) => inner + (value - (rowMeans[r] ?? 0)) ** 2, 0),
        0,
    );
    const MSB = SSB / (n - 1);
    const MSW = SSW / (n * (k - 1));
    return { SSB, SSW, MSB, MSW, icc: (MSB - MSW) / (MSB + (k - 1) * MSW) };
}

function checkFrames(frames: VisualFrame[], rows: number, columns: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * (columns + 1));
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Intraclass Correlation ICC(1,1)", () => {
    it("matches an independent one-way ANOVA", () => {
        const input = mod.defaultInput as { ratings: number[][] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.ratings.length, input.ratings[0]?.length ?? 0);
        const meta = frames[frames.length - 1]!.meta;
        const expected = reference(input.ratings);
        expect(Number(meta["SSB"])).toBeCloseTo(expected.SSB, 10);
        expect(Number(meta["SSW"])).toBeCloseTo(expected.SSW, 10);
        expect(Number(meta["MSB"])).toBeCloseTo(expected.MSB, 10);
        expect(Number(meta["MSW"])).toBeCloseTo(expected.MSW, 10);
        expect(Number(meta["icc"])).toBeCloseTo(expected.icc, 10);
    });

    it("satisfies the sum-of-squares identity", () => {
        const ratings = [[5, 4, 6], [2, 3, 1], [9, 8, 9], [4, 6, 5]];
        const frames = [...mod.run({ ratings })];
        const meta = frames[frames.length - 1]!.meta;
        const flat = ratings.flat();
        const grand = flat.reduce((a, b) => a + b, 0) / flat.length;
        const total = flat.reduce((acc, value) => acc + (value - grand) ** 2, 0);
        expect(Number(meta["SSB"]) + Number(meta["SSW"])).toBeCloseTo(total, 9);
        expect(Number(meta["icc"])).toBeLessThanOrEqual(1 + 1e-12);
    });

    it("equals one for perfectly reliable measurements", () => {
        const frames = [...mod.run({ ratings: [[1, 1], [2, 2], [3, 3], [4, 4]] })];
        expect(Number(frames[frames.length - 1]!.meta["icc"])).toBeCloseTo(1, 12);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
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
