/**
 * codon-usage-bias.test.ts - Independent codon counting, family totals and RSCU
 * oracle, family-sum invariant, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./codon-usage-bias";

const GENETIC_CODE: Record<string, string> = {
    TTT: "F",
    TTC: "F",
    TTA: "L",
    TTG: "L",
    CTT: "L",
    CTC: "L",
    CTA: "L",
    CTG: "L",
    ATT: "I",
    ATC: "I",
    ATA: "I",
    ATG: "M",
    GTT: "V",
    GTC: "V",
    GTA: "V",
    GTG: "V",
    TCT: "S",
    TCC: "S",
    TCA: "S",
    TCG: "S",
    CCT: "P",
    CCC: "P",
    CCA: "P",
    CCG: "P",
    ACT: "T",
    ACC: "T",
    ACA: "T",
    ACG: "T",
    GCT: "A",
    GCC: "A",
    GCA: "A",
    GCG: "A",
    TAT: "Y",
    TAC: "Y",
    TAA: "*",
    TAG: "*",
    CAT: "H",
    CAC: "H",
    CAA: "Q",
    CAG: "Q",
    AAT: "N",
    AAC: "N",
    AAA: "K",
    AAG: "K",
    GAT: "D",
    GAC: "D",
    GAA: "E",
    GAG: "E",
    TGT: "C",
    TGC: "C",
    TGA: "*",
    TGG: "W",
    CGT: "R",
    CGC: "R",
    CGA: "R",
    CGG: "R",
    AGT: "S",
    AGC: "S",
    AGA: "R",
    AGG: "R",
    GGT: "G",
    GGC: "G",
    GGA: "G",
    GGG: "G",
};

const FAMILY_SIZE = new Map<string, number>();
for (const aminoAcid of Object.values(GENETIC_CODE)) {
    FAMILY_SIZE.set(aminoAcid, (FAMILY_SIZE.get(aminoAcid) ?? 0) + 1);
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

function oracle(sequence: string): {
    counts: Record<string, number>;
    expected: Record<string, number>;
    rscu: Record<string, number>;
} {
    const codons: string[] = [];
    for (let index = 0; index + 3 <= sequence.length; index += 3)
        codons.push(sequence.slice(index, index + 3));
    const counts: Record<string, number> = {};
    for (const codon of codons) counts[codon] = (counts[codon] ?? 0) + 1;
    const familyTotals: Record<string, number> = {};
    for (const [codon, count] of Object.entries(counts)) {
        const aminoAcid = GENETIC_CODE[codon] as string;
        familyTotals[aminoAcid] = (familyTotals[aminoAcid] ?? 0) + count;
    }
    const expected: Record<string, number> = {};
    const rscu: Record<string, number> = {};
    for (const [codon, count] of Object.entries(counts)) {
        const aminoAcid = GENETIC_CODE[codon] as string;
        const exp = (familyTotals[aminoAcid] as number) / (FAMILY_SIZE.get(aminoAcid) as number);
        expected[codon] = exp;
        rscu[codon] = count / exp;
    }
    return { counts, expected, rscu };
}

function finalMeta(frames: VisualFrame[], key: string): Record<string, number> {
    return frames[frames.length - 1]?.meta[key] as Record<string, number>;
}

describe("Codon Usage Bias", () => {
    it("matches an independent count, expectation and RSCU oracle", () => {
        const input = mod.defaultInput as { sequence: string };
        const frames = collect();
        checkFrames(frames, true);
        const expected = oracle(input.sequence);
        const counts = finalMeta(frames, "counts");
        const rscu = finalMeta(frames, "rscu");
        for (const [codon, value] of Object.entries(expected.counts)) {
            expect(counts[codon]).toBe(value);
        }
        for (const [codon, value] of Object.entries(expected.rscu)) {
            expect(rscu[codon]).toBeCloseTo(value, 5);
        }
    });

    it("keeps each family's RSCU values summing to the family size", () => {
        const frames = collect();
        const rscu = finalMeta(frames, "rscu");
        const byFamily = new Map<string, number>();
        for (const [codon, value] of Object.entries(rscu)) {
            const aminoAcid = GENETIC_CODE[codon] as string;
            byFamily.set(aminoAcid, (byFamily.get(aminoAcid) ?? 0) + value);
        }
        for (const [aminoAcid, sum] of byFamily) {
            expect(sum).toBeCloseTo(FAMILY_SIZE.get(aminoAcid) as number, 4);
        }
    });

    it("handles a sequence with no complete codon", () => {
        const frames = collect({ sequence: "AT" });
        checkFrames(frames, false);
        expect(frames[frames.length - 1]?.meta["codons"]).toBe(0);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect());
        const second = JSON.stringify(collect());
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
