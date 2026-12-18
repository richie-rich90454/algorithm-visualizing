/**
 * odds-ratio.test.ts - Independent estimate and interval, properties, contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./odds-ratio";
import type { VisualFrame } from "@/types";

interface Input {
    a: number;
    b: number;
    c: number;
    d: number;
    confidence: number;
}

function reference(input: Input) {
    const { a, b, c, d } = input;
    const oddsRatio = (a * d) / (b * c);
    const logOddsRatio = Math.log(oddsRatio);
    const se = Math.sqrt(1 / a + 1 / b + 1 / c + 1 / d);
    const z = 1.959963984540054;
    return {
        oddsRatio,
        logOddsRatio,
        se,
        lower: Math.exp(logOddsRatio - z * se),
        upper: Math.exp(logOddsRatio + z * se),
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe(4);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Odds Ratio", () => {
    it("matches an independent estimate and Woolf interval", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["oddsRatio"])).toBeCloseTo(expected.oddsRatio, 12);
        expect(Number(final?.["logOddsRatio"])).toBeCloseTo(expected.logOddsRatio, 12);
        expect(Number(final?.["se"])).toBeCloseTo(expected.se, 12);
        expect(Number(final?.["lower"])).toBeCloseTo(expected.lower, 6);
        expect(Number(final?.["upper"])).toBeCloseTo(expected.upper, 6);
        expect(final?.["excludesOne"]).toBe(true);
    });

    it("is unchanged when exposure and outcome are swapped", () => {
        const input = mod.defaultInput as Input;
        const direct = [...mod.run(input)];
        const swapped = [...mod.run({ a: input.a, b: input.c, c: input.b, d: input.d })];
        expect(Number(direct[direct.length - 1]?.meta["oddsRatio"])).toBeCloseTo(
            Number(swapped[swapped.length - 1]?.meta["oddsRatio"]),
            12,
        );
    });

    it("applies the half-count correction to a zero cell", () => {
        const frames = [...mod.run({ a: 0, b: 10, c: 5, d: 10 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["done"]).toBe(true);
        const corrected = [...mod.run({ a: 0.5, b: 10.5, c: 5.5, d: 10.5 })];
        expect(Number(final?.["oddsRatio"])).toBeCloseTo(
            Number(corrected[corrected.length - 1]?.meta["oddsRatio"]),
            12,
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(second).toBe(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
