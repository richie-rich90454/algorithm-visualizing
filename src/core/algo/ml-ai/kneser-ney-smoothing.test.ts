/**
 * kneser-ney-smoothing.test.ts - Independent Kneser-Ney reference, normalization,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./kneser-ney-smoothing";
import type { VisualFrame } from "@/types";

const START = "<s>";
const END = "</s>";

interface Input {
    corpus: string[];
    discount: number;
}

/** Straightforward map-based reimplementation of bigram Kneser-Ney. */
function reference(input: Input): Map<string, number[]> {
    const tokens = [START, ...input.corpus, END];
    const vocabulary = Array.from(new Set(tokens.slice(1))).sort();
    const counts = new Map<string, Map<string, number>>();
    const totals = new Map<string, number>();
    const continuation = new Map<string, number>();
    const pairs = new Set<string>();

    for (let i = 1; i < tokens.length; i += 1) {
        const context = tokens[i - 1]!;
        const word = tokens[i]!;
        const row = counts.get(context) ?? new Map<string, number>();
        row.set(word, (row.get(word) ?? 0) + 1);
        counts.set(context, row);
        totals.set(context, (totals.get(context) ?? 0) + 1);
        const key = `${context}|${word}`;
        if (!pairs.has(key)) {
            pairs.add(key);
            continuation.set(word, (continuation.get(word) ?? 0) + 1);
        }
    }

    const totalContinuation = pairs.size;
    const lower = vocabulary.map((word) => {
        const lambda = (input.discount * continuation.size) / totalContinuation;
        return (
            Math.max((continuation.get(word) ?? 0) - input.discount, 0) / totalContinuation +
            lambda / vocabulary.length
        );
    });

    const result = new Map<string, number[]>();
    for (const context of Array.from(totals.keys()).sort()) {
        const row = counts.get(context)!;
        const total = totals.get(context)!;
        const lambda = (input.discount * row.size) / total;
        const interpolated = vocabulary.map((word, index) => {
            const discounted = Math.max((row.get(word) ?? 0) - input.discount, 0) / total;
            return discounted + lambda * (lower[index] ?? 0);
        });
        const sum = interpolated.reduce((acc, value) => acc + value, 0);
        result.set(
            context,
            interpolated.map((value) => value / sum),
        );
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
}

describe("Kneser-Ney smoothing", () => {
    it("matches an independent bigram Kneser-Ney implementation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);

        const expected = reference(input);
        const normalized = frames.filter(
            (frame) =>
                frame.codeLineNumber === 5 &&
                typeof frame.meta["context"] === "string" &&
                typeof frame.meta["sum"] === "number",
        );
        expect(normalized.length).toBe(expected.size);

        for (const frame of normalized) {
            const context = frame.meta["context"] as string;
            const actual = frame.meta["probabilities"] as number[];
            const wanted = expected.get(context)!;
            expect(actual).toHaveLength(wanted.length);
            for (let i = 0; i < wanted.length; i += 1) {
                expect(actual[i]!).toBeCloseTo(wanted[i]!, 5);
            }
        }
    });

    it("produces normalized nonnegative distributions for every context", () => {
        const frames = [...mod.run({ corpus: ["a", "b", "a", "b", "a"], discount: 0.5 })];
        checkFrames(frames);
        const normalized = frames.filter(
            (frame) => frame.codeLineNumber === 5 && typeof frame.meta["sum"] === "number",
        );
        expect(normalized.length).toBeGreaterThan(0);
        for (const frame of normalized) {
            const probabilities = frame.meta["probabilities"] as number[];
            const sum = probabilities.reduce((acc, value) => acc + value, 0);
            expect(sum).toBeCloseTo(1, 5);
            expect(probabilities.every((value) => value >= 0)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("handles an empty corpus without throwing", () => {
        const frames = [...mod.run({ corpus: [], discount: 0.5 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(final.codeLineNumber).toBe(6);
    });
});
