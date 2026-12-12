/**
 * tf-idf-weighting.test.ts - Independent TF-IDF oracle, idf monotonicity,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tf-idf-weighting";
import type { VisualFrame } from "@/types";

interface Input {
    documents: string[];
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent reimplementation of the TF-IDF definition. */
function reference(documents: string[]): { vocabulary: string[]; idf: number[]; weights: number[][] } {
    const tokenized: string[][] = documents.map((document) => document.toLowerCase().match(/[a-z0-9']+/g) ?? []);
    const vocabulary = [...new Set(tokenized.flat())].sort();
    const N = documents.length;
    const df = vocabulary.map((term) => tokenized.filter((tokens) => tokens.includes(term)).length);
    const idf = df.map((count) => Math.log((1 + N) / (1 + count)) + 1);
    const weights = tokenized.map((tokens) => vocabulary.map((term, c) => {
        const tf = tokens.length === 0 ? 0 : tokens.filter((token) => token === term).length / tokens.length;
        return tf * (idf[c] ?? 0);
    }));
    return { vocabulary, idf, weights };
}

describe("TF-IDF Weighting", () => {
    const input = mod.defaultInput as Input;
    const expected = reference(input.documents);

    it("matches the independently computed weight matrix", () => {
        const meta = framesOf(input).at(-1)!.meta;
        expect(meta["vocabulary"]).toEqual(expected.vocabulary);
        const matrix = meta["weightMatrix"] as number[][];
        expected.weights.forEach((row, r) => {
            row.forEach((value, c) => {
                expect(matrix[r]![c]).toBeCloseTo(value, 12);
            });
        });
    });

    it("keeps idf strictly decreasing in document frequency", () => {
        const meta = framesOf(input).at(-1)!.meta;
        const idf = meta["idf"] as number[];
        expect(idf).toEqual(expected.idf);
        for (let a = 0; a < idf.length; a += 1) {
            for (let b = 0; b < idf.length; b += 1) {
                const dfa = expected.vocabulary[a] !== undefined
                    ? input.documents.filter((d) => d.split(" ").includes(expected.vocabulary[a]!)).length
                    : 0;
                const dfb = expected.vocabulary[b] !== undefined
                    ? input.documents.filter((d) => d.split(" ").includes(expected.vocabulary[b]!)).length
                    : 0;
                if (dfa < dfb) {
                    expect(idf[a]!).toBeGreaterThan(idf[b]!);
                }
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = framesOf(input);
        const V = expected.vocabulary.length;
        const D = input.documents.length;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(D * V);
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
