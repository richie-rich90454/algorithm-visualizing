/**
 * ranknet-pairwise-ranking.test.ts - Independent sigmoid, target, ranking, and
 * accuracy recomputation, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ranknet-pairwise-ranking";
import type { VisualFrame } from "@/types";

interface Doc {
    features: number[];
    relevance: number;
}

interface Input {
    docs: Doc[];
    lr: number;
    epochs: number;
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function checkFrames(frames: VisualFrame[], docs: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(docs);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("RankNetPairwiseRanking", () => {
    it("uses the logistic probability and the correct pairwise target", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.docs.length);

        let pairs = 0;
        for (const frame of frames) {
            if (typeof frame.meta["p"] !== "number" || typeof frame.meta["si"] !== "number") continue;
            const i = Number(frame.meta["i"]);
            const j = Number(frame.meta["j"]);
            const expected = sigmoid(Number(frame.meta["si"]) - Number(frame.meta["sj"]));
            expect(Number(frame.meta["p"])).toBeCloseTo(expected, 9);
            if (typeof frame.meta["target"] === "number") {
                const relI = input.docs[i]?.relevance ?? 0;
                const relJ = input.docs[j]?.relevance ?? 0;
                expect(Number(frame.meta["target"])).toBe(relI > relJ ? 1 : 0);
            }
            pairs += 1;
        }
        expect(pairs).toBeGreaterThan(0);
    });

    it("reports a ranking and accuracy consistent with its final scores", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const scores = final?.["scores"] as number[];
        const ranking = final?.["ranking"] as number[];
        const expectedRanking = input.docs
            .map((_, i) => i)
            .sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
        expect(ranking).toEqual(expectedRanking);

        let correct = 0;
        let total = 0;
        for (let i = 0; i < input.docs.length; i += 1) {
            for (let j = i + 1; j < input.docs.length; j += 1) {
                const relI = input.docs[i]?.relevance ?? 0;
                const relJ = input.docs[j]?.relevance ?? 0;
                if (relI === relJ) continue;
                total += 1;
                if (((scores[i] ?? 0) > (scores[j] ?? 0)) === relI > relJ) correct += 1;
            }
        }
        expect(Number(final?.["accuracy"])).toBeCloseTo(total === 0 ? 1 : correct / total, 12);
    });

    it("reduces the pairwise loss over the epochs", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const losses = frames[frames.length - 1]?.meta["epochLosses"] as number[];
        expect(losses.length).toBeGreaterThan(1);
        expect(losses[losses.length - 1] ?? Infinity).toBeLessThan(losses[0] ?? 0);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
