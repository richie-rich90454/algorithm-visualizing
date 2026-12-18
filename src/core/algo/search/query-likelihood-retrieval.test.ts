/**
 * query-likelihood-retrieval.test.ts – Independent formula oracle, frame
 * shape, termination, smoothing, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./query-likelihood-retrieval";

const tokenize = (text: string): string[] =>
    text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length > 0);

/** Recompute the smoothed query log-likelihood from scratch. */
function oracleScores(documents: string[], query: string, mu: number): number[] {
    const collection = documents.flatMap(tokenize);
    const total = collection.length;
    const vocabulary = Math.max(1, new Set(collection).size);
    const queryTokens = tokenize(query);
    return documents.map((doc) => {
        const tokens = tokenize(doc);
        let score = 0;
        for (const term of queryTokens) {
            const inDoc = tokens.reduce((n, token) => (token === term ? n + 1 : n), 0);
            const inCollection = collection.reduce((n, token) => (token === term ? n + 1 : n), 0);
            const collectionProbability = (inCollection + 1) / (total + vocabulary);
            const probability = (inDoc + mu * collectionProbability) / (tokens.length + mu);
            score += Math.log(probability);
        }
        return score;
    });
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("grid");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.edges).toEqual([]);
        expect(frame.entities).toHaveLength(4 * (2 + 1));
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("cell");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

describe("QueryLikelihoodRetrieval", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(frames.length).toBeLessThan(200);
    });

    it("matches an independent implementation of the smoothed likelihood", () => {
        const documents = [
            "the quick brown fox",
            "quick quick fox",
            "brown fox jumps",
            "the lazy dog",
        ];
        const expected = oracleScores(documents, "quick fox", 5);
        const final = collect(mod.defaultInput).at(-1)!;
        const scores = final.meta.scores as number[];
        scores.forEach((score, index) => {
            expect(score).toBeCloseTo(expected[index] as number, 9);
        });
    });

    it("ranks documents exactly like the oracle", () => {
        const documents = [
            "the quick brown fox",
            "quick quick fox",
            "brown fox jumps",
            "the lazy dog",
        ];
        const expectedScores = oracleScores(documents, "quick fox", 5);
        const expectedOrder = documents
            .map((_, index) => index)
            .sort((a, b) => {
                const diff = (expectedScores[b] as number) - (expectedScores[a] as number);
                return diff !== 0 ? diff : a - b;
            });
        const final = collect(mod.defaultInput).at(-1)!;
        expect(final.meta.ranking).toEqual(expectedOrder);
    });

    it("keeps scores finite for an unseen query term thanks to smoothing", () => {
        const task = {
            documents: ["alpha beta", "beta gamma", "gamma alpha"],
            query: "delta",
            mu: 3,
        };
        const expected = oracleScores(task.documents, task.query, task.mu);
        const final = collect(task).at(-1)!;
        const scores = final.meta.scores as number[];
        scores.forEach((score, index) => {
            expect(Number.isFinite(score)).toBe(true);
            expect(score).toBeCloseTo(expected[index] as number, 9);
        });
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.scores)).toEqual(
            second.map((frame) => frame.meta.scores),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7,
        ]);
    });
});
