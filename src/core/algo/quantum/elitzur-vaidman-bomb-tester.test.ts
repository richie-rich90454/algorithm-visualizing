/**
 * elitzur-vaidman-bomb-tester.test.ts - Closed-form branch probabilities,
 * absent-bomb behavior, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./elitzur-vaidman-bomb-tester";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const meta = frame.meta;
        expect(
            (meta["exploded"] as number) +
                (meta["detected"] as number) +
                (meta["pending"] as number),
        ).toBeCloseTo(1, 12);
    });
}

/** Independent geometric sum for the armed bomb. */
function reference(rounds: number): { exploded: number; detected: number; pending: number } {
    let remaining = 1;
    let exploded = 0;
    let detected = 0;
    for (let r = 0; r < rounds; r += 1) {
        exploded += remaining / 2;
        detected += remaining / 4;
        remaining /= 4;
    }
    return { exploded, detected, pending: remaining };
}

describe("Elitzur-Vaidman bomb tester", () => {
    it("matches the closed-form branch probabilities", () => {
        for (const rounds of [1, 2, 3, 5]) {
            const frames = [...mod.run({ rounds, armed: true })];
            checkFrames(frames);
            const final = frames[frames.length - 1]!.meta;
            const want = reference(rounds);
            expect(final["exploded"] as number).toBeCloseTo(want.exploded, 12);
            expect(final["detected"] as number).toBeCloseTo(want.detected, 12);
            expect(final["pending"] as number).toBeCloseTo(want.pending, 12);
            expect(final["decision"]).toBe("detected");
        }
    });

    it("never clicks the dark detector when the bomb is absent", () => {
        const frames = [...mod.run({ rounds: 4, armed: false })];
        checkFrames(frames);
        for (const frame of frames) {
            expect(frame.meta["detected"]).toBe(0);
            expect(frame.meta["exploded"]).toBe(0);
        }
        const final = frames[frames.length - 1]!.meta;
        expect(final["pending"]).toBeCloseTo(1, 12);
        expect(final["decision"]).toBe("not-armed");
    });

    it("detection probability grows with more rounds but stays below one third", () => {
        const one = [...mod.run({ rounds: 1, armed: true })].pop()!.meta["detected"] as number;
        const three = [...mod.run({ rounds: 3, armed: true })].pop()!.meta["detected"] as number;
        expect(three).toBeGreaterThan(one);
        expect(three).toBeLessThan(1 / 3);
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
