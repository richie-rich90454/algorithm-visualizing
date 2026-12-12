/**
 * mediation-analysis.test.ts - Independent covariance-formula oracle for the
 * three regressions, exact decomposition, frame shape, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mediation-analysis";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    m: number[];
    y: number[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

/** Closed-form OLS slopes with an intercept, written from centered sums. */
function oracle(input: Input) {
    const n = input.x.length;
    const mean = (values: number[]): number => values.reduce((total, value) => total + value, 0) / n;
    const mx = mean(input.x);
    const mm = mean(input.m);
    const my = mean(input.y);
    const centered = (values: number[], center: number): number[] => values.map((value) => value - center);
    const cx = centered(input.x, mx);
    const cm = centered(input.m, mm);
    const cy = centered(input.y, my);
    const dot = (u: number[], v: number[]): number => u.reduce((total, value, index) => total + value * (v[index] ?? 0), 0);
    const varX = dot(cx, cx);
    const varM = dot(cm, cm);
    const covXM = dot(cx, cm);
    const covXY = dot(cx, cy);
    const covMY = dot(cm, cy);
    const denominator = varM * varX - covXM * covXM;
    return {
        a: covXM / varX,
        c: covXY / varX,
        b: (covMY * varX - covXM * covXY) / denominator,
        cPrime: (covXY * varM - covXM * covMY) / denominator,
    };
}

describe("Mediation Analysis", () => {
    it("matches an independent covariance-formula oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const expected = oracle(input);
        expect(Number(final?.["a"])).toBeCloseTo(expected.a, 10);
        expect(Number(final?.["b"])).toBeCloseTo(expected.b, 10);
        expect(Number(final?.["c"])).toBeCloseTo(expected.c, 10);
        expect(Number(final?.["cPrime"])).toBeCloseTo(expected.cPrime, 10);
    });

    it("decomposes the total effect exactly", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const total = Number(final?.["c"]);
        const direct = Number(final?.["cPrime"]);
        const indirect = Number(final?.["indirect"]);
        expect(direct + indirect).toBeCloseTo(total, 10);
        const check = frames.find((frame) => typeof frame.meta["residual"] === "number");
        expect(Math.abs(Number(check?.meta["residual"] ?? 0))).toBeLessThan(1e-10);
    });

    it("computes the mediated proportion from the effects", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const total = Number(final?.["c"]);
        const indirect = Number(final?.["indirect"]);
        expect(Number(final?.["proportion"])).toBeCloseTo(indirect / total, 10);
        expect(indirect).toBeGreaterThan(0);
        expect(total).toBeGreaterThan(0);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
