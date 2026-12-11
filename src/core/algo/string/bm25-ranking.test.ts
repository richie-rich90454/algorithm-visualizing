/** Independent BM25 formula, ranking agreement, monotonicity, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./bm25-ranking";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function tokenize(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function referenceScores(
    documents: string[],
    query: string,
): { scores: number[]; ranking: number[] } {
    const k1 = 1.5;
    const b = 0.75;
    const corpus = documents.map(tokenize);
    const n = documents.length;
    const lengths = corpus.map((tokens) => tokens.length);
    const avg = lengths.reduce((sum, length) => sum + length, 0) / n;
    const terms = [...new Set(tokenize(query))];
    const scores = documents.map((_, index) => {
        let score = 0;
        for (const term of terms) {
            const df = corpus.filter((tokens) => tokens.includes(term)).length;
            const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
            const tf = (corpus[index] ?? []).filter((token) => token === term).length;
            score +=
                (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * (lengths[index] ?? 0)) / avg));
        }
        return score;
    });
    const ranking = documents
        .map((_, index) => index)
        .sort((x, y) => scores[y] - scores[x] || x - y);
    return { scores, ranking };
}

function lastMeta(documents: string[], query: string): VisualFrame["meta"] {
    const frames = [...mod.run({ documents, query })];
    checkFrames(frames, false);
    return frames[frames.length - 1]?.meta ?? {};
}

describe("BM25 Ranking", () => {
    const documents = (mod.defaultInput as Record<string, unknown>).documents as string[];
    const query = (mod.defaultInput as Record<string, unknown>).query as string;

    it("matches the BM25 formula", () => {
        const reference = referenceScores(documents, query);
        const meta = lastMeta(documents, query);
        const scores = meta["scores"] as number[];
        scores.forEach((score, index) =>
            expect(score).toBeCloseTo(reference.scores[index] ?? 0, 5),
        );
        expect(meta["ranking"]).toEqual(reference.ranking);
    });

    it("ranks a document with more query terms higher", () => {
        const shortDocs = ["quick", "quick fox", "fox", "nothing here"];
        const meta = lastMeta(shortDocs, "quick fox");
        const scores = meta["scores"] as number[];
        expect(scores[1] ?? 0).toBeGreaterThan(scores[0] ?? 0);
        expect(scores[1] ?? 0).toBeGreaterThan(scores[2] ?? 0);
        expect(scores[3]).toBe(0);
    });

    it("penalizes longer documents for the same term frequency", () => {
        const docs = ["fox", "fox and many other unrelated words fill this document"];
        const meta = lastMeta(docs, "fox");
        const scores = meta["scores"] as number[];
        expect(scores[0] ?? 0).toBeGreaterThan(scores[1] ?? 0);
    });

    it("returns zero scores for an empty query", () => {
        const meta = lastMeta(["a b c", "d e"], "");
        expect(meta["scores"]).toEqual([0, 0]);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        checkFrames(first, true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
