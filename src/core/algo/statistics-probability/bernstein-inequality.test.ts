/**
 * bernstein-inequality.test.ts - Independent binomial-tail oracle, dominance,
 * frame shape, coverage, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./bernstein-inequality";
import type { VisualFrame } from "@/types";

function factorial(n: number): number {
    let result = 1;
    for (let i = 2; i <= n; i += 1) {
        result *= i;
    }
    return result;
}

function combinations(n: number, k: number): number {
    return factorial(n) / (factorial(k) * factorial(n - k));
}

/** Exact tail by enumerating every binomial outcome. */
function oracleExact(n: number, range: number, threshold: number): number {
    let count = 0;
    for (let b = 0; b <= n; b += 1) {
        const sum = (range / 2) * (2 * b - n);
        if (Math.abs(sum) >= threshold - 1e-12) {
            count += combinations(n, b);
        }
    }
    return count / 2 ** n;
}

function oracleBound(threshold: number, variance: number, range: number): number {
    return 2 * Math.exp(-(threshold * threshold) / (2 * (variance + (range * threshold) / 3)));
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Bernstein Inequality", () => {
    it("matches the exact binomial tail and dominates it", () => {
        const input = mod.defaultInput as { n: number; range: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const variance = (input.n * input.range * input.range) / 4;
        const history = frames[frames.length - 1]?.meta["history"] as Array<{ threshold: number; bound: number; exact: number }>;
        expect(history.length).toBeGreaterThan(0);
        for (const entry of history) {
            expect(entry.exact).toBeCloseTo(oracleExact(input.n, input.range, entry.threshold), 5);
            expect(entry.bound).toBeCloseTo(oracleBound(entry.threshold, variance, input.range), 5);
            expect(entry.bound).toBeGreaterThanOrEqual(entry.exact - 1e-9);
        }
        for (let i = 1; i < history.length; i += 1) {
            expect(history[i]?.bound ?? 0).toBeLessThanOrEqual(history[i - 1]?.bound ?? 0);
            expect(history[i]?.exact ?? 0).toBeLessThanOrEqual(history[i - 1]?.exact ?? 0);
        }
    });

    it("handles a single variable where the range term dominates", () => {
        const frames = [...mod.run({ n: 1, range: 2, steps: 4 })];
        checkFrames(frames);
        const history = frames[frames.length - 1]?.meta["history"] as Array<{ threshold: number; bound: number; exact: number }>;
        for (const entry of history) {
            expect(entry.bound).toBeGreaterThanOrEqual(entry.exact - 1e-9);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
