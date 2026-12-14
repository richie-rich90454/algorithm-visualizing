/**
 * neocognitron.test.ts - Independent convolution and pooling oracle, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./neocognitron";
import type { VisualFrame } from "@/types";

const KERNEL = [
    [1, 0, -1],
    [1, 0, -1],
    [1, 0, -1],
];

interface Input {
    image: number[][];
}

/** Recompute the S plane, the C plane, and the softmax without the module. */
function oracle(image: number[][]) {
    const n = image.length;
    const s: number[][] = [];
    for (let row = 0; row < n - 2; row += 1) {
        s[row] = [];
        for (let col = 0; col < n - 2; col += 1) {
            let sum = 0;
            for (let i = 0; i < 3; i += 1) {
                for (let j = 0; j < 3; j += 1) {
                    sum += (image[row + i]?.[col + j] ?? 0) * (KERNEL[i]?.[j] ?? 0);
                }
            }
            s[row]![col] = Math.max(0, sum);
        }
    }
    const c: number[][] = [];
    for (let row = 0; row < s.length - 1; row += 1) {
        c[row] = [];
        for (let col = 0; col < s.length - 1; col += 1) {
            c[row]![col] = Math.max(
                s[row]?.[col] ?? 0,
                s[row]?.[col + 1] ?? 0,
                s[row + 1]?.[col] ?? 0,
                s[row + 1]?.[col + 1] ?? 0,
            );
        }
    }
    const logits = c.flat();
    const max = Math.max(...logits);
    const exps = logits.map((value) => Math.exp(value - max));
    const total = exps.reduce((acc, value) => acc + value, 0);
    const probs = exps.map((value) => value / total);
    return { s, c, probs, predicted: probs.indexOf(Math.max(...probs)) };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.every((entity) => typeof entity.metadata["row"] === "number")).toBe(
            true,
        );
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

describe("Neocognitron", () => {
    it("matches an independent convolution and pooling oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracle(input.image);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["predicted"])).toBe(expected.predicted);
        expect(Number(final?.["confidence"])).toBeCloseTo(
            expected.probs[expected.predicted] ?? 0,
            10,
        );
    });

    it("keeps every pooled response nonnegative", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (typeof frame.meta["pooled"] === "number") {
                expect(Number(frame.meta["pooled"])).toBeGreaterThanOrEqual(0);
            }
        }
    });

    it("falls back to the default plane for malformed input", () => {
        const frames = [...mod.run({ image: [[1, 2]] })];
        expect(frames.length).toBeGreaterThan(0);
        expect(String(frames[0]?.meta["n"])).toBe("5");
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
