/**
 * lovasz-softmax-loss.test.ts - Loss and gradient checked against an
 * independent integral oracle, plus frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lovasz-softmax-loss";
import type { VisualFrame } from "@/types";

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

/** Independent Lovász value via the integral representation. */
function oracleLoss(logits: number[], labels: number[]): number {
    const errors = logits.map((z, i) => (labels[i] === 1 ? 1 - sigmoid(z) : sigmoid(z)));
    const totalPositive = labels.filter((label) => label === 1).length;
    const thresholds = [...new Set(errors)].sort((a, b) => a - b);
    let loss = 0;
    let previous = 0;
    for (const threshold of thresholds) {
        const set = errors
            .map((error, index) => (error >= threshold ? index : -1))
            .filter((index) => index >= 0);
        const intersection = set.filter((index) => labels[index] === 1).length;
        const union = set.length + totalPositive - intersection;
        const delta = union === 0 ? 0 : 1 - intersection / union;
        loss += delta * (threshold - previous);
        previous = threshold;
    }
    return loss;
}

function checkFrames(frames: VisualFrame[], pixels: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(pixels);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Lovász-Softmax Loss", () => {
    it("matches the integral oracle and its finite-difference gradient", () => {
        const input = mod.defaultInput as {
            logits: number[];
            labels: number[];
            iterations: number;
            learningRate: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.logits.length);
        let logits = [...input.logits];
        for (const frame of frames) {
            if (frame.codeLineNumber === 5) {
                expect(Number(frame.meta["loss"])).toBeCloseTo(oracleLoss(logits, input.labels), 10);
            }
            if (frame.codeLineNumber === 6) {
                const reported = frame.meta["gradients"] as number[];
                const h = 1e-6;
                for (let i = 0; i < logits.length; i += 1) {
                    const up = [...logits];
                    const down = [...logits];
                    up[i] = (up[i] ?? 0) + h;
                    down[i] = (down[i] ?? 0) - h;
                    const numeric =
                        (oracleLoss(up, input.labels) - oracleLoss(down, input.labels)) / (2 * h);
                    expect(reported[i]).toBeCloseTo(numeric, 5);
                }
            }
            if (frame.codeLineNumber === 7) {
                logits = frame.meta["logits"] as number[];
            }
        }
    });

    it("decreases the surrogate loss on the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const losses = frames
            .filter((frame) => frame.codeLineNumber === 5)
            .map((frame) => Number(frame.meta["loss"]));
        expect(losses[losses.length - 1]).toBeLessThan(losses[0] ?? Infinity);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
