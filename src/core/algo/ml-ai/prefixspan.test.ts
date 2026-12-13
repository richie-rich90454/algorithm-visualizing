/**
 * prefixspan.test.ts - Brute-force subsequence oracle, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./prefixspan";
import type { VisualFrame } from "@/types";

function isSubsequence(needle: string, haystack: string): boolean {
    let position = 0;
    for (const symbol of haystack) {
        if (symbol === needle[position]) {
            position += 1;
        }
    }
    return position === needle.length;
}

function allSubsequences(sequence: string, maxLength: number): Set<string> {
    const found = new Set<string>();
    const walk = (start: number, current: string): void => {
        if (current.length > 0) {
            found.add(current);
        }
        if (current.length === maxLength) {
            return;
        }
        for (let index = start; index < sequence.length; index += 1) {
            walk(index + 1, current + sequence[index]);
        }
    };
    walk(0, "");
    return found;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("PrefixSpan", () => {
    it("matches a brute-force enumeration of frequent subsequences", () => {
        const input = { sequences: ["ab", "ba", "aba"], minSupport: 2, maxDepth: 3 };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const candidates = new Set<string>();
        for (const sequence of input.sequences) {
            for (const pattern of allSubsequences(sequence, input.maxDepth)) {
                candidates.add(pattern);
            }
        }
        const expected = [...candidates]
            .filter(
                (pattern) =>
                    input.sequences.filter((sequence) => isSubsequence(pattern, sequence)).length >=
                    input.minSupport,
            )
            .sort();
        const mined = (frames[frames.length - 1]?.meta["patterns"] as string[]).slice().sort();
        expect(mined).toEqual(expected);
    });

    it("never reports a pattern below minimum support", () => {
        const input = mod.defaultInput as { sequences: string[]; minSupport: number };
        const frames = [...mod.run(input)];
        const patterns = frames[frames.length - 1]?.meta["patterns"] as string[];
        expect(patterns.length).toBeGreaterThan(0);
        for (const pattern of patterns) {
            const support = input.sequences.filter((sequence) => isSubsequence(pattern, sequence)).length;
            expect(support).toBeGreaterThanOrEqual(input.minSupport);
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
