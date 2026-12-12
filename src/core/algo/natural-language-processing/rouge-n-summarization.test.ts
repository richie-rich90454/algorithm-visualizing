/**
 * rouge-n-summarization.test.ts - Independent n-gram intersection oracle,
 * score bounds, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./rouge-n-summarization";
import type { VisualFrame } from "@/types";

interface Input {
    candidate: string;
    reference: string;
    n: number;
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function referenceScore(candidate: string, reference: string, n: number): {
    overlap: number;
    recall: number;
    precision: number;
    f1: number;
} {
    const tokenize = (text: string): string[] => text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
    const grams = (tokens: string[]): string[] => {
        const result: string[] = [];
        for (let i = 0; i + n <= tokens.length; i += 1) {
            result.push(tokens.slice(i, i + n).join(" "));
        }
        return result;
    };
    const count = (items: string[]): Map<string, number> => {
        const map = new Map<string, number>();
        for (const item of items) {
            map.set(item, (map.get(item) ?? 0) + 1);
        }
        return map;
    };
    const candidateGrams = grams(tokenize(candidate));
    const referenceGrams = grams(tokenize(reference));
    const candidateCounts = count(candidateGrams);
    const referenceCounts = count(referenceGrams);
    let overlap = 0;
    for (const [gram, countValue] of candidateCounts) {
        overlap += Math.min(countValue, referenceCounts.get(gram) ?? 0);
    }
    const recall = referenceGrams.length === 0 ? 0 : overlap / referenceGrams.length;
    const precision = candidateGrams.length === 0 ? 0 : overlap / candidateGrams.length;
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    return { overlap, recall, precision, f1 };
}

describe("ROUGE-N Summarization Metric", () => {
    const input = mod.defaultInput as Input;
    const expected = referenceScore(input.candidate, input.reference, input.n);

    it("matches the independently computed overlap and scores", () => {
        const meta = framesOf(input).at(-1)!.meta;
        expect(meta["overlap"]).toBe(expected.overlap);
        expect(meta["recall"]).toBeCloseTo(expected.recall, 12);
        expect(meta["precision"]).toBeCloseTo(expected.precision, 12);
        expect(meta["f1"]).toBeCloseTo(expected.f1, 12);
    });

    it("keeps the scores inside their mathematical bounds", () => {
        const meta = framesOf(input).at(-1)!.meta;
        const recall = Number(meta["recall"]);
        const precision = Number(meta["precision"]);
        const f1 = Number(meta["f1"]);
        const overlap = Number(meta["overlap"]);
        expect(overlap).toBeLessThanOrEqual(Math.min(Number(meta["candidateTotal"]), Number(meta["referenceTotal"])));
        for (const value of [recall, precision, f1]) {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        }
        expect(f1).toBeGreaterThanOrEqual(Math.min(recall, precision) - 1e-12);
        expect(f1).toBeLessThanOrEqual(Math.max(recall, precision) + 1e-12);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = framesOf(input);
        const finalMeta = frames.at(-1)!.meta;
        const candidateNgrams = finalMeta["candidateNgrams"] as string[];
        const referenceNgrams = finalMeta["referenceNgrams"] as string[];
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(candidateNgrams.length * referenceNgrams.length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(input)).toEqual(framesOf(input));
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(framesOf(input).length);
        expect(generator.next().done).toBe(true);
    });
});
