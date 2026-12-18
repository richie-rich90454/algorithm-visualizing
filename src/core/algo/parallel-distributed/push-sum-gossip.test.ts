/**
 * push-sum-gossip.test.ts - Independent push-sum reference, conservation, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./push-sum-gossip";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], nodes: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(nodes);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent push-sum on a directed ring. */
function reference(values: number[], rounds: number): number[][] {
    const n = values.length;
    let weights = new Array<number>(n).fill(1);
    let sums = [...values];
    const history: number[][] = [];
    for (let round = 0; round < rounds; round += 1) {
        const nextWeights = weights.map((w) => w / 2);
        const nextSums = sums.map((s) => s / 2);
        for (let i = 0; i < n; i += 1) {
            const target = (i + 1) % n;
            nextWeights[target] = (nextWeights[target] ?? 0) + (weights[i] ?? 0) / 2;
            nextSums[target] = (nextSums[target] ?? 0) + (sums[i] ?? 0) / 2;
        }
        weights = nextWeights;
        sums = nextSums;
        history.push(sums.map((s, i) => s / (weights[i] ?? 1)));
    }
    return history;
}

describe("Push-Sum Gossip", () => {
    it("matches an independent ring simulation round by round", () => {
        const values = [10, 20, 30, 40];
        const rounds = 12;
        const frames = [...mod.run({ values, rounds })];
        checkFrames(frames, values.length);
        // early frames must snapshot the state at that time, not the final estimates
        expect(frames[0]?.meta["estimates"]).toEqual(values);
        const expected = reference(values, rounds);
        for (let round = 0; round < rounds; round += 1) {
            const frame = frames[4 * round + 5];
            const estimates = frame?.meta["estimates"] as number[];
            estimates.forEach((value, i) => expect(value).toBeCloseTo(expected[round]![i]!, 10));
        }
    });

    it("conserves total sum and total weight in every frame", () => {
        const values = [4, 7, 1, 9, 3];
        const frames = [...mod.run({ values, rounds: 15 })];
        checkFrames(frames, values.length);
        const totalSum = values.reduce((a, b) => a + b, 0);
        for (const frame of frames) {
            expect((frame.meta["weights"] as number[]).reduce((a, b) => a + b, 0)).toBeCloseTo(
                values.length,
                10,
            );
            expect((frame.meta["sums"] as number[]).reduce((a, b) => a + b, 0)).toBeCloseTo(
                totalSum,
                10,
            );
        }
    });

    it("shrinks the error toward the true average", () => {
        const frames = [...mod.run({ values: [10, 20, 30, 40], rounds: 30 })];
        const first = Number(frames[0]?.meta["error"]);
        const last = Number(frames[frames.length - 1]?.meta["error"]);
        expect(last).toBeLessThan(first);
        expect(last).toBeLessThan(1);
        const finalEstimates = frames[frames.length - 1]?.meta["estimates"] as number[];
        const average = Number(frames[frames.length - 1]?.meta["average"]);
        for (const estimate of finalEstimates) expect(estimate).toBeCloseTo(average, 2);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(4 * 10 + 4);
        expect(generator.next().done).toBe(true);
    });
});
