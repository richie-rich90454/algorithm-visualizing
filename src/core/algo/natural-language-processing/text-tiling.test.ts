/**
 * text-tiling.test.ts - Independent length-normalized cosine oracle plus the
 * depth and cutoff restatement, segment accounting, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./text-tiling";
import type { VisualFrame } from "@/types";

interface Input {
    sentences: string[];
    blockSize: number;
    threshold: number;
}

const input = mod.defaultInput as Input;

function termCounts(tokens: string[]): Map<string, number> {
    const map = new Map<string, number>();
    for (const token of tokens) map.set(token, (map.get(token) ?? 0) + 1);
    return map;
}

function oracleScores(): number[] {
    const tokenized = input.sentences.map((sentence) => sentence.toLowerCase().match(/[a-z']+/g) ?? []);
    const gaps = Math.max(1, tokenized.length - 1);
    const scores: number[] = [];
    for (let gap = 0; gap < gaps; gap += 1) {
        const left = tokenized.slice(Math.max(0, gap - input.blockSize + 1), gap + 1).flat();
        const right = tokenized.slice(gap + 1, Math.min(tokenized.length, gap + 1 + input.blockSize)).flat();
        const leftCounts = termCounts(left);
        const rightCounts = termCounts(right);
        let dot = 0;
        let leftNorm = 0;
        let rightNorm = 0;
        for (const term of new Set([...leftCounts.keys(), ...rightCounts.keys()])) {
            const l = (leftCounts.get(term) ?? 0) / Math.max(1, left.length);
            const r = (rightCounts.get(term) ?? 0) / Math.max(1, right.length);
            dot += l * r;
            leftNorm += l * l;
            rightNorm += r * r;
        }
        scores.push(leftNorm > 0 && rightNorm > 0 ? dot / Math.sqrt(leftNorm * rightNorm) : 0);
    }
    return scores;
}

function oracleBoundaries(): number[] {
    const scores = oracleScores();
    const gaps = scores.length;
    const smoothed = scores.map((_, gap) => {
        const window = [scores[gap - 1], scores[gap], scores[gap + 1]].filter(
            (value): value is number => value !== undefined,
        );
        return window.reduce((sum, value) => sum + value, 0) / window.length;
    });
    const depths = smoothed.map((value, gap) => {
        const left = Math.max(...smoothed.slice(0, gap + 1));
        const right = Math.max(...smoothed.slice(gap));
        return Math.max(0, left - value) + Math.max(0, right - value);
    });
    const mean = depths.reduce((sum, value) => sum + value, 0) / gaps;
    const variance = depths.reduce((sum, value) => sum + (value - mean) ** 2, 0) / gaps;
    const cutoff = mean + input.threshold * Math.sqrt(variance);
    const boundaries: number[] = [];
    depths.forEach((depth, gap) => {
        if (depth >= cutoff && depth > 0) boundaries.push(gap);
    });
    return boundaries;
}

function collect(value: unknown): VisualFrame[] {
    return [...mod.run(value)];
}

describe("TextTiling", () => {
    it("matches an independent length-normalized cosine", () => {
        const last = collect(input).at(-1)!;
        const scores = last.meta["scores"] as number[];
        const expected = oracleScores();
        expect(scores.length).toBe(expected.length);
        scores.forEach((value, gap) => expect(value).toBeCloseTo(expected[gap]!, 9));
        for (const value of scores) {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        }
    });

    it("chooses the same boundaries as the restated rule", () => {
        const last = collect(input).at(-1)!;
        expect(last.meta["boundaries"]).toEqual(oracleBoundaries());
        expect(oracleBoundaries().length).toBeGreaterThan(0);
    });

    it("reports segments that cover every sentence", () => {
        const last = collect(input).at(-1)!;
        const segments = last.meta["segments"] as number[];
        expect(segments.reduce((sum, length) => sum + length, 0)).toBe(input.sentences.length);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.sentences.length - 1);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
