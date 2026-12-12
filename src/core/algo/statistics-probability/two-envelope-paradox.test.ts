/** two-envelope-paradox.test.ts - Joint-distribution oracle, cancellation, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./two-envelope-paradox";
import type { VisualFrame } from "@/types";

interface Input {
    maxExponent: number;
}

/** Enumerate every (x, chosen envelope) pair directly. */
function oracle(maxExponent: number): {
    gains: Map<number, number>;
    aggregate: number;
    naive: number;
} {
    const prior = 1 / (maxExponent + 1);
    const byAmount = new Map<number, { probability: number; otherSum: number }>();
    let aggregate = 0;
    let naive = 0;
    for (let j = 0; j <= maxExponent; j += 1) {
        const small = 2 ** j;
        const large = 2 * small;
        for (const [a, other] of [
            [small, large],
            [large, small],
        ] as Array<[number, number]>) {
            const probability = prior * 0.5;
            const bucket = byAmount.get(a) ?? { probability: 0, otherSum: 0 };
            bucket.probability += probability;
            bucket.otherSum += probability * other;
            byAmount.set(a, bucket);
            aggregate += probability * (other - a);
            naive += probability * 0.25 * a;
        }
    }
    const gains = new Map<number, number>();
    for (const [a, bucket] of byAmount) gains.set(a, bucket.otherSum / bucket.probability - a);
    return { gains, aggregate, naive };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], levels: number): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(levels);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(levels);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < lines.length; i += 1) expect(seen.has(i)).toBe(true);
}

describe("Two-Envelope Paradox", () => {
    const input = mod.defaultInput as Input;

    it("matches the enumerated joint distribution for every observed amount", () => {
        const frames = drain(input);
        checkFrames(frames, input.maxExponent + 2);
        const expected = oracle(input.maxExponent);
        const finalGains = frames.at(-1)!.meta["gains"] as number[];
        for (const [a, gain] of expected.gains) {
            const k = Math.log2(a);
            expect(finalGains[k]).toBeCloseTo(gain, 10);
        }
    });

    it("the weighted gain cancels to zero while the naive argument stays positive", () => {
        const final = drain(input).at(-1)!;
        expect(final.meta["aggregate"] as number).toBeCloseTo(0, 9);
        expect(final.meta["naiveAggregate"] as number).toBeGreaterThan(0);
        const expected = oracle(input.maxExponent);
        expect(expected.aggregate).toBeCloseTo(0, 12);
        expect(final.meta["naiveAggregate"]).toBeCloseTo(expected.naive, 10);
    });

    it("has both positive and negative conditional gains", () => {
        const gains = drain(input).at(-1)!.meta["gains"] as number[];
        expect(gains.some((g) => g > 0)).toBe(true);
        expect(gains.some((g) => g < 0)).toBe(true);
        expect(gains[0]).toBe(1);
        expect(gains[gains.length - 1]).toBe(-(2 ** (input.maxExponent + 1)) / 2);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
