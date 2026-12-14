/**
 * textrank.test.ts - Independent graph construction and PageRank power
 * iteration, score invariants, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./textrank";
import type { VisualFrame } from "@/types";

interface Input {
    text: string;
    window: number;
    damping: number;
}

const input = mod.defaultInput as Input;

function framesOf(): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(): Record<string, unknown> {
    return framesOf().at(-1)!.meta as Record<string, unknown>;
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Rebuild the co-occurrence graph straight from the token stream. */
function oracleGraph(tokens: string[], window: number): { words: string[]; weights: Map<string, number> } {
    const weights = new Map<string, number>();
    for (let i = 0; i < tokens.length; i += 1) {
        for (let j = i + 1; j <= Math.min(i + window, tokens.length - 1); j += 1) {
            const a = tokens[i] as string;
            const b = tokens[j] as string;
            if (a === b) continue;
            const key = pairKey(a, b);
            weights.set(key, (weights.get(key) ?? 0) + 1);
        }
    }
    return { words: [...new Set(tokens)].sort(), weights };
}

/** Independent PageRank by dense power iteration. */
function oracleScores(words: string[], weights: Map<string, number>, damping: number): number[] {
    const n = words.length;
    const matrix = words.map((a) => words.map((b) => weights.get(pairKey(a, b)) ?? 0));
    const out = matrix.map((row) => row.reduce((sum, value) => sum + value, 0));
    let score = words.map(() => 1 / n);
    for (let iteration = 0; iteration < 2000; iteration += 1) {
        const next = words.map((_, i) => {
            let inflow = 0;
            for (let j = 0; j < n; j += 1) {
                const w = matrix[j]?.[i] ?? 0;
                const degree = out[j] ?? 0;
                if (w > 0 && degree > 0) inflow += (w / degree) * (score[j] as number);
            }
            return (1 - damping) / n + damping * inflow;
        });
        const delta = Math.max(...next.map((value, i) => Math.abs(value - (score[i] as number))));
        score = next;
        if (delta < 1e-13) break;
    }
    return score;
}

describe("TextRank keyword extraction", () => {
    it("builds the co-occurrence graph independently", () => {
        const meta = finalMeta();
        const tokens = meta["tokens"] as string[];
        const { words, weights } = oracleGraph(tokens, input.window);
        expect(meta["words"]).toEqual(words);
        expect(meta["pairs"]).toEqual(
            [...weights.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, value]) => `${key}:${value}`),
        );
    });

    it("matches an independent PageRank fixed point", () => {
        const meta = finalMeta();
        const tokens = meta["tokens"] as string[];
        const { words, weights } = oracleGraph(tokens, input.window);
        const expected = oracleScores(words, weights, input.damping);
        const scores = meta["scores"] as number[];
        expect(scores.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 6);
        scores.forEach((value, index) => {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeCloseTo(expected[index] as number, 6);
        });
    });

    it("removes stopwords and ranks by score with alphabetical ties", () => {
        const meta = finalMeta();
        const words = meta["words"] as string[];
        const scores = meta["scores"] as number[];
        for (const stopword of ["the", "on", "and", "of"]) expect(words).not.toContain(stopword);
        const expected = words
            .map((word, index) => ({ word, score: scores[index] as number }))
            .sort((a, b) => b.score - a.score || (a.word < b.word ? -1 : 1))
            .map((entry) => entry.word);
        expect(meta["ranking"]).toEqual(expected);
    });

    it("emits well-formed graph frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            expect(frame.meta["damping"]).toBe(input.damping);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
