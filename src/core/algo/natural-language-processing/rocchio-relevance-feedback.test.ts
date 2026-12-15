/**
 * rocchio-relevance-feedback.test.ts - Independent sparse-vector oracle,
 * alpha-scaling invariance, frame shape, pseudocode coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rocchio-relevance-feedback";

interface Input {
    documents: string[];
    query: string;
    relevant: number[];
    nonRelevant: number[];
    alpha: number;
    beta: number;
    gamma: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function tokens(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

/** Sparse bag-of-words oracle, written with maps instead of dense arrays. */
function oracle(input: Input): { vocabulary: string[]; expanded: number[]; ranking: number[] } {
    const docs = input.documents.map((document) => tokens(document));
    const query = tokens(input.query);
    const vocabulary = [...new Set([...docs.flat(), ...query])].sort();
    const bag = (words: string[]): Map<string, number> => {
        const map = new Map<string, number>();
        for (const word of words) map.set(word, (map.get(word) ?? 0) + 1);
        return map;
    };
    const docBags = docs.map(bag);
    const queryBag = bag(query);
    const centroid = (indices: number[]): Map<string, number> => {
        const map = new Map<string, number>();
        for (const index of indices) {
            for (const [term, count] of docBags[index] ?? []) map.set(term, (map.get(term) ?? 0) + count);
        }
        const size = Math.max(1, indices.length);
        for (const [term, count] of map) map.set(term, count / size);
        return map;
    };
    const relevant = centroid(input.relevant);
    const nonRelevant = centroid(input.nonRelevant);
    const expanded = vocabulary.map(
        (term) =>
            input.alpha * (queryBag.get(term) ?? 0) +
            input.beta * (relevant.get(term) ?? 0) -
            input.gamma * (nonRelevant.get(term) ?? 0),
    );
    const similarity = (document: Map<string, number>): number => {
        let dot = 0;
        let documentNorm = 0;
        let queryNorm = 0;
        for (const [term, weight] of document) {
            documentNorm += weight * weight;
            dot += weight * (expanded[vocabulary.indexOf(term)] ?? 0);
        }
        for (const weight of expanded) queryNorm += weight * weight;
        return documentNorm === 0 || queryNorm === 0 ? 0 : dot / (Math.sqrt(documentNorm) * Math.sqrt(queryNorm));
    };
    const ranking = docBags
        .map((document, index) => ({ index, score: similarity(document) }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map((entry) => entry.index);
    return { vocabulary, expanded, ranking };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities).toHaveLength(Number(frame.meta["rows"]) * Number(frame.meta["cols"]));
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Rocchio Relevance Feedback", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent sparse-vector oracle", () => {
        const frames = collect(input);
        checkFrames(frames);
        const last = frames[frames.length - 1]!;
        const expected = oracle(input);
        expect(last.meta["vocabulary"]).toEqual(expected.vocabulary);
        const expanded = last.meta["expanded"] as number[];
        expected.expanded.forEach((value, index) => expect(expanded[index]).toBeCloseTo(value, 12));
        expect(last.meta["rankingAfter"]).toEqual(expected.ranking);
    });

    it("averages the judged document vectors into each centroid", () => {
        const last = collect(input).at(-1)!;
        const vocabulary = last.meta["vocabulary"] as string[];
        const relevant = last.meta["relevantCentroid"] as number[];
        const docs = input.documents.map(tokens);
        vocabulary.forEach((term, index) => {
            const mean =
                input.relevant.reduce((sum, document) => sum + docs[document]!.filter((word) => word === term).length, 0) /
                Math.max(1, input.relevant.length);
            expect(relevant[index]).toBeCloseTo(mean, 12);
        });
    });

    it("leaves the ranking unchanged when only alpha is nonzero", () => {
        const frames = collect({ ...input, beta: 0, gamma: 0, alpha: 3 });
        checkFrames(frames);
        const last = frames.at(-1)!;
        expect(last.meta["rankingAfter"]).toEqual(last.meta["rankingBefore"]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
