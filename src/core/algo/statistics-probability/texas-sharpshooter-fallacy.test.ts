/** texas-sharpshooter-fallacy.test.ts - Brute-force windows, exact binomial tail, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./texas-sharpshooter-fallacy";
import type { VisualFrame } from "@/types";

interface Input {
    bits: number[];
    window: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function choose(n: number, k: number): number {
    let result = 1;
    for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
    return result;
}

/** Independent binomial upper tail, summed from the far end. */
function tail(trials: number, atLeast: number): number {
    if (atLeast <= 0) return 1;
    let count = 0;
    for (let hits = trials; hits >= atLeast; hits -= 1) count += choose(trials, hits);
    return count / 2 ** trials;
}

/** Independent oracle: try every window and correct for the search. */
function oracle(input: Input): {
    best: number;
    bestStart: number;
    naive: number;
    corrected: number;
    windows: number;
} {
    const n = input.bits.length;
    const w = Math.max(1, Math.min(n, Math.floor(input.window)));
    const windows = n - w + 1;
    let best = 0;
    let bestStart = 0;
    for (let start = 0; start < windows; start += 1) {
        const sum = input.bits.slice(start, start + w).reduce((a, b) => a + b, 0);
        if (sum > best) {
            best = sum;
            bestStart = start;
        }
    }
    const naive = tail(w, best);
    return { best, bestStart, naive, corrected: Math.min(1, naive * windows), windows };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    const lines = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("TexasSharpshooterFallacy", () => {
    it("matches brute-force windows and an exact binomial tail", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { bits: [1, 1, 1], window: 3 },
            { bits: [0, 0, 0, 0], window: 2 },
            { bits: [0, 1, 0, 1, 1], window: 2 },
            { bits: [1, 0, 1, 1, 0, 1], window: 1 },
            { bits: [1, 0, 1, 1, 0, 1], window: 6 },
            { bits: [1, 0, 1], window: 99 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            checkFrames(frames, input.bits.length);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = oracle(input);
            expect(last.meta["best"]).toBe(expected.best);
            expect(last.meta["bestStart"]).toBe(expected.bestStart);
            expect(last.meta["windows"]).toBe(expected.windows);
            expect(Number(last.meta["naiveP"])).toBeCloseTo(expected.naive, 12);
            expect(Number(last.meta["correctedP"])).toBeCloseTo(expected.corrected, 12);
        }
    });

    it("shows the punchline on the default input: significant only if pre-registered", () => {
        const last = collect(mod.defaultInput).at(-1) as VisualFrame;
        expect(Number(last.meta["naiveP"])).toBeLessThan(0.05);
        expect(Number(last.meta["correctedP"])).toBeGreaterThan(0.05);
        expect(last.meta["significantNaive"]).toBe(true);
        expect(last.meta["significantCorrected"]).toBe(false);
    });

    it("references every pseudocode line on the default input", () => {
        const frames = collect(mod.defaultInput);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
