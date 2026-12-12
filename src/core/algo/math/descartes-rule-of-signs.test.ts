/**
 * descartes-rule-of-signs.test.ts – Oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import descartes from "./descartes-rule-of-signs";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

/** Count sign changes among the nonzero coefficients. */
function variations(coefficients: number[]): number {
    const nonzero = coefficients.filter((value) => value !== 0);
    let count = 0;
    for (let i = 1; i < nonzero.length; i += 1) {
        if (Math.sign(nonzero[i] ?? 0) !== Math.sign(nonzero[i - 1] ?? 0)) {
            count += 1;
        }
    }
    return count;
}

/** Independent Descartes bounds. */
function oracle(coefficients: number[]): { positive: number; negative: number } {
    const negated = coefficients.map((value, index) =>
        (coefficients.length - 1 - index) % 2 === 1 ? -value : value,
    );
    return { positive: variations(coefficients), negative: variations(negated) };
}

describe("DescartesRuleOfSigns", () => {
    it("matches the oracle on several polynomials", () => {
        const cases = [
            [1, -2, -1, 2],
            [1, 0, -1],
            [-1, 1, -1, 1],
            [1, 1, 1],
            [2],
        ];
        for (const coefficients of cases) {
            const frames = collect(descartes.run({ coefficients }));
            const last = frames[frames.length - 1];
            expect(last?.meta["positive"]).toBe(oracle(coefficients).positive);
            expect(last?.meta["negative"]).toBe(oracle(coefficients).negative);
        }
    });

    it("ignores zero coefficients and never exceeds the nonzero count", () => {
        const withZero = collect(descartes.run({ coefficients: [1, 0, -1] }));
        const withoutZero = collect(descartes.run({ coefficients: [1, -1] }));
        expect(withZero[withZero.length - 1]?.meta["positive"]).toBe(
            withoutZero[withoutZero.length - 1]?.meta["positive"],
        );

        const coefficients = [1, -2, 0, 3, -4, 0, 5];
        const frames = collect(descartes.run({ coefficients }));
        const last = frames[frames.length - 1];
        const nonzero = coefficients.filter((value) => value !== 0).length;
        expect(Number(last?.meta["positive"])).toBeLessThanOrEqual(nonzero - 1);
        expect(Number(last?.meta["negative"])).toBeLessThanOrEqual(nonzero - 1);
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(descartes.run(descartes.defaultInput));
        const lineCount = descartes.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("array");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(descartes.run(descartes.defaultInput));
        const second = collect(descartes.run(descartes.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
