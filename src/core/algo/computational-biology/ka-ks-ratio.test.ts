/**
 * ka-ks-ratio.test.ts - Independent brute-force oracle for Nei-Gojobori site
 * and difference counts, plus frame shape, line coverage, determinism, and
 * termination checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ka-ks-ratio";

const CODE: Record<string, string> = {
    TTT: "F", TTC: "F", TTA: "L", TTG: "L", CTT: "L", CTC: "L", CTA: "L", CTG: "L",
    ATT: "I", ATC: "I", ATA: "I", ATG: "M", GTT: "V", GTC: "V", GTA: "V", GTG: "V",
    TCT: "S", TCC: "S", TCA: "S", TCG: "S", CCT: "P", CCC: "P", CCA: "P", CCG: "P",
    ACT: "T", ACC: "T", ACA: "T", ACG: "T", GCT: "A", GCC: "A", GCA: "A", GCG: "A",
    TAT: "Y", TAC: "Y", TAA: "*", TAG: "*", CAT: "H", CAC: "H", CAA: "Q", CAG: "Q",
    AAT: "N", AAC: "N", AAA: "K", AAG: "K", GAT: "D", GAC: "D", GAA: "E", GAG: "E",
    TGT: "C", TGC: "C", TGA: "*", TGG: "W", CGT: "R", CGC: "R", CGA: "R", CGG: "R",
    AGT: "S", AGC: "S", AGA: "R", AGG: "R", GGT: "G", GGC: "G", GGA: "G", GGG: "G",
};
const BASES = ["A", "C", "G", "T"];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function sites(codon: string): { syn: number; non: number } {
    let syn = 0;
    for (let position = 0; position < 3; position += 1) {
        for (const base of BASES) {
            if (base === codon[position]) continue;
            const neighbor = codon.slice(0, position) + base + codon.slice(position + 1);
            if (CODE[neighbor] === CODE[codon]) syn += 1 / 3;
        }
    }
    return { syn, non: 3 - syn };
}

function orderings(values: number[]): number[][] {
    if (values.length === 0) return [[]];
    const result: number[][] = [];
    for (let index = 0; index < values.length; index += 1) {
        const rest = [...values.slice(0, index), ...values.slice(index + 1)];
        for (const tail of orderings(rest)) result.push([values[index] as number, ...tail]);
    }
    return result;
}

function differences(from: string, to: string): { syn: number; non: number } {
    const diffs = [0, 1, 2].filter((position) => from[position] !== to[position]);
    if (diffs.length === 0) return { syn: 0, non: 0 };
    let synTotal = 0;
    let nonTotal = 0;
    let valid = 0;
    for (const order of orderings(diffs)) {
        let current = from;
        let syn = 0;
        let non = 0;
        let ok = true;
        for (const position of order) {
            const next = current.slice(0, position) + to[position] + current.slice(position + 1);
            if (CODE[next] === "*" && CODE[current] !== "*") {
                ok = false;
                break;
            }
            if (CODE[next] === CODE[current]) syn += 1;
            else non += 1;
            current = next;
        }
        if (ok) {
            synTotal += syn;
            nonTotal += non;
            valid += 1;
        }
    }
    return valid === 0 ? { syn: 0, non: 0 } : { syn: synTotal / valid, non: nonTotal / valid };
}

function oracle(seqA: string, seqB: string): { S: number; N: number; Sd: number; Nd: number } {
    const codons = seqA.length / 3;
    let S = 0;
    let N = 0;
    for (const sequence of [seqA, seqB]) {
        for (let index = 0; index < codons; index += 1) {
            const counts = sites(sequence.slice(index * 3, index * 3 + 3));
            S += counts.syn / 2;
            N += counts.non / 2;
        }
    }
    let Sd = 0;
    let Nd = 0;
    for (let index = 0; index < codons; index += 1) {
        const counts = differences(seqA.slice(index * 3, index * 3 + 3), seqB.slice(index * 3, index * 3 + 3));
        Sd += counts.syn;
        Nd += counts.non;
    }
    return { S, N, Sd, Nd };
}

const near = (actual: unknown, expected: number): boolean => Math.abs(Number(actual) - expected) < 1e-6;

function checkFrames(frames: VisualFrame[], length: number): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(length * 2);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(length);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Ka/Ks Ratio", () => {
    const input = mod.defaultInput as { seqA: string; seqB: string };

    it("matches the independent brute-force oracle", () => {
        const frames = collect();
        checkFrames(frames, input.seqA.length);
        const last = frames.at(-1)!;
        const expected = oracle(input.seqA, input.seqB);
        expect(near(last.meta["S"], expected.S)).toBe(true);
        expect(near(last.meta["N"], expected.N)).toBe(true);
        expect(near(last.meta["Sd"], expected.Sd)).toBe(true);
        expect(near(last.meta["Nd"], expected.Nd)).toBe(true);
    });

    it("keeps S + N equal to three times the codon count", () => {
        const last = collect().at(-1)!;
        const codons = input.seqA.length / 3;
        expect(near(Number(last.meta["S"]) + Number(last.meta["N"]), codons * 3)).toBe(true);
    });

    it("reports zero differences for identical sequences", () => {
        const last = collect({ seqA: "ATGAAA", seqB: "ATGAAA" }).at(-1)!;
        expect(last.meta["Sd"]).toBe(0);
        expect(last.meta["Nd"]).toBe(0);
        expect(last.meta["ratio"]).toBeNull();
    });

    it("falls back to the default on unusable input", () => {
        const frames = collect({ seqA: "NNN", seqB: "???" });
        checkFrames(frames, input.seqA.length);
        expect(frames.at(-1)!.meta["S"]).toBe(collect().at(-1)!.meta["S"]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.seqA.length);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
