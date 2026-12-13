/**
 * isomorphic-strings.test.ts – First-occurrence signature oracle, frame shape,
 * determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./isomorphic-strings";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: compare first-occurrence signatures of both strings. */
function signature(text: string): number[] {
    const first = new Map<string, number>();
    return [...text].map((ch, i) => {
        if (!first.has(ch)) {
            first.set(ch, i);
        }
        return first.get(ch) as number;
    });
}

function oracle(s: string, t: string): boolean {
    if (s.length !== t.length) {
        return false;
    }
    const a = signature(s);
    const b = signature(t);
    return a.every((value, i) => value === b[i]);
}

describe("Isomorphic Strings", () => {
    it("matches the signature oracle on several pairs", () => {
        const cases: Array<[string, string]> = [
            ["egg", "add"],
            ["foo", "bar"],
            ["paper", "title"],
            ["ab", "aa"],
            ["bad", "cab"],
            ["ab", "a"],
            ["", ""],
        ];
        for (const [s, t] of cases) {
            const frames = collect({ s, t });
            const last = frames[frames.length - 1];
            expect(last?.meta["isomorphic"], `${s} / ${t}`).toBe(oracle(s, t));
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
