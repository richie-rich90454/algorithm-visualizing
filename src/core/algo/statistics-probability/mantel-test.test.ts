/**
 * mantel-test.test.ts - independent permutation oracle, exactness bounds,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mantel-test";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function upper(matrix: Matrix): number[] {
    const out: number[] = [];
    for (let i = 0; i < matrix.length; i += 1) {
        for (let j = i + 1; j < matrix.length; j += 1) out.push(matrix[i]?.[j] ?? 0);
    }
    return out;
}

function correlation(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    const meanA = a.slice(0, n).reduce((sum, value) => sum + value, 0) / n;
    const meanB = b.slice(0, n).reduce((sum, value) => sum + value, 0) / n;
    let numerator = 0;
    let squareA = 0;
    let squareB = 0;
    for (let i = 0; i < n; i += 1) {
        const da = (a[i] ?? 0) - meanA;
        const db = (b[i] ?? 0) - meanB;
        numerator += da * db;
        squareA += da * da;
        squareB += db * db;
    }
    const scale = Math.sqrt(squareA * squareB);
    return scale === 0 ? 0 : numerator / scale;
}

function allOrders(n: number): number[][] {
    if (n <= 1) return [Array.from({ length: n }, (_v, i) => i)];
    const out: number[][] = [];
    for (const tail of allOrders(n - 1)) {
        for (let position = 0; position <= tail.length; position += 1) {
            const next = [...tail.slice(0, position), n - 1, ...tail.slice(position)];
            out.push(next);
        }
    }
    return out;
}

function oracle(a: Matrix, b: Matrix): { observed: number; pValue: number } {
    const pairsA = upper(a);
    const pairsB = upper(b);
    const observed = correlation(pairsA, pairsB);
    const orders = allOrders(a.length);
    const threshold = Math.abs(observed) - 1e-12;
    let extreme = 0;
    for (const order of orders) {
        const permuted = order.map((i) => order.map((j) => b[i]?.[j] ?? 0));
        if (Math.abs(correlation(pairsA, upper(permuted))) >= threshold) extreme += 1;
    }
    return { observed, pValue: extreme / orders.length };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 * n * n + 4);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Mantel Test", () => {
    it("matches an independent exact permutation oracle", () => {
        const input = mod.defaultInput as { a: Matrix; b: Matrix };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.a.length);
        const expected = oracle(input.a, input.b);
        const final = frames.at(-1)?.meta;
        expect(Number(final?.["observedR"])).toBeCloseTo(expected.observed, 9);
        expect(Number(final?.["pValue"])).toBeCloseTo(expected.pValue, 9);
        expect(Number(final?.["permutationCount"])).toBe(120);
    });

    it("produces a valid exact p-value that includes the observed permutation", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames.at(-1)?.meta;
        const pValue = Number(final?.["pValue"]);
        expect(pValue).toBeGreaterThanOrEqual(1 / 120);
        expect(pValue).toBeLessThanOrEqual(1);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(JSON.stringify(first.at(-1))).toBe(JSON.stringify(second.at(-1)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
