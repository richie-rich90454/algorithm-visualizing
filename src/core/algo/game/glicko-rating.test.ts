/**
 * glicko-rating.test.ts - Independent formula reference, monotonic properties,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./glicko-rating";
import type { VisualFrame } from "@/types";

interface Opponent {
    rating: number;
    rd: number;
    score: number;
}

/** Reference Glicko update written directly from the formulas. */
function reference(
    rating: number,
    rd: number,
    opponents: Opponent[],
): { rating: number; rd: number } {
    if (opponents.length === 0) {
        return { rating, rd };
    }
    const q = Math.log(10) / 400;
    const g = (deviation: number): number =>
        1 / Math.sqrt(1 + (3 * q * q * deviation * deviation) / (Math.PI * Math.PI));
    let information = 0;
    let surprise = 0;
    for (const opponent of opponents) {
        const gValue = g(opponent.rd);
        const expected = 1 / (1 + 10 ** ((-gValue * (rating - opponent.rating)) / 400));
        information += gValue * gValue * expected * (1 - expected);
        surprise += gValue * (opponent.score - expected);
    }
    const d2 = 1 / (q * q * information);
    const precision = 1 / (rd * rd) + 1 / d2;
    return { rating: rating + (q / precision) * surprise, rd: Math.sqrt(1 / precision) };
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(3);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * 6);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(6);
    });
    expect(seenLines.size).toBe(mod.pseudocode?.length);
}

describe("Glicko rating update", () => {
    it("matches an independent implementation of the formulas", () => {
        const input = mod.defaultInput as { rating: number; rd: number; opponents: Opponent[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.opponents.length);
        const final = frames[frames.length - 1]?.meta;
        const expected = reference(input.rating, input.rd, input.opponents);
        expect(Number(final?.["newRating"])).toBeCloseTo(expected.rating, 6);
        expect(Number(final?.["newRd"])).toBeCloseTo(expected.rd, 6);
    });

    it("shrinks the deviation and leaves it unchanged with no games", () => {
        const input = mod.defaultInput as { rating: number; rd: number; opponents: Opponent[] };
        const played = [...mod.run(input)];
        expect(Number(played[played.length - 1]?.meta["newRd"])).toBeLessThan(input.rd);
        const idle = [...mod.run({ rating: 1500, rd: 120, opponents: [] })];
        const final = idle[idle.length - 1]?.meta;
        expect(Number(final?.["newRating"])).toBe(1500);
        expect(Number(final?.["newRd"])).toBe(120);
    });

    it("rewards an upset more than an expected win", () => {
        const base = { rating: 1500, rd: 200 };
        const strong = [...mod.run({ ...base, opponents: [{ rating: 1800, rd: 60, score: 1 }] })];
        const weak = [...mod.run({ ...base, opponents: [{ rating: 1200, rd: 60, score: 1 }] })];
        const strongGain = Number(strong[strong.length - 1]?.meta["newRating"]) - 1500;
        const weakGain = Number(weak[weak.length - 1]?.meta["newRating"]) - 1500;
        expect(strongGain).toBeGreaterThan(weakGain);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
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
