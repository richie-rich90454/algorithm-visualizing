/**
 * giuga-numbers.test.ts – Reciprocal-identity oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import giuga from "./giuga-numbers";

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

/**
 * Independent oracle: a composite squarefree n is Giuga exactly when the
 * reciprocals of its distinct primes satisfy 1/p1 + ... + 1/pk = 1 + 1/n.
 * The identity is checked in exact integer form using a common denominator.
 */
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
    const result: number[] = [];
    for (let n = 2; n <= limit; n += 1) {
        const factors: number[] = [];
        let rest = n;
        while (rest > 1) {
            const p = spf[rest] ?? rest;
            factors.push(p);
            rest /= p;
        }
        const distinct = [...new Set(factors)];
        if (distinct.length === factors.length && distinct.length > 1) {
            const product = distinct.reduce((a, b) => a * b, 1);
            const reciprocalSum = distinct.reduce((sum, p) => sum + product / p, 0);
            // n * sum(P/p) - P = P * n, the cleared form of sum(1/p) = 1 + 1/n.
            if (n * reciprocalSum - product === product * n) {
                result.push(n);
            }
        }
    }
    return result;
}

describe("GiugaNumbers", () => {
    it("matches the reciprocal-identity oracle on several limits", () => {
        for (const n of [10, 30, 60, 100]) {
            const frames = collect(giuga.run({ n }));
            expect(frames[frames.length - 1]?.meta["numbers"]).toEqual(oracle(n));
        }
    });

    it("finds 30 as the smallest Giuga number", () => {
        const frames = collect(giuga.run({ n: 100 }));
        expect(frames[frames.length - 1]?.meta["numbers"]).toEqual([30]);
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(giuga.run(giuga.defaultInput));
        const lineCount = giuga.pseudocode?.length ?? 0;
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
        const first = collect(giuga.run(giuga.defaultInput));
        const second = collect(giuga.run(giuga.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
