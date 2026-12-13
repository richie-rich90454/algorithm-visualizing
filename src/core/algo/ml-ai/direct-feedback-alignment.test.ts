/**
 * direct-feedback-alignment.test.ts - Independent reference, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./direct-feedback-alignment";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    target: number;
    hidden: number;
    lr: number;
    epochs: number;
    seed: number;
}

function makeRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return (s + 0.5) / 4294967296;
    };
}

function randn(rng: () => number): number {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Independent reimplementation of the whole training loop. */
function reference(input: Input): { loss: number; wInNorm: number; wOutNorm: number } {
    const rng = makeRng(input.seed);
    const h = input.hidden;
    const d = input.x.length;
    const wIn = Array.from({ length: h }, () => Array.from({ length: d }, () => 0.5 * randn(rng)));
    const bIn = Array.from({ length: h }, () => 0.1 * randn(rng));
    const wOut = Array.from({ length: h }, () => 0.5 * randn(rng));
    let bOut = 0.1 * randn(rng);
    const feedback = Array.from({ length: h }, () => randn(rng));

    const forward = () => {
        const a = wIn.map((row, i) => {
            let z = bIn[i] ?? 0;
            row.forEach((w, j) => {
                z += w * (input.x[j] ?? 0);
            });
            return Math.tanh(z);
        });
        let output = bOut;
        a.forEach((value, i) => {
            output += (wOut[i] ?? 0) * value;
        });
        return { a, output };
    };

    let loss = 0;
    for (let epoch = 0; epoch < input.epochs; epoch += 1) {
        const { a, output } = forward();
        const error = input.target - output;
        loss = 0.5 * error * error;
        for (let i = 0; i < h; i += 1) {
            wOut[i] = (wOut[i] ?? 0) + input.lr * error * (a[i] ?? 0);
        }
        bOut += input.lr * error;
        const delta = feedback.map((value, i) => value * error * (1 - (a[i] ?? 0) ** 2));
        for (let i = 0; i < h; i += 1) {
            for (let j = 0; j < d; j += 1) {
                wIn[i]![j] = (wIn[i]![j] ?? 0) + input.lr * (delta[i] ?? 0) * (input.x[j] ?? 0);
            }
            bIn[i] = (bIn[i] ?? 0) + input.lr * (delta[i] ?? 0);
        }
        loss = 0.5 * (input.target - forward().output) ** 2;
    }
    return {
        loss,
        wInNorm: Math.sqrt(wIn.flat().reduce((acc, value) => acc + value * value, 0)),
        wOutNorm: Math.sqrt(wOut.reduce((acc, value) => acc + value * value, 0)),
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
    });
}

describe("Direct Feedback Alignment", () => {
    it("matches an independent implementation of the update sequence", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const ref = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["loss"])).toBeCloseTo(ref.loss, 10);
        expect(Number(final?.["wInNorm"])).toBeCloseTo(ref.wInNorm, 10);
        expect(Number(final?.["wOutNorm"])).toBeCloseTo(ref.wOutNorm, 10);
    });

    it("references every pseudocode line from at least one frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
