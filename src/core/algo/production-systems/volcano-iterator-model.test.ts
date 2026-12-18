/** volcano-iterator-model.test.ts - Brute-force output, pull bounds, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { executeVolcano } from "./volcano-iterator-model";
import type { VisualFrame } from "@/types";

const rows = [[3], [8], [1], [12], [5], [10], [7], [9], [18], [2]];

function reference(input: number[][], divisor: number, factor: number, limit: number): number[][] {
    return input
        .filter((row) => (row[0] ?? 0) % divisor === 0)
        .slice(0, limit)
        .map((row) => row.map((value) => value * factor));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities).toHaveLength(4);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toHaveLength(3);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("volcano-iterator");
    });
}

describe("Volcano iterator model", () => {
    it("matches a brute-force pipeline for many configurations", () => {
        for (const divisor of [1, 2, 3, 5]) {
            for (const factor of [1, 10, -2]) {
                for (const limit of [0, 1, 2, 4, 20]) {
                    const result = executeVolcano(rows, divisor, factor, limit);
                    expect(result.output).toEqual(reference(rows, divisor, factor, limit));
                    expect(result.scanPulls).toBeLessThanOrEqual(rows.length);
                }
            }
        }
    });

    it("is deterministic and stops pulling the scan once the limit is reached", () => {
        const first = executeVolcano(rows, 3, 10, 2);
        const second = executeVolcano(rows, 3, 10, 2);
        expect(first).toEqual(second);
        const matches = rows.filter((row) => (row[0] ?? 0) % 3 === 0).length;
        expect(first.output).toHaveLength(Math.min(2, matches));
        expect(first.scanPulls).toBeLessThanOrEqual(rows.length);
        const zero = executeVolcano(rows, 3, 10, 0);
        expect(zero.output).toEqual([]);
        expect(zero.scanPulls).toBe(0);
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["resultRows"]).toBe("30 | 120");
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
