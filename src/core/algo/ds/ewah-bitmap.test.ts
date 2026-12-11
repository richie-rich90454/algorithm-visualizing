/**
 * ewah-bitmap.test.ts – Operation-level tests for the EWAH compressed bitmap.
 *
 * The oracle decodes the word lists independently and compares the recovered
 * bit sets with plain JavaScript sets.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ewah-bitmap";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function decode(words: string[]): Set<number> {
    const present = new Set<number>();
    let position = 0;
    let escape = false;
    const pushWord = (word: number): void => {
        for (let bit = 0; bit < 32; bit += 1) {
            if (((word >>> bit) & 1) === 1) {
                present.add(position + bit);
            }
        }
        position += 32;
    };
    for (const text of words) {
        const word = Number.parseInt(text, 16) >>> 0;
        if (escape) {
            pushWord(word);
            escape = false;
            continue;
        }
        if ((word & 0x80000000) !== 0) {
            const fill = (word & 0x40000000) !== 0 ? 0xffffffff : 0;
            const length = word & 0x3fffffff;
            if (length === 0) {
                escape = true;
            } else {
                for (let i = 0; i < length; i += 1) {
                    pushWord(fill);
                }
            }
        } else {
            pushWord(word);
        }
    }
    return present;
}

function positions(set: Set<number>, limit: number): number[] {
    return [...set].filter((value) => value < limit).sort((a, b) => a - b);
}

function words(frame: VisualFrame | undefined, key: string): string[] {
    const value = frame?.meta[key];
    return Array.isArray(value) ? value.map(String) : [];
}

describe("EWAH compressed bitmap", () => {
    it("emits well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
        });
    });

    it("round-trips both bitmaps and applies the logical operation", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        expect(positions(decode(words(last, "aWords")), 300)).toEqual([0, 1, 200]);
        expect(positions(decode(words(last, "bWords")), 300)).toEqual([1, 2, 200]);
        expect(positions(decode(words(last, "cWords")), 300)).toEqual([0, 1, 2, 200]);
        expect(last?.meta.rank).toBe(3);
    });

    it("handles a literal whose top bit is set", () => {
        const frames = collect({ a: [31], b: [], op: "or", query: 31 });
        const last = frames[frames.length - 1];
        expect(positions(decode(words(last, "aWords")), 64)).toEqual([31]);
        expect(positions(decode(words(last, "cWords")), 64)).toEqual([31]);
        expect(last?.meta.rank).toBe(1);
    });

    it("handles empty and full words", () => {
        const empty = collect({ a: [], b: [], op: "and", query: 0 });
        const emptyLast = empty[empty.length - 1];
        expect(positions(decode(words(emptyLast, "aWords")), 64)).toEqual([]);
        expect(positions(decode(words(emptyLast, "cWords")), 64)).toEqual([]);

        const full = collect({ a: [0, 31, 32], b: [0, 31, 32], op: "and", query: 32 });
        const fullLast = full[full.length - 1];
        expect(positions(decode(words(fullLast, "cWords")), 64)).toEqual([0, 31, 32]);
        expect(fullLast?.meta.rank).toBe(3);
    });

    it("references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode ?? [];
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(500);
    });
});
