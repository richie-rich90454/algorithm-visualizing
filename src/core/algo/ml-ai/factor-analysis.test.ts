/**
 * factor-analysis.test.ts - Independent EM oracle, monotone likelihood, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./factor-analysis";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[][];
    iterations: number;
}

function reference(data: number[][], iterations: number): { loadings: number[]; uniqueness: number[] } {
    const n = data.length;
    const d = data[0]?.length ?? 0;
    let loadings = Array.from({ length: d }, (_value, index) => 0.5 + 0.1 * index);
    let uniqueness = Array.from({ length: d }, (_value, index) => {
        const column = data.map((row) => row[index] ?? 0);
        const mean = column.reduce((sum, value) => sum + value, 0) / n;
        return Math.max(0.05, column.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n);
    });
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const cross = new Array(d).fill(0);
        const residual = new Array(d).fill(0);
        let second = 0;
        for (const row of data) {
            let projected = 0;
            let curvature = 1;
            for (let j = 0; j < d; j += 1) {
                const psi = Math.max(1e-9, uniqueness[j] ?? 1);
                projected += (loadings[j] ?? 0) * (row[j] ?? 0) / psi;
                curvature += ((loadings[j] ?? 0) ** 2) / psi;
            }
            const mean = projected / curvature;
            const moment = 1 / curvature + mean * mean;
            for (let j = 0; j < d; j += 1) {
                const x = row[j] ?? 0;
                const loading = loadings[j] ?? 0;
                cross[j] += x * mean;
                residual[j] += x * x - 2 * loading * mean * x + loading * loading * moment;
            }
            second += moment;
        }
        loadings = cross.map((value) => value / Math.max(1e-9, second));
        uniqueness = residual.map((value) => Math.max(1e-4, value / n));
    }
    return { loadings, uniqueness };
}

function checkFrames(frames: VisualFrame[], dimensions: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(dimensions * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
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

describe("Factor Analysis (EM)", () => {
    it("matches an independent EM implementation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.data[0]!.length);
        const meta = frames[frames.length - 1]!.meta;
        const expected = reference(input.data, input.iterations);
        const loadings = meta["loadings"] as number[];
        const uniqueness = meta["uniqueness"] as number[];
        loadings.forEach((value, index) => expect(value).toBeCloseTo(expected.loadings[index] ?? 0, 8));
        uniqueness.forEach((value, index) => expect(value).toBeCloseTo(expected.uniqueness[index] ?? 0, 8));
    });

    it("never decreases the log-likelihood", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const values = frames.map((frame) => Number(frame.meta["logLikelihood"]));
        for (let i = 1; i < values.length; i += 1) {
            expect(values[i]!).toBeGreaterThanOrEqual(values[i - 1]! - 1e-9);
        }
    });

    it("keeps every uniqueness positive and loadings finite", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta;
        for (const value of meta["uniqueness"] as number[]) {
            expect(value).toBeGreaterThan(0);
        }
        for (const value of meta["loadings"] as number[]) {
            expect(Number.isFinite(value)).toBe(true);
        }
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(50);
        expect(generator.next().done).toBe(true);
    });
});
