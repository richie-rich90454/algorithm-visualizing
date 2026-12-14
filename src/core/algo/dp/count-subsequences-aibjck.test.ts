/**
 * count-subsequences-aibjck.test.ts - Exhaustive subsequence oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./count-subsequences-aibjck";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every subsequence and match a+b+c+. */
function brute(text: string): number {
    const n = text.length;
    let count = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let seq = "";
        for (let i = 0; i < n; i += 1) {
            if (mask & (1 << i)) seq += text[i];
        }
        if (/^a+b+c+$/.test(seq)) count += 1;
    }
    return count;
}

function finalAnswer(text: string): number {
    const frames = collect({ text });
    return Number(frames[frames.length - 1]?.meta["answer"]);
}

describe("CountSubsequencesAibjck", () => {
    it("matches exhaustive subsequence enumeration", () => {
        const cases = ["abcabc", "aaabbbccc", "abc", "cba", "aabbcc", "ab", "", "aabbbcccc", "bac", "aaa"];
        for (const text of cases) {
            expect(finalAnswer(text)).toBe(brute(text));
        }
    });

    it("emits well-formed grid frames with every code line used", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic across repeated runs", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
