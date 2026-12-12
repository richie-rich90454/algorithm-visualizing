/**
 * automorphic-numbers.test.ts – Brute-force oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import automorphic from "./automorphic-numbers";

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

/** Independent suffix test over the whole range. */
function oracle(n: number): number[] {
    const result: number[] = [];
    for (let value = 1; value <= n; value += 1) {
        if (String(value * value).endsWith(String(value))) {
            result.push(value);
        }
    }
    return result;
}

describe("AutomorphicNumbers", () => {
    it("matches the brute-force oracle", () => {
        for (const n of [1, 10, 50, 100]) {
            const frames = collect(automorphic.run({ n }));
            const last = frames[frames.length - 1];
            expect(last?.meta["numbers"]).toEqual(oracle(n));
        }
    });

    it("every listed number is a suffix of its square", () => {
        const frames = collect(automorphic.run(automorphic.defaultInput));
        const numbers = frames[frames.length - 1]?.meta["numbers"] as number[];
        for (const value of numbers) {
            expect(String(value * value).endsWith(String(value))).toBe(true);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(automorphic.run(automorphic.defaultInput));
        const lineCount = automorphic.pseudocode?.length ?? 0;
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
        const first = collect(automorphic.run(automorphic.defaultInput));
        const second = collect(automorphic.run(automorphic.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
