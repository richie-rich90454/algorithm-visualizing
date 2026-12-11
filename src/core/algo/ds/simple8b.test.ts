/**
 * simple8b.test.ts – Operation-level tests for SIMPLE8B packing.
 *
 * The oracle decodes each 64-bit word from the reported hex string using the
 * published selector table, independently of the module's encoder.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./simple8b";

const MODES: Array<[number, number]> = [
    [240, 0],
    [120, 0],
    [60, 1],
    [30, 2],
    [20, 3],
    [15, 4],
    [12, 5],
    [10, 6],
    [8, 7],
    [7, 8],
    [6, 10],
    [5, 12],
    [4, 15],
    [3, 20],
    [2, 30],
    [1, 60],
];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function decode(words: string[]): number[] {
    const out: number[] = [];
    for (const text of words) {
        const word = BigInt(text);
        const selector = Number(word >> 60n);
        const [count, width] = MODES[selector] as [number, number];
        const payload = word & ((1n << 60n) - 1n);
        for (let i = 0; i < count; i += 1) {
            const value =
                width === 0
                    ? 0n
                    : (payload >> BigInt(i * width)) & ((1n << BigInt(width)) - 1n);
            out.push(Number(value));
        }
    }
    return out;
}

describe("SIMPLE8B integer packing", () => {
    it("emits well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("grid");
        });
    });

    it("round-trips the default sequence", () => {
        const values = (mod.defaultInput as { values: number[] }).values;
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const words = (last?.meta.words as string[]) ?? [];
        expect(words.length).toBe(2);
        expect(decode(words)).toEqual(values);
        expect(last?.meta.decoded).toEqual(values);
        expect(last?.meta.roundTrip).toBe(true);
    });

    it("uses a valid selector and layout for every word", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const words = (last?.meta.words as string[]) ?? [];
        for (const text of words) {
            const selector = Number(BigInt(text) >> 60n);
            expect(selector).toBeGreaterThanOrEqual(0);
            expect(selector).toBeLessThan(MODES.length);
            const [, width] = MODES[selector] as [number, number];
            expect(width).toBeLessThanOrEqual(60);
        }
    });

    it("handles empty, sparse, and wide values", () => {
        const cases: number[][] = [[], [0], [0, 0, 0], [2 ** 40], [0, 1, 2 ** 40, 0]];
        for (const values of cases) {
            const frames = collect({ values });
            const last = frames[frames.length - 1];
            expect(decode((last?.meta.words as string[]) ?? [])).toEqual(values);
        }
        const zeros = new Array<number>(200).fill(0);
        const frames = collect({ values: zeros });
        const last = frames[frames.length - 1];
        expect(decode((last?.meta.words as string[]) ?? [])).toEqual(zeros);
    });

    it("references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode ?? [];
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(500);
    });
});
