/**
 * itp-method.test.ts – Oracle, shape, termination and determinism checks for
 * the ITP method.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./itp-method";

const FUNCTIONS: Record<string, (x: number) => number> = {
    "x2-2": (x) => x * x - 2,
    "x3-x-2": (x) => x * x * x - x - 2,
    "cos-x": (x) => Math.cos(x) - x,
    "exp-2": (x) => Math.exp(x) - 2,
};

const BRACKETS: Record<string, [number, number]> = {
    "x2-2": [0, 2],
    "x3-x-2": [1, 2],
    "cos-x": [0, 1],
    "exp-2": [0, 1],
};

/** Independent oracle: plain bisection to machine precision. */
function bisection(f: (x: number) => number, lo: number, hi: number): number {
    let left = lo;
    let right = hi;
    let fLeft = f(left);
    for (let iteration = 0; iteration < 200; iteration += 1) {
        const middle = (left + right) / 2;
        const fMiddle = f(middle);
        if (fLeft * fMiddle <= 0) {
            right = middle;
        } else {
            left = middle;
            fLeft = fMiddle;
        }
    }
    return (left + right) / 2;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBe(4);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("ITP method", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(8);
        checkShape(frames);
    });

    it("matches an independent bisection oracle on four functions", () => {
        for (const [name, f] of Object.entries(FUNCTIONS)) {
            const [lo, hi] = BRACKETS[name] as [number, number];
            const oracle = bisection(f, lo, hi);
            const frames = collect({
                func: name,
                a: lo,
                b: hi,
                epsilon: 1e-12,
                maxIterations: 100,
            });
            const last = frames[frames.length - 1] as VisualFrame;
            const root = last.meta["root"] as number;
            expect(Math.abs(root - oracle), `${name} root`).toBeLessThan(1e-7);
            expect(Math.abs(f(root)), `${name} residual`).toBeLessThan(1e-7);
            expect(last.meta["converged"]).toBe(true);
            for (const frame of frames) {
                const bracket = frame.meta["bracket"] as number[];
                expect(bracket[0] as number).toBeLessThanOrEqual(oracle + 1e-9);
                expect(bracket[1] as number).toBeGreaterThanOrEqual(oracle - 1e-9);
            }
        }
    });

    it("reports no root when the endpoints do not bracket one", () => {
        const frames = collect({ func: "x2-2", a: 2, b: 3 });
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta["converged"]).toBe(false);
        expect(last.description).toContain("no root");
    });

    it("handles an endpoint that is already an exact root", () => {
        const frames = collect({ func: "x2-2", a: Math.SQRT2, b: 2 });
        const last = frames[frames.length - 1] as VisualFrame;
        expect(Math.abs((last.meta["root"] as number) - Math.SQRT2)).toBeLessThan(1e-12);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ func: "cos-x", a: 0, b: 1 }))).toBe(
            JSON.stringify(collect({ func: "cos-x", a: 0, b: 1 })),
        );
    });
});
