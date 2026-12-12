/**
 * page-table-walk.test.ts - Independent address-split and translation oracle,
 * field reconstruction, fault cases, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./page-table-walk";
import type { VisualFrame } from "@/types";

interface Input {
    address: number;
    offsetBits: number;
    l1Bits: number;
    l2Bits: number;
    l1Table: number[];
    l2Tables: number[][];
}

function oracle(input: Input): { offset: number; l2: number; l1: number; frame: number; physical: number } {
    const offset = input.address & ((1 << input.offsetBits) - 1);
    const l2 = (input.address >>> input.offsetBits) & ((1 << input.l2Bits) - 1);
    const l1 = (input.address >>> (input.offsetBits + input.l2Bits)) & ((1 << input.l1Bits) - 1);
    const table = input.l1Table[l1] ?? -1;
    const frame = table >= 0 ? (input.l2Tables[table]?.[l2] ?? -1) : -1;
    const physical = frame >= 0 ? ((frame << input.offsetBits) | offset) >>> 0 : -1;
    return { offset, l2, l1, frame, physical };
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], input: Input, allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 ** input.l1Bits + 2 ** input.l2Bits);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

describe("Two-Level Page Table Walk", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent translation oracle", () => {
        const frames = collect(input);
        checkFrames(frames, input, true);
        const last = frames.at(-1)!;
        const expected = oracle(input);
        expect(last.meta["offset"]).toBe(expected.offset);
        expect(last.meta["l2Index"]).toBe(expected.l2);
        expect(last.meta["l1Index"]).toBe(expected.l1);
        expect(last.meta["frame"]).toBe(expected.frame);
        expect(last.meta["physical"]).toBe(expected.physical);
        expect(last.meta["valid"]).toBe(true);
    });

    it("reconstructs the address from its three fields", () => {
        const last = collect(input).at(-1)!;
        const l1 = last.meta["l1Index"] as number;
        const l2 = last.meta["l2Index"] as number;
        const offset = last.meta["offset"] as number;
        const rebuilt = l1 * 2 ** (input.offsetBits + input.l2Bits) + l2 * 2 ** input.offsetBits + offset;
        expect(rebuilt).toBe(input.address);
    });

    it("faults at the first level when the entry is absent", () => {
        const faulting: Input = { ...input, l1Table: input.l1Table.map(() => -1) };
        const last = collect(faulting).at(-1)!;
        expect(last.meta["l2Table"]).toBe(-1);
        expect(last.meta["frame"]).toBe(-1);
        expect(last.meta["physical"]).toBe(-1);
        expect(last.meta["valid"]).toBe(false);
    });

    it("faults at the second level when the frame is absent", () => {
        const faulting: Input = {
            ...input,
            l2Tables: input.l2Tables.map((table) => table.map(() => -1)),
        };
        const last = collect(faulting).at(-1)!;
        expect(last.meta["l2Table"]).toBeGreaterThanOrEqual(0);
        expect(last.meta["frame"]).toBe(-1);
        expect(last.meta["valid"]).toBe(false);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
