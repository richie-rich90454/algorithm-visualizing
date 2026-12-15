/**
 * goulds-sequence.test.ts – Pascal parity and popcount oracles.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import gould from "./goulds-sequence";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

/** Independent oracle: count odd entries in each Pascal row, keeping only parity. */
function pascalOracle(limit: number): number[] {
    const result: number[] = [];
    let row = [1];
    for (let n = 0; n <= limit; n += 1) {
        result.push(row.reduce((sum, entry) => sum + (entry % 2), 0));
        const next = [1];
        for (let i = 0; i < row.length - 1; i += 1) {
            next.push(((row[i] ?? 0) + (row[i + 1] ?? 0)) % 2);
        }
        next.push(1);
        row = next;
    }
    return result;
}

/** Second oracle straight from the popcount formula. */
function popcountOracle(limit: number): number[] {
    const result: number[] = [];
    for (let n = 0; n <= limit; n += 1) {
        const ones = n.toString(2).split("").filter((bit) => bit === "1").length;
        result.push(2 ** ones);
    }
    return result;
}

describe("GouldsSequence", () => {
    it("matches both independent oracles", () => {
        for (const n of [0, 1, 7, 15, 30]) {
            const frames = collect(gould.run({ n }));
            const values = frames[frames.length - 1]?.meta["values"];
            expect(values).toEqual(pascalOracle(n));
            expect(values).toEqual(popcountOracle(n));
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(gould.run(gould.defaultInput));
        const lineCount = gould.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(frame.meta["values"]).toBeDefined();
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(gould.run(gould.defaultInput));
        const second = collect(gould.run(gould.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
