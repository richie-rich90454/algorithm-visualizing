/** st-petersburg-paradox.test.ts - Closed-form expectation, seeded sample, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./st-petersburg-paradox";
import type { VisualFrame } from "@/types";

interface Input {
    rounds: number;
    trials: number;
    seed: number;
}

/** Exact expected payout when the flip count is capped at K. */
function cappedExpectation(rounds: number): number {
    let total = 0;
    for (let k = 1; k < rounds; k += 1) total += 2 ** -k * 2 ** k;
    total += 2 ** -(rounds - 1) * 2 ** rounds;
    return total;
}

/** Exact median payout from the cumulative distribution. */
function exactMedian(rounds: number): number {
    let cumulative = 0;
    for (let k = 1; k <= rounds; k += 1) {
        cumulative += k === rounds ? 2 ** -(rounds - 1) : 2 ** -k;
        if (cumulative >= 0.5) return 2 ** k;
    }
    return 2 ** rounds;
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], rounds: number): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(rounds);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(rounds);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < lines.length; i += 1) expect(seen.has(i)).toBe(true);
}

describe("St. Petersburg Paradox", () => {
    const input = mod.defaultInput as Input;

    it("the partial sum is K and the capped expectation is K + 1", () => {
        const final = drain(input).at(-1)!;
        expect(final.meta["truncatedExpectation"]).toBe(input.rounds);
        expect(final.meta["cappedExpectation"]).toBe(input.rounds + 1);
        expect(cappedExpectation(input.rounds)).toBe(input.rounds + 1);
    });

    it("each payout level contributes exactly one to the partial sum", () => {
        const frames = drain(input).filter((frame) => frame.codeLineNumber === 2);
        expect(frames).toHaveLength(input.rounds);
        frames.forEach((frame, index) => {
            expect(frame.meta["k"]).toBe(index + 1);
            expect(frame.meta["payout"]).toBe(2 ** (index + 1));
            expect(frame.meta["probability"]).toBeCloseTo(2 ** -(index + 1), 12);
            expect(frame.meta["contribution"]).toBeCloseTo(1, 12);
            expect(frame.meta["expectation"]).toBeCloseTo(index + 1, 12);
        });
    });

    it("the seeded sample tracks the capped expectation while the median stays at 2", () => {
        const final = drain(input).at(-1)!;
        expect(Math.abs((final.meta["sampleMean"] as number) - (input.rounds + 1))).toBeLessThan(3);
        expect(final.meta["sampleMedian"]).toBe(2);
        expect(exactMedian(input.rounds)).toBe(2);
    });

    it("is deterministic for a fixed seed", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
    });

    it("terminates", () => {
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
