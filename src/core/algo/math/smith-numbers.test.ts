/**
 * smith-numbers.test.ts – Smallest-prime-factor oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import smith from "./smith-numbers";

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

/** Independent oracle: factor with a smallest-prime-factor sieve. */
function oracle(limit: number): number[] {
    const spf = Array.from({ length: limit + 1 }, (_, value) => value);
    for (let p = 2; p * p <= limit; p += 1) {
        if (spf[p] === p) {
            for (let multiple = p * p; multiple <= limit; multiple += p) {
                if (spf[multiple] === multiple) {
                    spf[multiple] = p;
                }
            }
        }
    }
    const digitSum = (value: number): number =>
        String(value)
            .split("")
            .reduce((total, digit) => total + Number(digit), 0);
    const result: number[] = [];
    for (let value = 4; value <= limit; value += 1) {
        const factors: number[] = [];
        let rest = value;
        while (rest > 1) {
            const p = spf[rest] ?? rest;
            factors.push(p);
            rest /= p;
        }
        if (factors.length > 1) {
            const factorSum = factors.reduce((total, factor) => total + digitSum(factor), 0);
            if (factorSum === digitSum(value)) {
                result.push(value);
            }
        }
    }
    return result;
}

describe("SmithNumbers", () => {
    it("matches the sieve oracle on several limits", () => {
        for (const n of [10, 50, 100, 200, 500]) {
            const frames = collect(smith.run({ n }));
            expect(frames[frames.length - 1]?.meta["numbers"]).toEqual(oracle(n));
        }
    });

    it("finds the known Smith numbers below 100", () => {
        const frames = collect(smith.run({ n: 100 }));
        expect(frames[frames.length - 1]?.meta["numbers"]).toEqual([4, 22, 27, 58, 85, 94]);
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(smith.run(smith.defaultInput));
        const lineCount = smith.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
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
        const first = collect(smith.run(smith.defaultInput));
        const second = collect(smith.run(smith.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
