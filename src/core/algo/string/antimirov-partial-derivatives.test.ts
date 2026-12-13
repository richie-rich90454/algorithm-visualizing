/** JavaScript RegExp as an independent oracle, plus frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./antimirov-partial-derivatives";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        const missing: number[] = [];
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) if (!lines.has(i)) missing.push(i);
        expect(missing).toEqual([]);
    }
}

function allStrings(alphabet: string, maxLength: number): string[] {
    const out = [""];
    let frontier = [""];
    for (let length = 1; length <= maxLength; length += 1) {
        const next: string[] = [];
        for (const prefix of frontier) for (const ch of alphabet) next.push(prefix + ch);
        out.push(...next);
        frontier = next;
    }
    return out;
}

function verdict(regex: string, text: string): boolean {
    const frames = [...mod.run({ regex, text })];
    return frames[frames.length - 1]?.meta["accepted"] === true;
}

const PATTERNS: Array<{ regex: string; alphabet: string; maxLength: number }> = [
    { regex: "(a|b)*abb", alphabet: "ab", maxLength: 5 },
    { regex: "a*", alphabet: "ab", maxLength: 4 },
    { regex: "a|b", alphabet: "ab", maxLength: 3 },
    { regex: "(ab)+", alphabet: "ab", maxLength: 5 },
    { regex: "a?b?c?", alphabet: "abc", maxLength: 3 },
    { regex: "a.b", alphabet: "abc", maxLength: 3 },
    { regex: "(a|b)*", alphabet: "ab", maxLength: 4 },
    { regex: "(a*)*", alphabet: "ab", maxLength: 4 },
    { regex: "ab|ba", alphabet: "ab", maxLength: 4 },
    { regex: "", alphabet: "ab", maxLength: 2 },
];

describe("Antimirov Partial Derivatives", () => {
    for (const { regex, alphabet, maxLength } of PATTERNS) {
        it(`agrees with RegExp on every string for /${regex}/`, () => {
            const oracle = new RegExp(`^(?:${regex})$`);
            for (const text of allStrings(alphabet, maxLength)) {
                expect(verdict(regex, text), `regex=${regex} text=${JSON.stringify(text)}`).toBe(
                    oracle.test(text),
                );
            }
        });
    }

    it("accepts the default input and rejects a near miss", () => {
        expect(verdict("(a|b)*abb", "aababb")).toBe(true);
        expect(verdict("(a|b)*abb", "aabab")).toBe(false);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps every codeLineNumber inside the pseudocode range on rejecting input", () => {
        checkFrames([...mod.run({ regex: "(a|b)*abb", text: "zzz" })], false);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
