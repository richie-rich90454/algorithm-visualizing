/**
 * elastic-degenerate-matching.test.ts - Oracle, shape, termination, determinism.
 *
 * The oracle expands every concrete string of a small ED text, runs a plain
 * substring search, and maps each match end back to the segment, alternative,
 * and offset that produced it. The module must report exactly that set.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./elastic-degenerate-matching";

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

function sortKeys(keys: Iterable<string>): string[] {
    return [...keys].sort((left, right) => {
        const a = left.split(":").map(Number);
        const b = right.split(":").map(Number);
        for (let i = 0; i < 3; i += 1) {
            const diff = (a[i] ?? 0) - (b[i] ?? 0);
            if (diff !== 0) return diff;
        }
        return 0;
    });
}

/** Every concrete expansion with a position map back to the ED coordinates. */
function expand(
    segments: string[][],
): Array<{ text: string; map: Array<[number, number, number]> }> {
    let acc: Array<{ text: string; map: Array<[number, number, number]> }> = [
        { text: "", map: [] },
    ];
    segments.forEach((alternatives, segment) => {
        const next: Array<{ text: string; map: Array<[number, number, number]> }> = [];
        for (const prefix of acc) {
            for (let alternative = 0; alternative < alternatives.length; alternative += 1) {
                const text = alternatives[alternative] ?? "";
                const map: Array<[number, number, number]> = [...prefix.map];
                for (let offset = 0; offset < text.length; offset += 1) {
                    map.push([segment, alternative, offset]);
                }
                next.push({ text: prefix.text + text, map });
            }
        }
        acc = next;
    });
    return acc;
}

function bruteEndpoints(segments: string[][], pattern: string): string[] {
    const found = new Set<string>();
    if (pattern.length === 0) return [];
    for (const { text, map } of expand(segments)) {
        for (let start = 0; start + pattern.length <= text.length; start += 1) {
            if (text.slice(start, start + pattern.length) === pattern) {
                const end = map[start + pattern.length - 1];
                if (end) found.add(`${end[0]}:${end[1]}:${end[2]}`);
            }
        }
    }
    return sortKeys(found);
}

/** Small deterministic linear congruential generator for reproducible cases. */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("ElasticDegenerateMatching", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(module.defaultInput);
        checkFrames(frames);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((module.pseudocode ?? []).map((_, index) => index));
        expect(frames.length).toBeLessThan(2000);
    });

    it("reports the endpoints of the default example", () => {
        const frames = drain(module.defaultInput);
        expect(frames.at(-1)?.meta.matches).toEqual(["0:1:1", "1:0:0", "2:0:0"]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain(module.defaultInput))).toBe(
            JSON.stringify(drain(module.defaultInput)),
        );
    });

    it("agrees with full expansion on random small ED texts", () => {
        const random = lcg(20261211);
        const alphabet = ["a", "b", "c"];
        for (let trial = 0; trial < 60; trial += 1) {
            const segmentCount = 1 + Math.floor(random() * 3);
            const segments: string[][] = [];
            for (let segment = 0; segment < segmentCount; segment += 1) {
                const alternativeCount = 1 + Math.floor(random() * 3);
                const alternatives: string[] = [];
                for (let alternative = 0; alternative < alternativeCount; alternative += 1) {
                    const length = Math.floor(random() * 3);
                    let text = "";
                    for (let i = 0; i < length; i += 1)
                        text += alphabet[Math.floor(random() * alphabet.length)] ?? "a";
                    alternatives.push(text);
                }
                segments.push(alternatives);
            }
            const patternLength = 1 + Math.floor(random() * 3);
            let pattern = "";
            for (let i = 0; i < patternLength; i += 1)
                pattern += alphabet[Math.floor(random() * alphabet.length)] ?? "a";

            const frames = drain({ segments, pattern });
            checkFrames(frames);
            expect(frames.at(-1)?.meta.matches).toEqual(bruteEndpoints(segments, pattern));
        }
    });

    it("handles an empty pattern and malformed input without throwing", () => {
        const empty = drain({ segments: [["ab"]], pattern: "" });
        checkFrames(empty);
        const malformed = drain(null);
        checkFrames(malformed);
    });
});
