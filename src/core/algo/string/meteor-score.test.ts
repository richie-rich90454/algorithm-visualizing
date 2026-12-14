/** Independent greedy alignment oracle, frame shape, coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./meteor-score";
import type { VisualFrame } from "@/types";

function tokenize(text: string): string[] {
    const trimmed = text.trim();
    return trimmed.length === 0 ? [] : trimmed.split(/\s+/);
}

function oracle(candidateText: string, referenceText: string) {
    const candidate = tokenize(candidateText);
    const reference = tokenize(referenceText);
    const claimed = new Set<number>();
    const pairs: Array<[number, number]> = [];
    candidate.forEach((word, index) => {
        const partner = reference.findIndex((other, position) => !claimed.has(position) && other === word);
        if (partner >= 0) {
            claimed.add(partner);
            pairs.push([index, partner]);
        }
    });
    let chunks = 0;
    pairs.forEach(([c, r], k) => {
        const previous = pairs[k - 1];
        if (!previous || c !== previous[0] + 1 || r !== previous[1] + 1) chunks += 1;
    });
    const m = pairs.length;
    const precision = candidate.length === 0 ? 0 : m / candidate.length;
    const recall = reference.length === 0 ? 0 : m / reference.length;
    const fmean = m === 0 ? 0 : (precision * recall) / (0.9 * precision + 0.1 * recall);
    const penalty = m === 0 ? 0 : 0.5 * (chunks / m) ** 3;
    return { pairs, chunks, precision, recall, fmean, penalty, score: fmean * (1 - penalty) };
}

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("METEOR Score", () => {
    const cases: Array<[string, string]> = [
        ["the cat sat on the mat", "the cat is on the mat"],
        ["hello world", "hello world"],
        ["one two three", "four five six"],
        ["a b a b", "b a b a"],
        ["", "anything"],
        ["the the the", "the"],
    ];

    for (const [candidate, reference] of cases) {
        it(`scores "${candidate}" against "${reference}"`, () => {
            const frames = [...mod.run({ candidate, reference })];
            checkFrames(frames);
            const final = frames[frames.length - 1] as VisualFrame;
            const expected = oracle(candidate, reference);
            expect(final.meta["matches"]).toEqual(expected.pairs);
            expect(final.meta["chunks"]).toBe(expected.chunks);
            expect(final.meta["precision"] as number).toBeCloseTo(expected.precision, 12);
            expect(final.meta["recall"] as number).toBeCloseTo(expected.recall, 12);
            expect(final.meta["fmean"] as number).toBeCloseTo(expected.fmean, 12);
            expect(final.meta["penalty"] as number).toBeCloseTo(expected.penalty, 12);
            expect(final.meta["score"] as number).toBeCloseTo(expected.score, 12);
            expect(final.meta["score"] as number).toBeGreaterThanOrEqual(0);
            expect(final.meta["score"] as number).toBeLessThanOrEqual(1);
        });
    }

    it("references every pseudocode line on the default input", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("applies the fragmentation penalty even to one exact word", () => {
        const frames = [...mod.run({ candidate: "same", reference: "same" })];
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["chunks"]).toBe(1);
        expect(final.meta["penalty"]).toBeCloseTo(0.5, 12);
        expect(final.meta["score"] as number).toBeCloseTo(0.5, 12);
    });

    it("keeps a long identical sentence near 1", () => {
        const frames = [...mod.run({ candidate: "a b c d", reference: "a b c d" })];
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["chunks"]).toBe(1);
        expect(final.meta["score"] as number).toBeCloseTo(1 - 0.5 / 64, 12);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
