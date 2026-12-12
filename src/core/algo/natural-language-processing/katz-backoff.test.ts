/**
 * katz-backoff.test.ts - Independent backoff oracle, normalization, branch
 * behavior, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./katz-backoff";
import type { VisualFrame } from "@/types";

interface Input {
    corpus: string[];
    context: string;
    discount: number;
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(input: Input): { vocabulary: string[]; alpha: number; probabilities: number[] } {
    const sentences = input.corpus.map((line) => line.toLowerCase().match(/[a-z0-9']+/g) ?? []);
    const tokens = sentences.flat();
    const vocabulary = [...new Set(tokens)].sort();
    const N = tokens.length;
    const unigram = new Map<string, number>();
    for (const token of tokens) {
        unigram.set(token, (unigram.get(token) ?? 0) + 1);
    }
    const bigram = new Map<string, number>();
    for (const sentence of sentences) {
        for (let i = 0; i + 1 < sentence.length; i += 1) {
            if (sentence[i] === input.context) {
                const next = sentence[i + 1]!;
                bigram.set(next, (bigram.get(next) ?? 0) + 1);
            }
        }
    }
    const total = [...bigram.values()].reduce((sum, value) => sum + value, 0);
    const unigramProbability = (word: string): number => (N === 0 ? 0 : (unigram.get(word) ?? 0) / N);
    const discounted = new Map<string, number>();
    for (const [word, count] of bigram) {
        discounted.set(word, total === 0 ? 0 : Math.max(count - input.discount, 0) / total);
    }
    const leftover = 1 - [...discounted.values()].reduce((sum, value) => sum + value, 0);
    const seenMass = [...bigram.keys()].reduce((sum, word) => sum + unigramProbability(word), 0);
    const alpha = 1 - seenMass > 0 ? leftover / (1 - seenMass) : 0;
    const probabilities = vocabulary.map((word) =>
        bigram.has(word) ? discounted.get(word) ?? 0 : alpha * unigramProbability(word),
    );
    return { vocabulary, alpha, probabilities };
}

describe("Katz Backoff Smoothing", () => {
    const input = mod.defaultInput as Input;
    const expected = reference(input);

    it("matches the independently computed backoff distribution", () => {
        const meta = framesOf(input).at(-1)!.meta;
        expect(meta["vocabulary"]).toEqual(expected.vocabulary);
        expect(Number(meta["alpha"])).toBeCloseTo(expected.alpha, 12);
        const probabilities = meta["probabilities"] as number[];
        expected.probabilities.forEach((value, index) => {
            expect(probabilities[index]).toBeCloseTo(value, 12);
        });
    });

    it("produces a normalized distribution", () => {
        const meta = framesOf(input).at(-1)!.meta;
        expect(Number(meta["sum"])).toBeCloseTo(1, 9);
        const probabilities = meta["probabilities"] as number[];
        expect(probabilities.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 9);
    });

    it("sends observed words to the discounted branch and unseen words to backoff", () => {
        const meta = framesOf(input).at(-1)!.meta;
        const vocabulary = meta["vocabulary"] as string[];
        const probabilities = meta["probabilities"] as number[];
        const alpha = Number(meta["alpha"]);
        const tokens = input.corpus.flatMap((line) => line.toLowerCase().match(/[a-z0-9']+/g) ?? []);
        const unigram = new Map<string, number>();
        for (const token of tokens) {
            unigram.set(token, (unigram.get(token) ?? 0) + 1);
        }
        const observed = new Set<string>();
        for (const line of input.corpus) {
            const words = line.toLowerCase().match(/[a-z0-9']+/g) ?? [];
            for (let i = 0; i + 1 < words.length; i += 1) {
                if (words[i] === input.context) {
                    observed.add(words[i + 1]!);
                }
            }
        }
        vocabulary.forEach((word, index) => {
            if (observed.has(word)) {
                expect(probabilities[index]).toBeGreaterThan(0);
            } else {
                expect(probabilities[index]).toBeCloseTo(alpha * ((unigram.get(word) ?? 0) / tokens.length), 12);
            }
        });
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = framesOf(input);
        const V = expected.vocabulary.length;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(V);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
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
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
