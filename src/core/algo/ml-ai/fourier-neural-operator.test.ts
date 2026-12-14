/**
 * fourier-neural-operator.test.ts - Independent spectral filter oracle, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./fourier-neural-operator";
import type { VisualFrame } from "@/types";

interface Input {
    signal: number[];
}

const WEIGHTS = [1, 0.6, 0.3, 0.1];

/** Filter the signal in frequency space without touching the module. */
function oracle(signal: number[]): number[] {
    const n = signal.length;
    const kept = Math.min(WEIGHTS.length, Math.max(1, Math.floor(n / 2)));
    const re = new Array<number>(n).fill(0);
    const im = new Array<number>(n).fill(0);
    for (let f = 0; f < n; f += 1) {
        for (let t = 0; t < n; t += 1) {
            const angle = (2 * Math.PI * f * t) / n;
            re[f]! += signal[t]! * Math.cos(angle);
            im[f]! -= signal[t]! * Math.sin(angle);
        }
    }
    for (let f = 0; f < kept; f += 1) {
        re[f]! *= WEIGHTS[f]!;
        im[f]! *= WEIGHTS[f]!;
    }
    for (let f = kept; f < n; f += 1) {
        re[f] = 0;
        im[f] = 0;
    }
    const filtered = new Array<number>(n).fill(0);
    for (let t = 0; t < n; t += 1) {
        for (let f = 0; f < n; f += 1) {
            const angle = (2 * Math.PI * f * t) / n;
            filtered[t]! += re[f]! * Math.cos(angle) - im[f]! * Math.sin(angle);
        }
        filtered[t]! /= n;
    }
    return filtered.map((value, index) => 0.5 * (value + signal[index]!) + 0.1);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

describe("Fourier Neural Operator", () => {
    it("matches an independent spectral filtering oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.signal.length);
        const expected = oracle(input.signal);
        const output = frames[frames.length - 1]?.meta["output"] as number[];
        expect(output.length).toBe(expected.length);
        expected.forEach((value, index) => {
            expect(output[index]).toBeCloseTo(value, 9);
        });
    });

    it("returns the signal scaled by the residual for a single constant mode", () => {
        const constant = [2, 2, 2, 2];
        const frames = [...mod.run({ signal: constant })];
        const output = frames[frames.length - 1]?.meta["output"] as number[];
        output.forEach((value) => {
            expect(value).toBeCloseTo(2.1, 9);
        });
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
