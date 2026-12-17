/**
 * gauss-lobatto-quadrature.test.ts - Independent quadrature reference,
 * polynomial exactness, convergence, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { LOBATTO_NODES, LOBATTO_WEIGHTS } from "./gauss-lobatto-quadrature";
import type { VisualFrame } from "@/types";

const FNS: Record<string, (x: number) => number> = {
    x2: (x) => x * x,
    x3: (x) => x * x * x,
    x4: (x) => x ** 4,
    x5: (x) => x ** 5,
    sin: Math.sin,
    exp: Math.exp,
};

const EXACT: Record<string, (a: number, b: number) => number> = {
    x2: (a, b) => (b ** 3 - a ** 3) / 3,
    x3: (a, b) => (b ** 4 - a ** 4) / 4,
    x4: (a, b) => (b ** 5 - a ** 5) / 5,
    x5: (a, b) => (b ** 6 - a ** 6) / 6,
    sin: (a, b) => Math.cos(a) - Math.cos(b),
    exp: (a, b) => Math.exp(b) - Math.exp(a),
};

/** Independent composite Lobatto sum written from the node/weight definition. */
function reference(a: number, b: number, n: number, fn: string): number {
    const h = (b - a) / n;
    let total = 0;
    for (let p = 0; p < n; p += 1) {
        for (let k = 0; k < 4; k += 1) {
            const x = a + (p + ((LOBATTO_NODES[k] as number) + 1) / 2) * h;
            total += (((LOBATTO_WEIGHTS[k] as number) * h) / 2) * FNS[fn]!(x);
        }
    }
    return total;
}

function checkFrames(frames: VisualFrame[], panels: number): void {
    expect(frames.length).toBe(panels * 4 + 4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(panels * 4);
        expect(frame.meta["cols"]).toBe(6);
        expect(frame.entities.length).toBe(panels * 4 * 6);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Gauss-Lobatto quadrature", () => {
    it("uses a normalized four-point Lobatto rule", () => {
        expect(LOBATTO_NODES.length).toBe(4);
        expect(LOBATTO_WEIGHTS.length).toBe(4);
        expect(LOBATTO_WEIGHTS.reduce((a, b) => a + b, 0)).toBeCloseTo(2, 12);
    });

    it("matches an independent composite sum", () => {
        const cases: Array<{ a: number; b: number; n: number; fn: string }> = [
            { a: 0, b: 2, n: 3, fn: "x4" },
            { a: -1, b: 1, n: 4, fn: "sin" },
            { a: 0, b: 1, n: 5, fn: "exp" },
            { a: 4, b: -2, n: 2, fn: "x5" },
        ];
        for (const testCase of cases) {
            const a = Math.min(testCase.a, testCase.b);
            const b = Math.max(testCase.a, testCase.b);
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.n);
            const final = frames[frames.length - 1]!.meta;
            expect(final["approximation"] as number).toBeCloseTo(
                reference(a, b, testCase.n, testCase.fn),
                12,
            );
            expect(final["exact"] as number).toBeCloseTo(EXACT[testCase.fn]!(a, b), 12);
        }
    });

    it("is exact for polynomials up to degree five", () => {
        for (const fn of ["x2", "x3", "x4", "x5"]) {
            for (const [a, b] of [
                [0, 1],
                [-3, 4],
                [2, 2.5],
            ]) {
                const frames = [...mod.run({ a, b, n: 6, fn })];
                const final = frames[frames.length - 1]!.meta;
                expect(
                    Math.abs((final["approximation"] as number) - EXACT[fn]!(a, b)),
                ).toBeLessThan(1e-10);
                expect(final["error"] as number).toBeLessThan(1e-10);
            }
        }
    });

    it("approximates a non-polynomial and improves with more panels", () => {
        const coarse = [...mod.run({ a: 0, b: 1, n: 1, fn: "sin" })].pop()!.meta["error"] as number;
        const fine = [...mod.run({ a: 0, b: 1, n: 8, fn: "sin" })].pop()!.meta["error"] as number;
        expect(fine).toBeLessThan(coarse);
        expect(fine).toBeLessThan(1e-8);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
