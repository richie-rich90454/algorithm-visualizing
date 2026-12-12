/**
 * cullen-numbers.test.ts – Independent primality oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import cullen from "./cullen-numbers";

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

/** Independent oracle: repeated doubling and all-divisor primality test. */
function oracle(limit: number): number[] {
    const primes: number[] = [];
    for (let n = 1; n <= limit; n += 1) {
        let power = 1n;
        for (let i = 0; i < n; i += 1) {
            power *= 2n;
        }
        const value = BigInt(n) * power + 1n;
        let isPrime = value >= 2n;
        for (let d = 2n; d * d <= value && isPrime; d += 1n) {
            if (value % d === 0n) {
                isPrime = false;
            }
        }
        if (isPrime) {
            primes.push(n);
        }
    }
    return primes;
}

describe("CullenNumbers", () => {
    it("matches the independent primality oracle", () => {
        for (const n of [5, 10, 16, 20]) {
            const frames = collect(cullen.run({ n }));
            expect(frames[frames.length - 1]?.meta["primes"]).toEqual(oracle(n));
        }
    });

    it("marks every index as either prime or composite", () => {
        const frames = collect(cullen.run({ n: 12 }));
        const last = frames[frames.length - 1];
        const primes = last?.meta["primes"] as number[];
        const composite = last?.meta["composite"] as number[];
        expect([...primes, ...composite].sort((a, b) => a - b)).toEqual(
            Array.from({ length: 12 }, (_, index) => index + 1),
        );
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(cullen.run(cullen.defaultInput));
        const lineCount = cullen.pseudocode?.length ?? 0;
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
        const first = collect(cullen.run(cullen.defaultInput));
        const second = collect(cullen.run(cullen.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
