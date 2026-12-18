/**
 * sequential-probability-ratio-test.test.ts - Reference trajectory and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./sequential-probability-ratio-test";
import type { VisualFrame } from "@/types";

interface Input {
    observations: number[];
    p0: number;
    p1: number;
    alpha: number;
    beta: number;
}

function reference(input: Input) {
    const logA = Math.log((1 - input.beta) / input.alpha);
    const logB = Math.log(input.beta / (1 - input.alpha));
    const incSuccess = Math.log(input.p1 / input.p0);
    const incFailure = Math.log((1 - input.p1) / (1 - input.p0));
    const trajectory = [0];
    let ratio = 0;
    let decision = "continue";
    let steps = 0;
    for (const raw of input.observations) {
        ratio += raw > 0.5 ? incSuccess : incFailure;
        trajectory.push(ratio);
        steps += 1;
        if (ratio >= logA) {
            decision = "accept H1";
            break;
        }
        if (ratio <= logB) {
            decision = "accept H0";
            break;
        }
    }
    return { logA, logB, incSuccess, incFailure, trajectory, decision, steps, finalRatio: ratio };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.edges).toEqual([]);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Sequential probability ratio test", () => {
    const input = mod.defaultInput as Input;

    it("reproduces the log-likelihood trajectory and decision", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["logA"] as number).toBeCloseTo(expected.logA, 12);
        expect(meta?.["logB"] as number).toBeCloseTo(expected.logB, 12);
        expect(meta?.["incSuccess"] as number).toBeCloseTo(expected.incSuccess, 12);
        expect(meta?.["incFailure"] as number).toBeCloseTo(expected.incFailure, 12);
        expect(meta?.["decision"]).toBe(expected.decision);
        expect(meta?.["steps"]).toBe(expected.steps);
        expect(meta?.["finalRatio"] as number).toBeCloseTo(expected.finalRatio, 12);
        const trajectory = meta?.["trajectory"] as number[];
        expect(trajectory.length).toBe(expected.trajectory.length);
        trajectory.forEach((value, i) =>
            expect(value).toBeCloseTo(expected.trajectory[i] ?? 0, 12),
        );
    });

    it("has the upper boundary above the lower one", () => {
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["logA"] as number).toBeGreaterThan(meta?.["logB"] as number);
    });

    it("stops early on strongly one-sided evidence", () => {
        const ones = [
            ...mod.run({
                observations: Array.from({ length: 10 }, () => 1),
                p0: 0.5,
                p1: 0.8,
                alpha: 0.05,
                beta: 0.1,
            }),
        ];
        const onesMeta = ones[ones.length - 1]?.meta;
        expect(onesMeta?.["decision"]).toBe("accept H1");
        expect(onesMeta?.["steps"] as number).toBeLessThan(10);

        const zeros = [
            ...mod.run({
                observations: Array.from({ length: 10 }, () => 0),
                p0: 0.5,
                p1: 0.8,
                alpha: 0.05,
                beta: 0.1,
            }),
        ];
        const zerosMeta = zeros[zeros.length - 1]?.meta;
        expect(zerosMeta?.["decision"]).toBe("accept H0");
        expect(zerosMeta?.["steps"] as number).toBeLessThan(10);
    });

    it("keeps sampling when the ratio stays between the boundaries", () => {
        const observations = [1, 0, 1, 0, 1, 0];
        const frames = [...mod.run({ observations, p0: 0.5, p1: 0.52, alpha: 0.05, beta: 0.1 })];
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["decision"]).toBe("continue");
        expect(meta?.["steps"]).toBe(observations.length);
        expect((meta?.["trajectory"] as number[]).length).toBe(observations.length + 1);
    });

    it("is deterministic", () => {
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
