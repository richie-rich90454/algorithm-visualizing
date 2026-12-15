/**
 * achilles-numbers.test.ts – Independent factorization oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import achilles from "./achilles-numbers";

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

/** Every prime factor appears at least twice. */
function isPowerful(n: number): boolean {
    let rest = n;
    for (let prime = 2; prime * prime <= rest; prime += 1) {
        if (rest % prime === 0) {
            let exponent = 0;
            while (rest % prime === 0) {
                rest = Math.floor(rest / prime);
                exponent += 1;
            }
            if (exponent < 2) {
                return false;
            }
        }
    }
    return rest === 1;
}

/** Try every base by repeated multiplication, avoiding floating point. */
function isPerfectPower(n: number): boolean {
    for (let base = 2; base * base <= n; base += 1) {
        let power = base;
        while (power < n) {
            power *= base;
        }
        if (power === n) {
            return true;
        }
    }
    return false;
}

/** Independent oracle for the Achilles numbers up to a limit. */
function oracle(limit: number): number[] {
    const result: number[] = [];
    for (let n = 2; n <= limit; n += 1) {
        if (isPowerful(n) && !isPerfectPower(n)) {
            result.push(n);
        }
    }
    return result;
}

describe("AchillesNumbers", () => {
    it("matches the independent oracle", () => {
        for (const n of [2, 10, 72, 100, 200, 500]) {
            const frames = collect(achilles.run({ n }));
            expect(frames[frames.length - 1]?.meta["numbers"]).toEqual(oracle(n));
        }
    });

    it("every listed number is powerful and not a perfect power", () => {
        const frames = collect(achilles.run(achilles.defaultInput));
        const numbers = frames[frames.length - 1]?.meta["numbers"] as number[];
        for (const value of numbers) {
            expect(isPowerful(value)).toBe(true);
            expect(isPerfectPower(value)).toBe(false);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(achilles.run(achilles.defaultInput));
        const lineCount = achilles.pseudocode?.length ?? 0;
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
        const first = collect(achilles.run(achilles.defaultInput));
        const second = collect(achilles.run(achilles.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
