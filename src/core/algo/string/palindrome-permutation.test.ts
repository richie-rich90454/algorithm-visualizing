/** Brute-force permutation oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./palindrome-permutation";
import type { VisualFrame } from "@/types";

/** Try every permutation and look for a palindrome. */
function bruteCanPermute(text: string): boolean {
    const chars = text.split("");
    let found = false;
    const permute = (k: number): void => {
        if (found) return;
        if (k === chars.length) {
            const joined = chars.join("");
            if (joined === joined.split("").reverse().join("")) found = true;
            return;
        }
        for (let i = k; i < chars.length; i += 1) {
            [chars[k], chars[i]] = [chars[i] as string, chars[k] as string];
            permute(k + 1);
            [chars[k], chars[i]] = [chars[i] as string, chars[k] as string];
            if (found) return;
        }
    };
    permute(0);
    return found;
}

function finalMeta(text: string): VisualFrame["meta"] {
    const frames = [...mod.run({ text })];
    return frames[frames.length - 1]?.meta ?? {};
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Palindrome Permutation", () => {
    const cases = ["", "a", "ab", "aab", "abc", "carrace", "aabbcc", "racecar", "aabbccd"];

    for (const text of cases) {
        it(`matches the brute-force oracle for ${JSON.stringify(text)}`, () => {
            const meta = finalMeta(text);
            expect(meta["canPermute"]).toBe(bruteCanPermute(text));
        });
    }

    it("counts odd frequencies correctly", () => {
        expect(finalMeta("carrace")["oddCount"]).toBe(1);
        expect(finalMeta("aabbcc")["oddCount"]).toBe(0);
        expect(finalMeta("abc")["oddCount"]).toBe(3);
    });

    it("keeps frames well shaped", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
