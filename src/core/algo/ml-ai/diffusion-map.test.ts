/**
 * diffusion-map.test.ts - Independent power iteration oracle, Markov
 * invariants, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, {
    diffusionSpectrum,
    kernelMatrix,
    markovMatrix,
    stationaryDistribution,
} from "./diffusion-map";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[];
    epsilon: number;
    iterations: number;
}

/** Independent deflated power iteration written from the definition. */
function oracle(
    points: number[],
    epsilon: number,
    iterations: number,
): { lambda: number; vector: number[] } {
    const n = points.length;
    const k: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < n; j += 1) {
            const difference = (points[i] ?? 0) - (points[j] ?? 0);
            row.push(Math.exp(-(difference * difference) / epsilon));
        }
        k.push(row);
    }
    const degrees = k.map((row) => row.reduce((sum, value) => sum + value, 0));
    const total = degrees.reduce((sum, value) => sum + value, 0);
    const pi = degrees.map((value) => value / total);
    const p = k.map((row, i) => row.map((value) => value / (degrees[i] ?? 1)));
    let v: number[] = Array.from({ length: n }, (_, index) => (index % 2 === 0 ? 1 : -1));
    let norm = Math.sqrt(v.reduce((sum, value) => sum + value * value, 0));
    v = v.map((value) => value / norm);
    let lambda = 0;
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const projection = v.reduce((sum, value, index) => sum + value * (pi[index] ?? 0), 0);
        const w = v.map((_, i) => {
            let value = 0;
            for (let j = 0; j < n; j += 1) {
                value += (p[i]?.[j] ?? 0) * (v[j] ?? 0);
            }
            return value - (pi[i] ?? 0) * projection;
        });
        norm = Math.sqrt(w.reduce((sum, value) => sum + value * value, 0));
        v = w.map((value) => value / norm);
        lambda = 0;
        for (let i = 0; i < n; i += 1) {
            let entry = 0;
            for (let j = 0; j < n; j += 1) {
                entry += (p[i]?.[j] ?? 0) * (v[j] ?? 0);
            }
            lambda += (v[i] ?? 0) * entry;
        }
    }
    return { lambda, vector: v };
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Diffusion Map", () => {
    const input = mod.defaultInput as Input;

    it("keeps the Markov chain and stationary distribution consistent", () => {
        const kernel = kernelMatrix(input.points, input.epsilon);
        const markov = markovMatrix(kernel);
        const stationary = stationaryDistribution(kernel);
        expect(stationary.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
        markov.forEach((row) =>
            expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12),
        );
        for (let j = 0; j < input.points.length; j += 1) {
            let left = 0;
            for (let i = 0; i < input.points.length; i += 1) {
                left += (stationary[i] ?? 0) * (markov[i]?.[j] ?? 0);
            }
            expect(left).toBeCloseTo(stationary[j] ?? 0, 12);
        }
    });

    it("matches an independent deflated power iteration", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const spectrum = diffusionSpectrum(input.points, input.epsilon, input.iterations);
        const expected = oracle(input.points, input.epsilon, input.iterations);
        const last = spectrum.steps[spectrum.steps.length - 1];
        expect(last?.lambda).toBeCloseTo(expected.lambda, 10);
        last?.vector.forEach((value, index) =>
            expect(value).toBeCloseTo(expected.vector[index] ?? 0, 10),
        );
        const summary = frames.find((frame) => frame.codeLineNumber === 8);
        expect(Number(summary?.meta["lambda"])).toBeCloseTo(expected.lambda, 10);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
