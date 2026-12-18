/**
 * permutation-pattern-matching.test.ts - Oracle, shape, termination, determinism.
 *
 * The oracle enumerates every index combination independently and compares
 * dense ranks, so it shares no pruning logic with the backtracking module.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./permutation-pattern-matching";

function drain(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    const pseudo = module.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeTypeOf("object");
    });
}

/** Dense ranks, preserving ties. */
function ranks(values: number[]): number[] {
    const sorted = [...new Set(values)].sort((a, b) => a - b);
    return values.map((value) => sorted.indexOf(value));
}

/** Independent oracle: every combination, then a rank comparison. */
function brute(text: number[], pattern: number[]): number[][] {
    const m = pattern.length;
    if (m === 0) return [[]];
    const out: number[][] = [];
    const indices: number[] = [];
    const patternRanks = ranks(pattern);
    const enumerate = (start: number): void => {
        if (indices.length === m) {
            const textRanks = ranks(indices.map((index) => text[index] ?? 0));
            if (textRanks.every((rank, position) => rank === patternRanks[position])) {
                out.push([...indices]);
            }
            return;
        }
        for (let index = start; index < text.length; index += 1) {
            indices.push(index);
            enumerate(index + 1);
            indices.pop();
        }
    };
    enumerate(0);
    return out;
}

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function canonical(matches: number[][]): string[] {
    return matches.map((match) => match.join(",")).sort();
}

describe("PermutationPatternMatching", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(module.defaultInput);
        checkFrames(frames);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((module.pseudocode ?? []).map((_, index) => index));
        expect(frames.length).toBeLessThan(4000);
    });

    it("finds all four occurrences of the default example", () => {
        const frames = drain(module.defaultInput);
        expect(canonical(frames.at(-1)?.meta.matches as number[][])).toEqual([
            "0,1,2",
            "0,1,4",
            "0,3,4",
            "2,3,4",
        ]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain(module.defaultInput))).toBe(
            JSON.stringify(drain(module.defaultInput)),
        );
    });

    it("agrees with the independent oracle on random small cases", () => {
        const random = lcg(424242);
        for (let trial = 0; trial < 80; trial += 1) {
            const n = 1 + Math.floor(random() * 6);
            const m = Math.floor(random() * 4);
            const text = Array.from({ length: n }, () => Math.floor(random() * 5));
            const pattern = Array.from({ length: m }, () => Math.floor(random() * 4));
            const frames = drain({ text, pattern });
            checkFrames(frames);
            expect(canonical(frames.at(-1)?.meta.matches as number[][])).toEqual(
                canonical(brute(text, pattern)),
            );
        }
    });

    it("handles ties, an empty pattern, and malformed input", () => {
        const tied = drain({ text: [2, 2, 1], pattern: [1, 1] });
        checkFrames(tied);
        expect(canonical(tied.at(-1)?.meta.matches as number[][])).toEqual(
            canonical(brute([2, 2, 1], [1, 1])),
        );

        const empty = drain({ text: [5, 1], pattern: [] });
        checkFrames(empty);
        expect(empty.at(-1)?.meta.matches).toEqual([[]]);

        checkFrames(drain(null));
    });
});
