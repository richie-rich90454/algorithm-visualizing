/**
 * succinct-range-filter.test.ts – Brute-force range oracle, one-sided error,
 * exactness with full suffixes, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { buildRangeFilter, mayContainRange } from "./succinct-range-filter";

const KEYS = [12, 13, 21, 34, 45];
const BITS = 6;

function oracle(keys: number[], lo: number, hi: number): boolean {
    return keys.some((key) => key >= lo && key <= hi);
}

function drain(input: unknown): VisualFrame[] {
    const frames: VisualFrame[] = [];
    let guard = 0;
    for (const frame of mod.run(input)) {
        frames.push(frame);
        guard += 1;
        if (guard > 1000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("Succinct Range Filter", () => {
    it("never reports empty for a non-empty range (one-sided error)", () => {
        const filter = buildRangeFilter(KEYS, BITS, 3, 2);
        for (let lo = 0; lo < 1 << BITS; lo += 3) {
            for (let hi = lo; hi < 1 << BITS; hi += 5) {
                if (oracle(KEYS, lo, hi)) {
                    expect(mayContainRange(filter, lo, hi)).toBe(true);
                }
            }
        }
    });

    it("is exact when every suffix bit is stored", () => {
        const filter = buildRangeFilter(KEYS, BITS, 2, BITS - 2);
        for (let lo = 0; lo < 1 << BITS; lo += 2) {
            for (let hi = lo; hi < 1 << BITS; hi += 7) {
                expect(mayContainRange(filter, lo, hi)).toBe(oracle(KEYS, lo, hi));
            }
        }
    });

    it("is exact when the trie stores every bit", () => {
        const filter = buildRangeFilter(KEYS, BITS, BITS, 0);
        for (let lo = 0; lo < 1 << BITS; lo += 4) {
            for (let hi = lo; hi < 1 << BITS; hi += 9) {
                expect(mayContainRange(filter, lo, hi)).toBe(oracle(KEYS, lo, hi));
            }
        }
    });

    it("reports the actual and filtered answers in the final query frames", () => {
        const frames = drain(mod.defaultInput);
        const finals = frames.filter((frame) => frame.codeLineNumber === 7);
        expect(finals.length).toBe(5);
        for (const frame of finals) {
            expect(frame.meta.actual).toBe(
                oracle(KEYS, frame.meta.lo as number, frame.meta.hi as number) ? 1 : 0,
            );
            if (frame.meta.actual === 1) {
                expect(frame.meta.answer).toBe(1);
            }
        }
        // The demo intentionally includes a false positive.
        expect(finals.some((frame) => frame.meta.answer === 1 && frame.meta.actual === 0)).toBe(
            true,
        );
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = drain(mod.defaultInput);
        const used = new Set<number>();
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < mod.pseudocode!.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(frames.map((frame) => frame.stepNumber)).toEqual(frames.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = drain(mod.defaultInput);
        const second = drain(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
