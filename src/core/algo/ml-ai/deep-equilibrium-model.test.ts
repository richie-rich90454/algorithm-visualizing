/**
 * deep-equilibrium-model.test.ts - Independent fixed-point iteration, residuals, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./deep-equilibrium-model";
import type { VisualFrame } from "@/types";

interface Input {
    start: number[];
    injection: number[];
    weights: number[][];
    maxIterations: number;
    tolerance: number;
}

function reference(input: Input) {
    let z = input.start.slice();
    const path = [z.slice()];
    const residuals: number[] = [];
    let residual = Infinity;
    for (let t = 0; t < input.maxIterations && residual >= input.tolerance; t += 1) {
        const a = [
            input.weights[0]![0]! * z[0]! + input.weights[0]![1]! * z[1]! + input.injection[0]!,
            input.weights[1]![0]! * z[0]! + input.weights[1]![1]! * z[1]! + input.injection[1]!,
        ];
        const next = [Math.tanh(a[0]!), Math.tanh(a[1]!)];
        residual = Math.hypot(next[0]! - z[0]!, next[1]! - z[1]!);
        residuals.push(residual);
        z = next;
        path.push(z.slice());
    }
    return { path, residuals, residual, converged: residual < input.tolerance };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(frame.entities.length - 1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Deep equilibrium model", () => {
    it("matches an independent fixed-point iteration", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const stateFrames = frames.filter((frame) => frame.codeLineNumber === 2);
        expect(stateFrames.length).toBe(expected.path.length - 1);
        stateFrames.forEach((frame, index) => {
            expect(frame.meta["z0"]).toBeCloseTo(expected.path[index + 1]![0]!, 12);
            expect(frame.meta["z1"]).toBeCloseTo(expected.path[index + 1]![1]!, 12);
        });
        const residualFrames = frames.filter((frame) => frame.codeLineNumber === 3);
        residualFrames.forEach((frame, index) => {
            expect(frame.meta["residual"]).toBeCloseTo(expected.residuals[index]!, 10);
        });
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(finalMeta?.["residual"]).toBeCloseTo(expected.residual, 10);
        expect(finalMeta?.["converged"]).toBe(expected.converged);
        expect(expected.converged).toBe(true);
    });

    it("satisfies the fixed-point equation at the reported solution", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const finalMeta = frames[frames.length - 1]?.meta;
        const z = [Number(finalMeta?.["z0"]), Number(finalMeta?.["z1"])];
        const a = [
            input.weights[0]![0]! * z[0]! + input.weights[0]![1]! * z[1]! + input.injection[0]!,
            input.weights[1]![0]! * z[0]! + input.weights[1]![1]! * z[1]! + input.injection[1]!,
        ];
        expect(Math.abs(z[0]! - Math.tanh(a[0]!))).toBeLessThan(1e-3);
        expect(Math.abs(z[1]! - Math.tanh(a[1]!))).toBeLessThan(1e-3);
    });

    it("covers every pseudocode line, is deterministic, and terminates", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
            expect(lines.has(i)).toBe(true);
        }
        const first = frames.map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
