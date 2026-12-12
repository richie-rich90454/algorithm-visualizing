/**
 * middle-square-method.test.ts – String-slice oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import middleSquare from "./middle-square-method";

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

/** Independent implementation using decimal string slicing. */
function oracle(seed: number, digits: number, steps: number): number[] {
    const modulus = 10 ** digits;
    let value = ((seed % modulus) + modulus) % modulus;
    const seen = new Set([value]);
    const out: number[] = [];
    for (let s = 0; s < steps; s += 1) {
        const square = String(value * value).padStart(2 * digits, "0");
        const offset = Math.floor(digits / 2);
        const next = Number(square.slice(offset, offset + digits));
        out.push(next);
        if (seen.has(next)) {
            break;
        }
        seen.add(next);
        value = next;
    }
    return out;
}

describe("MiddleSquareMethod", () => {
    it("matches the string-slice oracle on several seeds", () => {
        for (const [seed, digits, steps] of [
            [1234, 4, 8],
            [5678, 4, 6],
            [42, 2, 10],
            [7, 3, 12],
        ] as const) {
            const frames = collect(middleSquare.run({ seed, digits, steps }));
            const last = frames[frames.length - 1];
            expect(last?.meta["sequence"]).toEqual(oracle(seed, digits, steps));
        }
    });

    it("keeps every value inside the digit range", () => {
        const frames = collect(middleSquare.run({ seed: 1234, digits: 4, steps: 8 }));
        const sequence = frames[frames.length - 1]?.meta["sequence"] as number[];
        for (const value of sequence) {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(10000);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(middleSquare.run(middleSquare.defaultInput));
        const lineCount = middleSquare.pseudocode?.length ?? 0;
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
        const first = collect(middleSquare.run(middleSquare.defaultInput));
        const second = collect(middleSquare.run(middleSquare.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
