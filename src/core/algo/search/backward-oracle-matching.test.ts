/**
 * backward-oracle-matching.test.ts – Oracle, shape, termination and
 * determinism checks for Backward Oracle Matching.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./backward-oracle-matching";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: every start position where the pattern occurs. */
function naiveMatches(text: string, pattern: string): number[] {
    const found: number[] = [];
    if (pattern.length === 0) {
        return found;
    }
    for (let start = 0; start + pattern.length <= text.length; start += 1) {
        if (text.slice(start, start + pattern.length) === pattern) {
            found.push(start);
        }
    }
    return found;
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("text");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Backward Oracle Matching", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(4);
        checkShape(frames);
    });

    it("matches the naive search oracle on several inputs", () => {
        const cases: Array<[string, string]> = [
            ["ababcabcab", "abcab"],
            ["aaaaa", "aa"],
            ["abcabcabc", "cab"],
            ["zzzzzzzz", "z"],
            ["mississippi", "issi"],
            ["no match here", "xyz"],
            ["abababab", "abab"],
        ];
        for (const [text, pattern] of cases) {
            const frames = collect({ text, pattern });
            const last = frames[frames.length - 1];
            expect(last?.meta["matches"], `${text} / ${pattern}`).toEqual(
                naiveMatches(text, pattern),
            );
        }
    });

    it("verifies every reported match against the text", () => {
        const text = "ababcabcab";
        const pattern = "abcab";
        const frames = collect({ text, pattern });
        for (const frame of frames) {
            for (const start of frame.meta["matches"] as number[]) {
                expect(text.slice(start, start + pattern.length)).toBe(pattern);
            }
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ text: "mississippi", pattern: "issi" }))).toBe(
            JSON.stringify(collect({ text: "mississippi", pattern: "issi" })),
        );
    });
});
