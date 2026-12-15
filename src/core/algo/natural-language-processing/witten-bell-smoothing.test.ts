/**
 * witten-bell-smoothing.test.ts - Independent count-table and formula oracle,
 * normalization, backoff and seen-word cases, empty context, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./witten-bell-smoothing";
import type { VisualFrame } from "@/types";

interface Input {
    corpus: string[];
    context: string;
    query: string;
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent oracle built from plain objects instead of maps. */
function oracle(task: Input): {
    successors: Record<string, number>;
    escape: number;
    p1: number;
    pQuery: number;
    seen: boolean;
} {
    const unigram: Record<string, number> = {};
    const bigram: Record<string, number> = {};
    task.corpus.forEach((token, index) => {
        unigram[token] = (unigram[token] ?? 0) + 1;
        const next = task.corpus[index + 1];
        if (next !== undefined) bigram[`${token} ${next}`] = (bigram[`${token} ${next}`] ?? 0) + 1;
    });
    const n = task.corpus.length;
    const vocab = Object.keys(unigram).length;
    const successors: Record<string, number> = {};
    let total = 0;
    for (const [pair, count] of Object.entries(bigram)) {
        const [left, right] = pair.split(" ");
        if (left === task.context) {
            successors[right as string] = (successors[right as string] ?? 0) + count;
            total += count;
        }
    }
    const types = Object.keys(successors).length;
    const denominator = total + types;
    const escape = denominator > 0 ? types / denominator : 0;
    const p1 = (unigram[task.query] ?? 0) / (n + vocab);
    const seenCount = successors[task.query] ?? 0;
    const seen = seenCount > 0;
    const pQuery = denominator > 0 ? (seen ? seenCount / denominator : escape * p1) : 0;
    return { successors, escape, p1, pQuery, seen };
}

describe("Witten-Bell smoothing", () => {
    it("matches the independent count and formula oracle", () => {
        const expected = oracle(input);
        const last = framesOf().at(-1)!;
        expect(last.meta["escape"] as number).toBeCloseTo(expected.escape, 6);
        expect(last.meta["unigramProb"] as number).toBeCloseTo(expected.p1, 6);
        expect(last.meta["queryProb"] as number).toBeCloseTo(expected.pQuery, 6);
        expect(last.meta["seen"]).toBe(expected.seen);

        const reported = new Map(
            (last.meta["successors"] as string[]).map((entry) => {
                const [word, count, prob] = entry.split(":");
                return [word as string, { count: Number(count), prob: Number(prob) }];
            }),
        );
        for (const [word, count] of Object.entries(expected.successors)) {
            expect(reported.get(word)?.count).toBe(count);
        }
    });

    it("normalizes: successor probabilities plus the escape mass sum to one", () => {
        const last = framesOf().at(-1)!;
        const successors = last.meta["successors"] as string[];
        const total = successors.reduce((sum, entry) => sum + Number(entry.split(":")[2]), 0);
        expect(total + (last.meta["escape"] as number)).toBeCloseTo(1, 5);
    });

    it("uses the seen count when the query followed the context", () => {
        const last = framesOf({ ...input, query: "cat" }).at(-1)!;
        expect(last.meta["seen"]).toBe(true);
        const oracleValue = oracle({ ...input, query: "cat" });
        expect(last.meta["queryProb"] as number).toBeCloseTo(oracleValue.pQuery, 6);
    });

    it("backs off to the unigram model for an unseen query", () => {
        const last = framesOf({ ...input, query: "sat" }).at(-1)!;
        expect(last.meta["seen"]).toBe(false);
        expect(last.meta["queryProb"] as number).toBeCloseTo(
            (last.meta["escape"] as number) * (last.meta["unigramProb"] as number),
            6,
        );
    });

    it("handles a context that never occurs", () => {
        const last = framesOf({ ...input, context: "zebra" }).at(-1)!;
        expect(last.meta["contextTypes"]).toBe(0);
        expect(last.meta["escape"]).toBe(0);
        expect(last.meta["queryProb"]).toBe(0);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_unused, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
