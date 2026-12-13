/**
 * codon-optimization-dp.test.ts - Exhaustive enumeration as an independent
 * oracle, plus frame shape, line coverage, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./codon-optimization-dp";

interface Model {
    protein: string[];
    codonTable: Record<string, string[]>;
    codonWeights: Record<string, number>;
    repeatPenalty: number;
}

const model: Model = {
    protein: ["A", "K", "G", "L"],
    codonTable: {
        A: ["GCT", "GCC"],
        K: ["AAA", "AAG"],
        G: ["GGT", "GGC"],
        L: ["TTA", "TTG", "CTG"],
    },
    codonWeights: {
        GCT: 0.7,
        GCC: 0.9,
        AAA: 0.8,
        AAG: 0.6,
        GGT: 0.8,
        GGC: 0.9,
        TTA: 0.3,
        TTG: 0.5,
        CTG: 1,
    },
    repeatPenalty: 0.4,
};

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every codon combination and keep the best-scoring sequence. */
function bruteForce(m: Model): { score: number; codons: string[] } {
    let best = Number.NEGATIVE_INFINITY;
    let bestCodons: string[] = [];
    const walk = (index: number, previous: string, score: number, chosen: string[]): void => {
        if (index === m.protein.length) {
            if (score > best) {
                best = score;
                bestCodons = [...chosen];
            }
            return;
        }
        const options = m.codonTable[m.protein[index] ?? ""] ?? [];
        for (const codon of options) {
            const step = (m.codonWeights[codon] ?? 0) - (previous === codon ? m.repeatPenalty : 0);
            chosen.push(codon);
            walk(index + 1, codon, score + step, chosen);
            chosen.pop();
        }
    };
    walk(0, "", 0, []);
    return { score: best, codons: bestCodons };
}

describe("Codon Optimization", () => {
    it("matches exhaustive enumeration on a small protein", () => {
        const expected = bruteForce(model);
        const last = frames(model).at(-1);
        expect(Number(last?.meta.score)).toBeCloseTo(expected.score, 9);
        expect(last?.meta.codons).toEqual(expected.codons);
    });

    it("runs the default input", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(5);
        expect(Number(all.at(-1)?.meta.score)).toBeTypeOf("number");
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(10);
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
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
