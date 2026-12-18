/**
 * wordle-solver.test.ts - Independent feedback oracle, entropy cross-check,
 * candidate filtering, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { entropy, feedback, filterCandidates } from "./wordle-solver";
import type { VisualFrame } from "@/types";

const WORDS = (mod.defaultInput as { words: string[] }).words;

/** Independent two-pass oracle using a pool of unconsumed letters. */
function oracle(secret: string, guess: string): number[] {
    const pattern = [0, 0, 0, 0, 0];
    const pool: Array<string | null> = secret.split("");
    for (let i = 0; i < 5; i += 1) {
        if (guess[i] === secret[i]) {
            pattern[i] = 2;
            pool[i] = null;
        }
    }
    for (let i = 0; i < 5; i += 1) {
        if (pattern[i] !== 0) continue;
        const index = pool.indexOf(guess[i] ?? "");
        if (index >= 0) {
            pattern[i] = 1;
            pool[index] = null;
        }
    }
    return pattern;
}

/** Independent entropy from the oracle's buckets. */
function oracleEntropy(guess: string, candidates: string[]): number {
    if (candidates.length === 0) return 0;
    const counts = new Map<string, number>();
    for (const word of candidates) {
        const key = oracle(word, guess).join("");
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let total = 0;
    for (const count of counts.values()) {
        const p = count / candidates.length;
        total -= p * Math.log2(p);
    }
    return total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(6);
        expect(frame.meta["cols"]).toBe(5);
        expect(frame.entities.length).toBe(30);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Wordle solver", () => {
    it("matches the independent oracle on every word pair", () => {
        for (const secret of WORDS) {
            for (const guess of WORDS) {
                expect(feedback(secret, guess)).toEqual(oracle(secret, guess));
            }
        }
        const repeated = feedback("eerie", "there");
        expect(repeated).toEqual(oracle("eerie", "there"));
    });

    it("computes entropy as the oracle does", () => {
        for (const guess of WORDS) {
            expect(entropy(guess, WORDS)).toBeCloseTo(oracleEntropy(guess, WORDS), 12);
            const subset = WORDS.filter((word) => word[0] !== "s");
            expect(entropy(guess, subset)).toBeCloseTo(oracleEntropy(guess, subset), 12);
        }
        expect(entropy("crane", [])).toBe(0);
        expect(entropy("crane", ["crane"])).toBe(0);
    });

    it("filters candidates to exactly the words consistent with a pattern", () => {
        const pattern = oracle("spice", "slate");
        const kept = filterCandidates(WORDS, "slate", pattern);
        expect(kept).toEqual(
            WORDS.filter((word) => oracle(word, "slate").join("") === pattern.join("")),
        );
        expect(kept).toContain("spice");
    });

    it("solves every secret in the dictionary within six attempts", () => {
        for (const secret of WORDS) {
            const frames = [...mod.run({ secret, words: WORDS, maxAttempts: 6 })];
            checkFrames(frames);
            const final = frames[frames.length - 1]!;
            expect(final.meta["solved"]).toBe(true);
            expect(Number(final.meta["attempt"])).toBeLessThanOrEqual(6);
            const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
            expect([...referenced].sort()).toEqual((mod.pseudocode ?? []).map((_, i) => i));
        }
    });

    it("produces identical frames on repeated runs", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
