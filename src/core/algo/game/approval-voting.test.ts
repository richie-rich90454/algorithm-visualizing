/**
 * approval-voting.test.ts - Brute-force tally, argmax winners, tie handling,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./approval-voting";
import type { VisualFrame } from "@/types";

const CANDIDATES = ["Alice", "Bob", "Carol", "Dana"];
const BALLOTS = [
    [0, 1],
    [1, 2],
    [0, 2],
    [0, 1, 2],
    [2, 3],
];

function bruteCounts(ballots: number[][], candidateCount: number): number[] {
    const counts = Array.from({ length: candidateCount }, () => 0);
    for (const ballot of ballots) {
        for (const candidate of ballot) counts[candidate]! += 1;
    }
    return counts;
}

function checkFrames(frames: VisualFrame[], voters: number, candidates: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe((voters + 1) * candidates);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const counts = frame.meta["counts"] as number[];
        expect(counts).toHaveLength(candidates);
    });
}

describe("Approval voting", () => {
    it("matches a brute-force tally and reports the argmax winners", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, BALLOTS.length, CANDIDATES.length);
        const expected = bruteCounts(BALLOTS, CANDIDATES.length);
        const final = frames[frames.length - 1]!.meta;
        expect(final["counts"]).toEqual(expected);
        const max = Math.max(...expected);
        const winners = expected.reduce<number[]>((out, count, index) => {
            if (count === max) out.push(index);
            return out;
        }, []);
        expect(final["winners"]).toEqual(winners);
        expect(final["winners"]).toEqual([2]);
    });

    it("conserves the total number of approvals", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const total = BALLOTS.reduce((sum, ballot) => sum + ballot.length, 0);
        for (const frame of frames) {
            const counts = frame.meta["counts"] as number[];
            expect(counts.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(total);
        }
        expect(frames[frames.length - 1]!.meta["counts"]).toEqual(bruteCounts(BALLOTS, 4));
        expect(
            (frames[frames.length - 1]!.meta["counts"] as number[]).reduce((a, b) => a + b, 0),
        ).toBe(total);
    });

    it("reports ties when two candidates share the maximum", () => {
        const ballots = [[0, 1], [0, 1], [0], [1]];
        const frames = [...mod.run({ candidates: ["X", "Y"], ballots })];
        const final = frames[frames.length - 1]!.meta;
        expect(final["counts"]).toEqual([3, 3]);
        expect(final["winners"]).toEqual([0, 1]);
        expect(final["tied"]).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
