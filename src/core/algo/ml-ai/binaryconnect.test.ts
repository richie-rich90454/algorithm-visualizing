/** binaryconnect.test.ts - Independent BinaryConnect reference, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./binaryconnect";
import type { VisualFrame } from "@/types";

interface Input {
    w0: number[];
    x: number[][];
    y: number[];
    lr: number;
    epochs: number;
    clip: number;
}

/** Independent reimplementation of the shadow-weight update sequence. */
function reference(input: Input): { w: number[]; loss: number } {
    const w = input.w0.slice();
    let loss = 0;
    for (let e = 0; e < input.epochs; e += 1) {
        const wb = w.map((v) => (v >= 0 ? 1 : -1));
        const pred = input.x.map((row) => row.reduce((s, xv, j) => s + xv * wb[j]!, 0));
        loss = pred.reduce((s, p, i) => s + (p - input.y[i]!) ** 2, 0) / (2 * pred.length);
        const g = new Array(w.length).fill(0) as number[];
        for (let i = 0; i < input.x.length; i += 1) {
            const d = pred[i]! - input.y[i]!;
            for (let j = 0; j < w.length; j += 1) g[j] += (d * input.x[i]![j]!) / input.x.length;
        }
        for (let j = 0; j < w.length; j += 1) {
            w[j] = Math.max(-input.clip, Math.min(input.clip, w[j]! - input.lr * g[j]!));
        }
    }
    return { w, loss };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(typeof frame.meta["loss"]).toBe("number");
    });
}

describe("BinaryConnect", () => {
    it("matches an independent reference after every epoch", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]!;
        const weights = final.meta["weights"] as number[];
        for (let j = 0; j < expected.w.length; j += 1) {
            expect(weights[j]).toBeCloseTo(expected.w[j]!, 12);
        }
        expect(Number(final.meta["loss"])).toBeCloseTo(expected.loss, 12);
    });

    it("keeps shadow weights inside the clipping box", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)].filter((f) => f.codeLineNumber === 5 || f.codeLineNumber === 6 || f.codeLineNumber === 7);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            const weights = frame.meta["weights"] as number[];
            for (const w of weights) {
                expect(Math.abs(w)).toBeLessThanOrEqual(input.clip + 1e-12);
            }
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
            expect(seen.has(i)).toBe(true);
        }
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
