/**
 * kendall-coefficient-of-concordance.test.ts - Independent average-rank oracle, bounds, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./kendall-coefficient-of-concordance";
import type { VisualFrame } from "@/types";

/** Average rank computed by counting, a deliberately different method from sorting. */
function bruteRanks(row: number[]): number[] {
    return row.map((value) => {
        let less = 0;
        let equal = 0;
        for (const other of row) {
            if (other < value) {
                less += 1;
            }
            if (other === value) {
                equal += 1;
            }
        }
        return less + (equal + 1) / 2;
    });
}

function reference(ratings: number[][]): { W: number; S: number; rankSums: number[]; T: number } {
    const m = ratings.length;
    const n = ratings[0]?.length ?? 0;
    const ranks = ratings.map(bruteRanks);
    const rankSums = Array.from({ length: n }, (_value, c) => ranks.reduce((acc, row) => acc + (row[c] ?? 0), 0));
    const meanRank = (m * (n + 1)) / 2;
    const S = rankSums.reduce((acc, R) => acc + (R - meanRank) ** 2, 0);
    let T = 0;
    for (const row of ranks) {
        const counts = new Map<number, number>();
        for (const rank of row) {
            counts.set(rank, (counts.get(rank) ?? 0) + 1);
        }
        for (const count of counts.values()) {
            T += count ** 3 - count;
        }
    }
    const denominator = m * m * (n ** 3 - n) - m * T;
    return { W: denominator > 0 ? (12 * S) / denominator : 0, S, rankSums, T };
}

function checkFrames(frames: VisualFrame[], rows: number, columns: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * columns);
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

describe("Kendall Coefficient of Concordance", () => {
    it("matches an independent average-rank computation", () => {
        const input = mod.defaultInput as { ratings: number[][] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.ratings.length + 1, input.ratings[0]?.length ?? 0);
        const meta = frames[frames.length - 1]!.meta;
        const expected = reference(input.ratings);
        expect(Number(meta["W"])).toBeCloseTo(expected.W, 12);
        expect(Number(meta["S"])).toBeCloseTo(expected.S, 12);
        expect(meta["rankSums"]).toEqual(expected.rankSums);
        expect(Number(meta["tieCorrection"])).toBeCloseTo(expected.T, 12);
    });

    it("equals one when every rater agrees", () => {
        const ratings = [[1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4]];
        const frames = [...mod.run({ ratings })];
        expect(Number(frames[frames.length - 1]!.meta["W"])).toBeCloseTo(1, 12);
    });

    it("stays within zero and one with ties", () => {
        for (const ratings of [
            [[1, 1, 2], [2, 1, 1]],
            [[5, 5, 5, 1], [1, 1, 1, 5], [3, 3, 3, 3]],
        ]) {
            const frames = [...mod.run({ ratings })];
            const W = Number(frames[frames.length - 1]!.meta["W"]);
            expect(W).toBeGreaterThanOrEqual(0);
            expect(W).toBeLessThanOrEqual(1);
            expect(W).toBeCloseTo(reference(ratings).W, 12);
        }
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
