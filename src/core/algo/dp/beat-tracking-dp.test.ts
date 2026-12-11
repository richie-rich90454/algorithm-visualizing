/**
 * beat-tracking-dp.test.ts - Exhaustive subset oracle, backpointer check,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./beat-tracking-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Best score over every nonempty subset of beat frames. */
function bruteForce(onset: number[], period: number, tightness: number): number {
    const n = onset.length;
    let best = -Infinity;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const beats: number[] = [];
        for (let i = 0; i < n; i += 1) if (mask & (1 << i)) beats.push(i);
        let score = 0;
        for (let i = 0; i < beats.length; i += 1) {
            score += onset[beats[i] ?? 0] ?? 0;
            if (i > 0) {
                const gap = (beats[i] ?? 0) - (beats[i - 1] ?? 0);
                score -= tightness * (gap - period) ** 2;
            }
        }
        if (score > best) best = score;
    }
    return best;
}

function scoreOf(onset: number[], beats: number[], period: number, tightness: number): number {
    let score = 0;
    beats.forEach((beat, i) => {
        score += onset[beat] ?? 0;
        if (i > 0) {
            const gap = beat - (beats[i - 1] ?? 0);
            score -= tightness * (gap - period) ** 2;
        }
    });
    return score;
}

describe("BeatTrackingDp", () => {
    it("matches exhaustive subset search on several onset curves", () => {
        const cases = [
            { onset: [0.2, 0.1, 0.8, 0.2, 0.1, 0.9, 0.3, 0.1, 0.7, 0.2, 0.1, 0.8], period: 4, tightness: 0.5 },
            { onset: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1], period: 3, tightness: 0.2 },
            { onset: [0.5, 0.9, 0.1, 0.4, 0.8, 0.2, 0.7], period: 2, tightness: 1.5 },
            { onset: [3], period: 1, tightness: 0 },
        ];
        for (const task of cases) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            const expected = bruteForce(task.onset, task.period, task.tightness);
            expect(last?.meta.bestScore).toBeCloseTo(expected, 9);
        }
    });

    it("reconstructs a beat sequence whose score equals the reported best", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const onset = last?.entities.map((e) => Number(e.value)) ?? [];
        const period = Number(last?.meta.period);
        const tightness = Number(last?.meta.tightness);
        const beats = last?.meta.beats as number[];
        expect(Array.isArray(beats)).toBe(true);
        expect(beats.length).toBeGreaterThan(0);
        expect(scoreOf(onset, beats, period, tightness)).toBeCloseTo(Number(last?.meta.bestScore), 9);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
