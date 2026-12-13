/**
 * probit-regression.test.ts - Independent Newton replay, likelihood ascent,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./probit-regression";
import type { VisualFrame } from "@/types";

interface Input {
    xs: number[];
    ys: number[];
    steps: number;
    tolerance: number;
}

const SQRT_2PI = Math.sqrt(2 * Math.PI);

function pdfRef(z: number): number {
    return Math.exp(-0.5 * z * z) / SQRT_2PI;
}

/** Independent standard normal CDF by Simpson integration of the density. */
function cdfRef(z: number): number {
    if (z <= -8) return 0;
    if (z >= 8) return 1;
    const intervals = 2000;
    const a = -8;
    const h = (z - a) / intervals;
    let total = pdfRef(a) + pdfRef(z);
    for (let i = 1; i < intervals; i += 1) {
        total += (i % 2 === 0 ? 2 : 4) * pdfRef(a + i * h);
    }
    return ((h / 3) * total);
}

function clamp(value: number): number {
    return Math.min(1 - 1e-12, Math.max(1e-12, value));
}

/** Independent Fisher-scoring replay of probit regression. */
function reference(input: Input): { w0: number; w1: number } {
    let w0 = 0;
    let w1 = 0;
    for (let iteration = 0; iteration < input.steps; iteration += 1) {
        const eta = input.xs.map((x) => w0 + w1 * x);
        const p = eta.map((value) => clamp(cdfRef(value)));
        const phi = eta.map(pdfRef);
        let g0 = 0;
        let g1 = 0;
        let h00 = 0;
        let h01 = 0;
        let h11 = 0;
        input.xs.forEach((x, index) => {
            const pi = p[index] ?? 0.5;
            const density = phi[index] ?? 0;
            const score = ((input.ys[index] ?? 0) - pi) * (density / (pi * (1 - pi)));
            g0 += score;
            g1 += score * x;
            const weight = (density * density) / (pi * (1 - pi));
            h00 += weight;
            h01 += weight * x;
            h11 += weight * x * x;
        });
        const determinant = h00 * h11 - h01 * h01;
        if (Math.abs(determinant) < 1e-12) break;
        w0 += (h11 * g0 - h01 * g1) / determinant;
        w1 += (h00 * g1 - h01 * g0) / determinant;
    }
    return { w0, w1 };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["w0"]).toBeTypeOf("number");
        expect(frame.meta["w1"]).toBeTypeOf("number");
        expect(Number.isFinite(Number(frame.meta["logLik"]))).toBe(true);
        frame.entities.forEach((entity) => {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
            expect(entity.metadata["index"] ?? entity.metadata["boundary"]).toBeTypeOf("number");
        });
    });
}

describe("probit regression", () => {
    it("matches an independent Newton replay", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["w0"])).toBeCloseTo(expected.w0, 3);
        expect(Number(final?.["w1"])).toBeCloseTo(expected.w1, 3);
    });

    it("does not decrease the log likelihood", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (let i = 1; i < frames.length; i += 1) {
            expect(Number(frames[i]?.meta["logLik"])).toBeGreaterThanOrEqual(
                Number(frames[i - 1]?.meta["logLik"]) - 1e-9,
            );
        }
        expect(Number(frames[frames.length - 1]?.meta["logLik"])).toBeGreaterThan(
            Number(frames[0]?.meta["logLik"]),
        );
    });

    it("predicts higher probabilities for larger features", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        const data = final?.entities.filter((entity) => entity.id.startsWith("data-")) ?? [];
        const sorted = [...data].sort((a, b) => a.x - b.x);
        for (let i = 1; i < sorted.length; i += 1) {
            expect(sorted[i]?.y ?? 0).toBeGreaterThanOrEqual(sorted[i - 1]?.y ?? 0);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
