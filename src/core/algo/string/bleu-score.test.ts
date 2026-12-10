/**
 * bleu-score.test.ts
 * The module's score is compared with an independent BLEU implementation that
 * groups sorted n-gram runs instead of using count maps, plus score properties,
 * frame-shape, determinism, and termination invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bleu-score";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function score(candidate: string, references: string[]): number {
    const all = frames({ candidate, references });
    return all[all.length - 1]!.meta["bleu"] as number;
}

function tokens(text: string): string[] {
    return text.toLowerCase().split(/\s+/).filter(Boolean);
}

function grams(list: string[], n: number): string[] {
    const out: string[] = [];
    for (let i = 0; i + n <= list.length; i += 1) out.push(list.slice(i, i + n).join(" "));
    return out;
}

/** Group a sorted list into [value, count] runs. */
function runs(sorted: string[]): Array<[string, number]> {
    const out: Array<[string, number]> = [];
    for (const item of sorted) {
        const last = out[out.length - 1];
        if (last !== undefined && last[0] === item) last[1] += 1;
        else out.push([item, 1]);
    }
    return out;
}

/** Independent reference using sorted runs and pairwise clipping. */
function referenceBleu(candidate: string, references: string[]): number {
    const cand = tokens(candidate);
    const refs = references.map(tokens);
    if (cand.length === 0) return 0;
    const logPrecisions: number[] = [];
    for (let n = 1; n <= 4; n += 1) {
        const candRuns = runs(grams(cand, n).sort());
        const total = candRuns.reduce((sum, [, count]) => sum + count, 0);
        if (total === 0) return 0;
        const refMaps = refs.map((reference) => new Map(runs(grams(reference, n).sort())));
        let clipped = 0;
        for (const [gram, count] of candRuns) {
            let best = 0;
            for (const map of refMaps) best = Math.max(best, map.get(gram) ?? 0);
            clipped += Math.min(count, best);
        }
        if (clipped === 0) return 0;
        logPrecisions.push(Math.log(clipped / total));
    }
    const referenceLength = refs
        .map((reference) => reference.length)
        .sort((a, b) => Math.abs(a - cand.length) - Math.abs(b - cand.length) || a - b)[0]!;
    const brevity =
        cand.length > referenceLength ? 1 : Math.exp(1 - referenceLength / cand.length);
    return brevity * Math.exp(logPrecisions.reduce((sum, value) => sum + value, 0) / 4);
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("BLEU Score", () => {
    it("matches the independent reference on seeded random sentences", () => {
        let seed = 555;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const vocabulary = ["the", "cat", "sat", "on", "a", "mat", "dog", "ran"];
        const sentence = (): string => {
            const length = rand() % 8;
            return Array.from({ length }, () => vocabulary[rand() % vocabulary.length]).join(" ");
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const candidate = sentence();
            const references = Array.from({ length: 1 + (rand() % 2) }, sentence);
            expect(score(candidate, references), JSON.stringify({ candidate, references })).toBeCloseTo(
                referenceBleu(candidate, references),
                10,
            );
        }
    });

    it("satisfies score properties", () => {
        const sentence = "the cat sat on the mat";
        expect(score(sentence, [sentence])).toBeCloseTo(1, 10);
        expect(score("", [sentence])).toBe(0);
        expect(score(sentence, [])).toBe(0);
        expect(score("the", [sentence])).toBeLessThanOrEqual(1);
        expect(score(sentence, [sentence])).toBeGreaterThanOrEqual(score(sentence, ["a dog"]));
        for (const candidate of ["a", sentence, "the cat", "x y z w q"]) {
            const value = score(candidate, [sentence]);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        }
    });

    it("is case-insensitive and whitespace-tolerant", () => {
        expect(score("The  Cat", ["the cat"])).toBeCloseTo(score("the cat", ["the cat"]), 10);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(60);
        }
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        for (const odd of [null, undefined, {}, { candidate: 1, references: "x" }, { references: [1, "a"] }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
