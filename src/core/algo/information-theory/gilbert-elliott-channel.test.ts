/**
 * gilbert-elliott-channel.test.ts - Independent stationary-distribution and
 * burst oracle, error-state invariant, long-run convergence, edge cases,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./gilbert-elliott-channel";

interface Input {
    goodToBad: number;
    badToGood: number;
    badErrorRate: number;
    length: number;
    seed: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function burstsOf(errors: string): number[] {
    return errors
        .split(/0+/)
        .filter((run) => run.length > 0)
        .map((run) => run.length);
}

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(length * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Gilbert-Elliott Channel", () => {
    const input = mod.defaultInput as Input;

    it("never records an error outside the bad state", () => {
        const frames = collect(input);
        checkFrames(frames, input.length);
        const last = frames.at(-1)!;
        const states = String(last.meta["states"]);
        const errors = String(last.meta["errors"]);
        expect(states).toHaveLength(input.length);
        expect(errors).toHaveLength(input.length);
        for (let index = 0; index < input.length; index += 1) {
            if (errors[index] === "1") expect(states[index]).toBe("B");
        }
    });

    it("reports bursts whose total length is the error count", () => {
        const last = collect(input).at(-1)!;
        const errors = String(last.meta["errors"]);
        const expected = burstsOf(errors);
        expect(last.meta["bursts"]).toEqual(expected);
        const total = expected.reduce((sum, value) => sum + value, 0);
        expect(total).toBe(errors.split("").filter((bit) => bit === "1").length);
        expect(last.meta["errorCount"]).toBe(total);
    });

    it("matches the stationary prediction in a long run", () => {
        const long: Input = { ...input, length: 4096 };
        const last = collect(long).at(-1)!;
        const badShare = input.goodToBad / (input.goodToBad + input.badToGood);
        expect(last.meta["stationaryBad"]).toBeCloseTo(badShare, 6);
        expect(last.meta["predictedErrorRate"]).toBeCloseTo(badShare * input.badErrorRate, 6);
        expect(Math.abs(Number(last.meta["observedBadShare"]) - badShare)).toBeLessThan(0.03);
        expect(Math.abs(Number(last.meta["observedErrorRate"]) - badShare * input.badErrorRate)).toBeLessThan(0.04);
    });

    it("degenerates cleanly: no fading, instant recovery, and no errors", () => {
        const noFading = collect({ ...input, goodToBad: 0 }).at(-1)!;
        expect(String(noFading.meta["states"]).includes("B")).toBe(false);
        expect(noFading.meta["errorCount"]).toBe(0);

        const instantRecovery = collect({ ...input, badToGood: 1, goodToBad: 1, badErrorRate: 1 }).at(-1)!;
        expect(String(instantRecovery.meta["states"]).includes("BB")).toBe(false);

        const noErrors = collect({ ...input, badErrorRate: 0 }).at(-1)!;
        expect(noErrors.meta["errorCount"]).toBe(0);
        expect(noErrors.meta["bursts"]).toEqual([]);
    });

    it("is deterministic, seed-sensitive, and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const a = collect(input).at(-1)!.meta["bits"];
        const b = collect({ ...input, seed: input.seed + 1 }).at(-1)!.meta["bits"];
        expect(a).not.toBe(b);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
