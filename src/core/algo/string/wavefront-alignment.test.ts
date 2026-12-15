/**
 * wavefront-alignment.test.ts – DP oracle, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./wavefront-alignment";

function editDistance(a: string, b: string): number {
    const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
    for (let i = 0; i <= a.length; i += 1) dp[i]![0] = i;
    for (let j = 0; j <= b.length; j += 1) dp[0]![j] = j;
    for (let i = 1; i <= a.length; i += 1) {
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
        }
    }
    return dp[a.length]![b.length]!;
}

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

describe("Wavefront Alignment", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches the dynamic-programming edit distance", () => {
        const cases: Array<[string, string]> = [
            ["GATTACA", "GCATGCU"],
            ["kitten", "sitting"],
            ["", ""],
            ["abc", ""],
            ["", "xyz"],
            ["same", "same"],
            ["intention", "execution"],
        ];
        for (const [text, pattern] of cases) {
            const list = frames({ text, pattern });
            const final = list[list.length - 1];
            expect(final?.meta.distance).toBe(editDistance(text, pattern));
        }
    });
});
