/**
 * neural-collaborative-filtering.test.ts - Independent NeuMF forward pass, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./neural-collaborative-filtering";
import type { VisualFrame } from "@/types";

interface Item {
    label: string;
    embedding: [number, number];
}

interface NcfInput {
    userEmbedding: [number, number];
    items: Item[];
    gmfWeights: [number, number];
    W1: number[][];
    b1: number[];
    w2: number[];
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

/** Independent NeuMF forward pass from the definition. */
function reference(input: NcfInput): number[] {
    const [p0, p1] = input.userEmbedding;
    return input.items.map((item) => {
        const [q0, q1] = item.embedding;
        const gmf = p0 * q0 * input.gmfWeights[0] + p1 * q1 * input.gmfWeights[1];
        const z = [p0, p1, q0, q1];
        const hidden = input.W1.map(
            (row, r) => Math.max(0, row.reduce((acc, w, c) => acc + w * z[c]!, 0) + input.b1[r]!),
        );
        const mlp = hidden.reduce((acc, value, r) => acc + value * input.w2[r]!, 0);
        return sigmoid(gmf + mlp);
    });
}

function checkFrames(frames: VisualFrame[], itemCount: number, pseudoLength: number): void {
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(itemCount * 6);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudoLength);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < pseudoLength; line += 1) expect(seen.has(line)).toBe(true);
}

describe("NeuralCollaborativeFiltering", () => {
    it("matches an independent NeuMF forward pass on the default input", () => {
        const input = mod.defaultInput as NcfInput;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.items.length, mod.pseudocode?.length ?? 0);
        const expected = reference(input);
        const actual = frames[frames.length - 1]?.meta["scores"] as number[];
        expect(actual.length).toBe(expected.length);
        for (let i = 0; i < expected.length; i += 1) expect(actual[i]).toBeCloseTo(expected[i]!, 12);
    });

    it("ranks items by descending fused score", () => {
        const input = mod.defaultInput as NcfInput;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!;
        const scores = final.meta["scores"] as number[];
        const ranking = final.meta["ranking"] as string[];
        const labels = input.items.map((item) => item.label);
        const expected = labels
            .map((label, index) => ({ label, score: scores[index]! }))
            .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
            .map((entry) => entry.label);
        expect(ranking).toEqual(expected);
        expect(final.meta["topItem"]).toBe(expected[0]);
    });

    it("produces identical frames on repeated runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
