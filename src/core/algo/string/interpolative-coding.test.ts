/** Independent decoder, bit-budget check, frame shape, and determinism for interpolative coding. */
import { describe, expect, it } from "vitest";
import mod from "./interpolative-coding";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function width(range: number): number {
    let bits = 0;
    while (2 ** bits < range) bits += 1;
    return bits;
}

function decode(bitstream: string, count: number, lo: number, hi: number): number[] {
    const out = new Array<number>(count);
    let cursor = 0;
    const walk = (i: number, j: number, lower: number, upper: number): void => {
        if (i > j) return;
        const mid = (i + j) >> 1;
        const bits = width(upper - lower + 1);
        let offset = 0;
        for (let b = 0; b < bits; b += 1) offset = offset * 2 + Number(bitstream[cursor + b]);
        cursor += bits;
        const value = lower + offset;
        out[mid] = value;
        walk(i, mid - 1, lower, value);
        walk(mid + 1, j, value, upper);
    };
    walk(0, count - 1, lo, hi);
    return out;
}

function expectedBits(values: number[], lo: number, hi: number, i = 0, j = values.length - 1): number {
    if (i > j) return 0;
    const mid = (i + j) >> 1;
    const value = values[mid] as number;
    return (
        width(hi - lo + 1) +
        expectedBits(values, lo, value, i, mid - 1) +
        expectedBits(values, value, hi, mid + 1, j)
    );
}

describe("Interpolative Coding", () => {
    const cases: Array<{ values: number[]; lo: number; hi: number }> = [
        { values: [5], lo: 5, hi: 5 },
        { values: [1, 2], lo: 0, hi: 3 },
        { values: [1, 1, 1], lo: 0, hi: 4 },
        { values: [2, 3, 5, 8, 13, 21], lo: 0, hi: 30 },
        { values: [0, 100], lo: 0, hi: 100 },
        { values: [2, 3, 5, 8, 13, 21, 34], lo: 0, hi: 40 },
    ];
    for (const { values, lo, hi } of cases) {
        it(`round-trips ${JSON.stringify(values)} in [${lo}, ${hi}]`, () => {
            const frames = [...mod.run({ values, lo, hi })];
            checkFrames(frames, values.length >= 3);
            const final = frames[frames.length - 1]?.meta;
            const sorted = values.slice().sort((a, b) => a - b);
            const bitstream = final?.["bitstream"] as string;
            expect(decode(bitstream, sorted.length, lo, hi)).toEqual(sorted);
            expect(final?.["totalBits"]).toBe(expectedBits(sorted, lo, hi));
            expect(bitstream.length).toBe(expectedBits(sorted, lo, hi));
            expect(final?.["values"]).toEqual(sorted);
        });
    }

    it("uses zero bits when the range collapses to one value", () => {
        const frames = [...mod.run({ values: [7, 7, 7], lo: 7, hi: 7 })];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["bitstream"]).toBe("");
        expect(final?.["totalBits"]).toBe(0);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
