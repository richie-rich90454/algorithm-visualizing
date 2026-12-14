/**
 * zuker-rna-folding.test.ts - Exhaustive structure enumeration with an
 * independent loop-energy evaluator, frame shape, full pseudocode coverage,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./zuker-rna-folding";

const MIN_HAIRPIN = 3;
const MULTI_CLOSING = 6;
const MULTI_BRANCH = 2;
const MULTI_UNPAIRED = 1;

type Pair = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function canPair(a: string, b: string): boolean {
    const complement: Record<string, string> = { A: "U", U: "A", G: "C", C: "G" };
    if (complement[a] === b) {
        return true;
    }
    return (a === "G" && b === "U") || (a === "U" && b === "G");
}

function stackEnergy(a: string, b: string): number {
    if ((a === "G" && b === "C") || (a === "C" && b === "G")) {
        return -3;
    }
    return -2;
}

function loopEnergy(left: number, right: number): number {
    if (left === 0 || right === 0) {
        return 5 + left + right;
    }
    return 4 + left + right;
}

/** Every non-crossing matching with hairpin loops of at least three bases. */
function structures(seq: string, i: number, j: number): Pair[][] {
    if (i > j) {
        return [[]];
    }
    const out: Pair[][] = structures(seq, i + 1, j);
    for (let k = i + MIN_HAIRPIN + 1; k <= j; k += 1) {
        if (!canPair(seq[i] as string, seq[k] as string)) {
            continue;
        }
        for (const left of structures(seq, i + 1, k - 1)) {
            for (const right of structures(seq, k + 1, j)) {
                out.push([[i, k], ...left, ...right]);
            }
        }
    }
    return out;
}

/** Independent energy evaluation of one structure by loop decomposition. */
function energy(seq: string, pairs: Pair[]): number {
    let total = 0;
    for (const [i, j] of pairs) {
        const children = pairs.filter(
            ([a, b]) =>
                a > i &&
                b < j &&
                !pairs.some(([c, d]) => c > i && c < a && b < d && d < j),
        );
        if (children.length === 0) {
            total += 4 + (j - i - 1);
        } else if (children.length === 1) {
            const [a, b] = children[0] as Pair;
            const left = a - i - 1;
            const right = j - b - 1;
            total += left === 0 && right === 0 ? stackEnergy(seq[i] as string, seq[j] as string) : loopEnergy(left, right);
        } else {
            const covered = children.reduce((sum, [a, b]) => sum + (b - a + 1), 0);
            const unpaired = j - i - 1 - covered;
            total += MULTI_CLOSING + MULTI_BRANCH * children.length + MULTI_UNPAIRED * unpaired;
        }
    }
    return total;
}

function brute(seq: string): number {
    let best = Number.POSITIVE_INFINITY;
    for (const structure of structures(seq, 0, seq.length - 1)) {
        best = Math.min(best, energy(seq, structure));
    }
    return best;
}

function answer(input: unknown): number {
    const frames = collect(input);
    return Number(frames[frames.length - 1]?.meta["energy"]);
}

describe("ZukerRnaFolding", () => {
    const sequences = ["GCACGUAC", "GCAAAC", "GGGAAACCC", "AAAA", "GCAU", ""];

    it("matches exhaustive structure enumeration", () => {
        for (const sequence of sequences) {
            expect(answer({ sequence })).toBe(brute(sequence));
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
