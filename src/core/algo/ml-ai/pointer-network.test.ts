/**
 * pointer-network.test.ts - Independent attention oracle, distribution
 * validity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./pointer-network";
import type { VisualFrame } from "@/types";

interface Input {
    sequence: number[];
    query: number;
    scorer: number[];
}

/** Recompute the pointer distribution directly from the raw input. */
function oracle(input: Input): { weights: number[]; pointer: number } {
    const scores = input.sequence.map((x) => {
        const hidden = [Math.tanh(x), Math.tanh(0.5 * x)];
        const pre = [
            Math.tanh((hidden[0] ?? 0) + input.query),
            Math.tanh((hidden[1] ?? 0) + 0.5 * input.query),
        ];
        return (input.scorer[0] ?? 0) * (pre[0] ?? 0) + (input.scorer[1] ?? 0) * (pre[1] ?? 0);
    });
    const peak = Math.max(...scores);
    const exps = scores.map((score) => Math.exp(score - peak));
    const total = exps.reduce((acc, value) => acc + value, 0);
    const weights = exps.map((value) => value / total);
    let pointer = 0;
    for (let i = 1; i < weights.length; i += 1) {
        if ((weights[i] ?? 0) > (weights[pointer] ?? 0)) pointer = i;
    }
    return { weights, pointer };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Pointer Network", () => {
    it("matches the independent attention oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const expected = oracle(input);
        expect(Number(final?.["pointer"])).toBe(expected.pointer);
        const weights = final?.["weights"] as number[];
        weights.forEach((weight, index) => {
            expect(weight).toBeCloseTo(expected.weights[index] ?? 0, 12);
        });
    });

    it("produces a normalized distribution at every pointer frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let seen = false;
        for (const frame of frames) {
            const weights = frame.meta["weights"] as number[] | undefined;
            if (!weights) continue;
            seen = true;
            expect(weights.every((weight) => weight >= 0)).toBe(true);
            expect(weights.reduce((acc, weight) => acc + weight, 0)).toBeCloseTo(1, 12);
        }
        expect(seen).toBe(true);
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
