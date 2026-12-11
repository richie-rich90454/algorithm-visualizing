import { describe, expect, it } from "vitest";
import mod from "./berry-ravindran-search";

function bruteForce(text: string, pattern: string): number[] {
    const found: number[] = [];
    if (pattern.length === 0) return found;
    for (let i = 0; i + pattern.length <= text.length; i += 1) {
        if (text.slice(i, i + pattern.length) === pattern) found.push(i);
    }
    return found;
}

function runAll(text: string, pattern: string) {
    const all = [...mod.run({ text, pattern })];
    return { all, final: all[all.length - 1]! };
}

describe("Berry-Ravindran Search", () => {
    it("finds exactly the brute-force occurrences on deterministic cases", () => {
        const cases: Array<[string, string]> = [
            ["abbaabaabddbabadbb", "abddb"],
            ["aaaaaa", "aa"],
            ["aaaaab", "aaab"],
            ["abcabcabc", "abc"],
            ["hello world", "world"],
            ["hello world", "xyz"],
            ["a", "a"],
            ["abc", "abcd"],
            ["abc", ""],
        ];
        for (const [text, pattern] of cases) {
            expect(runAll(text, pattern).final.meta["matches"]).toEqual(bruteForce(text, pattern));
        }
    });

    it("agrees with brute force on seeded random inputs", () => {
        let seed = 91;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const alphabet = "abc";
        for (let trial = 0; trial < 150; trial += 1) {
            const n = rand() % 25;
            const m = 1 + (rand() % 5);
            let text = "";
            let pattern = "";
            for (let i = 0; i < n; i += 1) text += alphabet[rand() % alphabet.length];
            for (let i = 0; i < m; i += 1) pattern += alphabet[rand() % alphabet.length];
            expect(runAll(text, pattern).final.meta["matches"]).toEqual(bruteForce(text, pattern));
        }
    });

    it("emits well-formed text frames with in-range code lines", () => {
        const { all } = runAll("abbaabaabddbabadbb", "abddb");
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            for (const entity of frame.entities) expect(entity.type).toBe("character");
        });
        const lines = new Set(all.map((frame) => frame.codeLineNumber));
        mod.pseudocode!.forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("is deterministic", () => {
        const a = runAll("abbaabaabddbabadbb", "abddb").all.map((frame) => frame.meta);
        const b = runAll("abbaabaabddbabadbb", "abddb").all.map((frame) => frame.meta);
        expect(a).toEqual(b);
    });

    it("terminates on adversarial inputs", () => {
        let count = 0;
        for (const _frame of mod.run(mod.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(1000);
    });
});
