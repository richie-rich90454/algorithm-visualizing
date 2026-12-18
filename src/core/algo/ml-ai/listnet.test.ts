/** listnet.test.ts - Independent listwise oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./listnet";
import type { VisualFrame } from "@/types";

interface Doc {
    features: [number, number];
    grade: number;
}
interface Input {
    documents: Doc[];
    steps: number;
    learningRate: number;
    seed: number;
}

function rng(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function softmax(values: number[]): number[] {
    const max = Math.max(...values);
    const e = values.map((value) => Math.exp(value - max));
    const total = e.reduce((sum, value) => sum + value, 0);
    return e.map((value) => value / total);
}

/** Independent ListNet training. */
function oracle(input: Input): { weights: number[]; ranking: number[] } {
    const random = rng(input.seed);
    const weights = [(random() * 2 - 1) * 0.5, (random() * 2 - 1) * 0.5];
    const target = softmax(input.documents.map((document) => document.grade));
    for (let round = 0; round < input.steps; round += 1) {
        const scores = input.documents.map(
            (document) => weights[0]! * document.features[0] + weights[1]! * document.features[1],
        );
        const predicted = softmax(scores);
        for (let feature = 0; feature < 2; feature += 1) {
            const gradient = input.documents.reduce(
                (sum, document, index) =>
                    sum + (predicted[index]! - target[index]!) * document.features[feature]!,
                0,
            );
            weights[feature] = weights[feature]! - input.learningRate * gradient;
        }
    }
    const scores = input.documents.map(
        (document) => weights[0]! * document.features[0] + weights[1]! * document.features[1],
    );
    const ranking = scores
        .map((score, index) => ({ score, index }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map((entry) => entry.index);
    return { weights, ranking };
}

function checkFrames(frames: VisualFrame[], documents: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(documents);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber!);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("ListNet", () => {
    it("matches an independent listwise oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.documents.length);
        const expected = oracle(input);
        const final = frames[frames.length - 1]!.meta;
        (final["weights"] as number[]).forEach((value, index) =>
            expect(value).toBeCloseTo(expected.weights[index]!, 9),
        );
        expect(final["ranking"]).toEqual(expected.ranking);

        const target = softmax(input.documents.map((document) => document.grade));
        for (const frame of frames.filter((entry) => entry.meta["loss"] !== undefined)) {
            const predicted = frame.meta["predicted"] as number[];
            const expectedLoss = -target.reduce(
                (sum, value, index) => sum + value * Math.log(Math.max(1e-12, predicted[index]!)),
                0,
            );
            expect(frame.meta["loss"] as number).toBeCloseTo(expectedLoss, 9);
        }
    });

    it("keeps both distributions normalized", () => {
        const input = mod.defaultInput as Input;
        for (const frame of mod.run(input)) {
            for (const key of ["predicted", "target"]) {
                if (Array.isArray(frame.meta[key])) {
                    const values = frame.meta[key] as number[];
                    expect(values.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 9);
                    expect(values.every((value) => value > 0)).toBe(true);
                }
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["weights"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["weights"]);
        expect(first).toEqual(second);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
