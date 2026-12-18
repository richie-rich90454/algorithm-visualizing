/**
 * rle-pattern-matching.test.ts - Oracle, shape, termination, determinism.
 *
 * The oracle expands the runs and runs a plain substring search, which is
 * completely independent of the run-walking logic in the module.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./rle-pattern-matching";

interface Run {
    char: string;
    count: number;
}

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

function expand(runs: Run[]): string {
    return runs.map((run) => run.char.repeat(run.count)).join("");
}

function brute(runs: Run[], pattern: string): number[] {
    const text = expand(runs);
    const positions: number[] = [];
    if (pattern.length === 0) return positions;
    for (let start = 0; start + pattern.length <= text.length; start += 1) {
        if (text.slice(start, start + pattern.length) === pattern) positions.push(start);
    }
    return positions;
}

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("RlePatternMatching", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(module.defaultInput);
        checkFrames(frames);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((module.pseudocode ?? []).map((_, index) => index));
        expect(frames.length).toBeLessThan(5000);
    });

    it("finds the default matches", () => {
        const frames = drain(module.defaultInput);
        expect(frames.at(-1)?.meta.matches).toEqual([0, 1, 5, 6, 7]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain(module.defaultInput))).toBe(
            JSON.stringify(drain(module.defaultInput)),
        );
    });

    it("agrees with expansion on random small run sets", () => {
        const random = lcg(98765);
        for (let trial = 0; trial < 80; trial += 1) {
            const runCount = 1 + Math.floor(random() * 5);
            const runs: Run[] = Array.from({ length: runCount }, () => ({
                char: random() < 0.5 ? "a" : "b",
                count: 1 + Math.floor(random() * 4),
            }));
            const patternLength = Math.floor(random() * 4);
            let pattern = "";
            for (let i = 0; i < patternLength; i += 1) pattern += random() < 0.5 ? "a" : "b";

            const frames = drain({ runs, pattern });
            checkFrames(frames);
            expect(frames.at(-1)?.meta.matches).toEqual(brute(runs, pattern));
        }
    });

    it("handles an empty pattern, a pattern longer than the text, and malformed input", () => {
        checkFrames(drain({ runs: [{ char: "a", count: 2 }], pattern: "" }));
        checkFrames(drain({ runs: [{ char: "a", count: 2 }], pattern: "aaaa" }));
        checkFrames(drain(null));
    });
});
