/**
 * jackson-network.test.ts - Independent Gaussian-elimination solve of the
 * traffic equations, product-form means, frame shape, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./jackson-network";
import type { VisualFrame } from "@/types";

interface Input {
    serviceRates: number[];
    externalArrivals: number[];
    routing: number[][];
    tolerance: number;
    maxIterations: number;
}

/** Solve A x = b by Gaussian elimination with partial pivoting. */
function solve(a: number[][], b: number[]): number[] {
    const n = b.length;
    const m = a.map((row, i) => [...row, b[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = row;
        }
        const swap = m[col] ?? [];
        m[col] = m[pivot] ?? [];
        m[pivot] = swap;
        const pivotValue = m[col]?.[col] ?? 1;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (m[row]?.[col] ?? 0) / pivotValue;
            for (let k = col; k <= n; k += 1) {
                m[row]![k] = (m[row]?.[k] ?? 0) - factor * (m[col]?.[k] ?? 0);
            }
        }
    }
    const x = Array.from({ length: n }, () => 0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let acc = m[row]?.[n] ?? 0;
        for (let k = row + 1; k < n; k += 1) acc -= (m[row]?.[k] ?? 0) * (x[k] ?? 0);
        x[row] = acc / (m[row]?.[row] ?? 1);
    }
    return x;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Jackson Network", () => {
    it("matches the independent linear solve of the traffic equations", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const n = input.serviceRates.length;
        const a = Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - (input.routing[j]?.[i] ?? 0)),
        );
        const expected = solve(a, input.externalArrivals);
        const final = frames[frames.length - 1]?.meta;
        const lambda = final?.["lambda"] as number[];
        lambda.forEach((value, i) => {
            expect(value).toBeCloseTo(expected[i] ?? 0, 4);
        });
    });

    it("reports utilizations and product-form means consistently", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const lambda = final?.["lambda"] as number[];
        const rho = final?.["rho"] as number[];
        const mean = final?.["mean"] as number[];
        let total = 0;
        lambda.forEach((value, i) => {
            const expectedRho = value / (input.serviceRates[i] ?? 1);
            expect(rho[i] ?? 0).toBeCloseTo(expectedRho, 12);
            expect(expectedRho).toBeLessThan(1);
            expect(mean[i] ?? 0).toBeCloseTo(expectedRho / (1 - expectedRho), 9);
            total += expectedRho / (1 - expectedRho);
        });
        expect(Number(final?.["total"])).toBeCloseTo(total, 9);
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
