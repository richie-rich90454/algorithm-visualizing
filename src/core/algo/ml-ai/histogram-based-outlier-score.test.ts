/**
 * histogram-based-outlier-score.test.ts - Independent density oracle, frame
 * shape, coverage, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./histogram-based-outlier-score";
import type { VisualFrame } from "@/types";

/** Direct recomputation of the HBOS negative log-density scores. */
function oracleScores(data: number[][], bins: number): number[] {
    const width = data.reduce((max, row) => Math.max(max, row.length), 0);
    const scores = new Array<number>(data.length).fill(0);
    for (let f = 0; f < width; f += 1) {
        const column = data.map((row) => row[f] ?? 0);
        const min = Math.min(...column);
        const max = Math.max(...column);
        const binWidth = max > min ? (max - min) / bins : 1;
        const counts = new Array<number>(bins).fill(0);
        for (const value of column) {
            const index = Math.max(0, Math.min(bins - 1, Math.floor((value - min) / binWidth)));
            counts[index] = (counts[index] ?? 0) + 1;
        }
        column.forEach((value, i) => {
            const index = Math.max(0, Math.min(bins - 1, Math.floor((value - min) / binWidth)));
            const density = Math.max((counts[index] ?? 0) / (column.length * binWidth), 1e-12);
            scores[i] = (scores[i] ?? 0) - Math.log(density);
        });
    }
    return scores;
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

describe("Histogram-Based Outlier Score", () => {
    it("matches an independent density computation", () => {
        const input = mod.defaultInput as { data: number[][]; bins: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const scores = final?.meta["scores"] as number[];
        const expected = oracleScores(input.data, input.bins);
        expected.forEach((value, i) => {
            expect(scores[i]).toBeCloseTo(value, 4);
        });
    });

    it("ranks the planted outlier first and sorts by score", () => {
        const input = mod.defaultInput as { data: number[][] };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const ranking = final?.meta["ranking"] as number[];
        const scores = final?.meta["scores"] as number[];
        expect(ranking[0]).toBe(input.data.length - 1);
        for (let i = 1; i < ranking.length; i += 1) {
            const previous = scores[ranking[i - 1] ?? 0] ?? 0;
            const current = scores[ranking[i] ?? 0] ?? 0;
            expect(previous).toBeGreaterThanOrEqual(current);
        }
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
