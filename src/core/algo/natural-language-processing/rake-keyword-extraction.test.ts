/**
 * rake-keyword-extraction.test.ts - Independent RAKE oracle, additivity of
 * phrase scores, ranking order, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./rake-keyword-extraction";
import type { VisualFrame } from "@/types";

interface Input {
    text: string;
    stopwords: string[];
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(input: Input): {
    candidates: string[];
    vocabulary: string[];
    wordFrequency: number[];
    wordDegree: number[];
    wordScore: number[];
    candidateScores: number[];
    ranking: number[];
} {
    const stop = new Set(input.stopwords.map((word) => word.toLowerCase()));
    const tokens = input.text.toLowerCase().match(/[a-z0-9']+|[^\sa-z0-9']/g) ?? [];
    const runs: string[][] = [];
    let current: string[] = [];
    for (const token of tokens) {
        if (/^[a-z0-9']+$/.test(token) && !stop.has(token)) {
            current.push(token);
        } else if (current.length > 0) {
            runs.push(current);
            current = [];
        }
    }
    if (current.length > 0) {
        runs.push(current);
    }
    const candidates = runs.map((words) => words.join(" "));
    const vocabulary = [...new Set(runs.flat())].sort();
    const frequency = new Map<string, number>();
    const cooccurrence = new Map<string, number>();
    for (const words of runs) {
        for (const word of words) {
            frequency.set(word, (frequency.get(word) ?? 0) + 1);
            cooccurrence.set(word, (cooccurrence.get(word) ?? 0) + words.length - 1);
        }
    }
    const wordDegree = vocabulary.map((word) => (cooccurrence.get(word) ?? 0) + (frequency.get(word) ?? 0));
    const wordScore = vocabulary.map((word, index) =>
        (frequency.get(word) ?? 0) === 0 ? 0 : (wordDegree[index] ?? 0) / (frequency.get(word) ?? 1),
    );
    const scoreOf = new Map(vocabulary.map((word, index) => [word, wordScore[index] ?? 0]));
    const candidateScores = runs.map((words) => words.reduce((sum, word) => sum + (scoreOf.get(word) ?? 0), 0));
    const ranking = candidates
        .map((_candidate, index) => index)
        .sort((a, b) => (candidateScores[b] ?? 0) - (candidateScores[a] ?? 0) || a - b);
    return {
        candidates,
        vocabulary,
        wordFrequency: vocabulary.map((word) => frequency.get(word) ?? 0),
        wordDegree,
        wordScore,
        candidateScores,
        ranking,
    };
}

describe("RAKE Keyword Extraction", () => {
    const input = mod.defaultInput as Input;
    const expected = reference(input);

    it("matches the independently computed tables and ranking", () => {
        const meta = framesOf(input).at(-1)!.meta;
        expect(meta["candidates"]).toEqual(expected.candidates);
        expect(meta["vocabulary"]).toEqual(expected.vocabulary);
        expect(meta["wordFrequency"]).toEqual(expected.wordFrequency);
        expect(meta["wordDegree"]).toEqual(expected.wordDegree);
        expect(meta["wordScore"]).toEqual(expected.wordScore);
        expect(meta["candidateScores"]).toEqual(expected.candidateScores);
        expect(meta["ranking"]).toEqual(expected.ranking);
    });

    it("keeps candidate scores additive over their words", () => {
        const meta = framesOf(input).at(-1)!.meta;
        const candidates = meta["candidates"] as string[];
        const vocabulary = meta["vocabulary"] as string[];
        const wordScore = meta["wordScore"] as number[];
        const candidateScores = meta["candidateScores"] as number[];
        const scoreOf = new Map(vocabulary.map((word, index) => [word, wordScore[index] ?? 0]));
        candidates.forEach((candidate, index) => {
            const sum = candidate.split(" ").reduce((total, word) => total + (scoreOf.get(word) ?? 0), 0);
            expect(candidateScores[index]).toBeCloseTo(sum, 12);
        });
    });

    it("ranks candidates by non-increasing score", () => {
        const meta = framesOf(input).at(-1)!.meta;
        const ranking = meta["ranking"] as number[];
        const scores = meta["candidateScores"] as number[];
        for (let i = 1; i < ranking.length; i += 1) {
            expect(scores[ranking[i - 1]!]!).toBeGreaterThanOrEqual(scores[ranking[i]!]!);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = framesOf(input);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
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
        expect(count).toBe(7);
        expect(generator.next().done).toBe(true);
    });
});
