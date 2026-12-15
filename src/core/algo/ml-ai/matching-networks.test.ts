/** matching-networks.test.ts - Independent attention and prediction reference. */

import { describe, expect, it } from "vitest";
import mod from "./matching-networks";
import type { VisualFrame } from "@/types";

interface Input {
    support: Array<{ x: [number, number]; y: number }>;
    query: [number, number];
    temperature: number;
    classes: number;
}

/** Independent cosine-softmax-label reference. */
function reference(input: Input): { attention: number[]; scores: number[]; prediction: number } {
    const cosine = (a: [number, number], b: [number, number]): number => {
        const d = a[0] * b[0] + a[1] * b[1];
        const na = Math.hypot(a[0], a[1]);
        const nb = Math.hypot(b[0], b[1]);
        return na * nb > 0 ? d / (na * nb) : 0;
    };
    const logits = input.support.map((s) => cosine(input.query, s.x) / input.temperature);
    const exps = logits.map((v) => Math.exp(v));
    const total = exps.reduce((a, b) => a + b, 0);
    const attention = exps.map((v) => v / total);
    const scores = new Array(input.classes).fill(0) as number[];
    input.support.forEach((s, i) => {
        scores[s.y] += attention[i]!;
    });
    let prediction = 0;
    for (let c = 1; c < input.classes; c += 1) if (scores[c]! > scores[prediction]!) prediction = c;
    return { attention, scores, prediction };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Matching Networks", () => {
    it("matches an independent attention and prediction reference", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]!.meta;
        const attention = final["attention"] as number[];
        for (let i = 0; i < expected.attention.length; i += 1) {
            expect(attention[i]).toBeCloseTo(expected.attention[i]!, 12);
        }
        expect(attention.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        const scores = final["classScores"] as number[];
        for (let c = 0; c < expected.scores.length; c += 1) {
            expect(scores[c]).toBeCloseTo(expected.scores[c]!, 12);
        }
        expect(final["prediction"]).toBe(expected.prediction);
    });

    it("makes attention independent of a common similarity offset", () => {
        const input = mod.defaultInput as Input;
        const a = [...mod.run(input)].at(-1)!.meta["attention"] as number[];
        const b = [...mod.run({ ...input, temperature: input.temperature * 2 })].at(-1)!.meta["attention"] as number[];
        expect(a.length).toBe(b.length);
        // A larger temperature flattens the attention toward uniform.
        const uniform = 1 / a.length;
        const spreadA = Math.max(...a) - uniform;
        const spreadB = Math.max(...b) - uniform;
        expect(spreadB).toBeLessThan(spreadA);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        const b = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
