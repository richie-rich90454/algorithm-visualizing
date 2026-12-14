/**
 * breusch-godfrey-test.test.ts - Independent least-squares and LM oracle,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./breusch-godfrey-test";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    y: number[];
    lags: number;
}

/** LU solver with partial pivoting, written independently of the module. */
function solveLU(matrix: number[][], rhs: number[]): number[] {
    const size = rhs.length;
    const a = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let k = 0; k < size; k += 1) {
        let pivot = k;
        for (let row = k + 1; row < size; row += 1) {
            if (Math.abs(a[row]?.[k] ?? 0) > Math.abs(a[pivot]?.[k] ?? 0)) {
                pivot = row;
            }
        }
        [a[k], a[pivot]] = [a[pivot] ?? [], a[k] ?? []];
        for (let row = k + 1; row < size; row += 1) {
            const factor = (a[row]?.[k] ?? 0) / (a[k]?.[k] ?? 1);
            for (let col = k; col <= size; col += 1) {
                a[row]![col] = (a[row]?.[col] ?? 0) - factor * (a[k]?.[col] ?? 0);
            }
        }
    }
    const solution = new Array<number>(size).fill(0);
    for (let row = size - 1; row >= 0; row -= 1) {
        let sum = a[row]?.[size] ?? 0;
        for (let col = row + 1; col < size; col += 1) {
            sum -= (a[row]?.[col] ?? 0) * (solution[col] ?? 0);
        }
        solution[row] = sum / (a[row]?.[row] ?? 1);
    }
    return solution;
}

function leastSquares(response: number[], columns: number[][]) {
    const n = response.length;
    const p = columns.length;
    const xtx = Array.from({ length: p }, (_, i) =>
        Array.from({ length: p }, (_, j) =>
            columns[i]!.reduce((acc, value, t) => acc + value * columns[j]![t]!, 0),
        ),
    );
    const xty = columns.map((column) =>
        column.reduce((acc, value, t) => acc + value * response[t]!, 0),
    );
    const beta = solveLU(xtx, xty);
    const residuals = response.map(
        (value, t) => value - columns.reduce((acc, column, i) => acc + beta[i]! * column[t]!, 0),
    );
    const mean = response.reduce((acc, value) => acc + value, 0) / n;
    const ssr = residuals.reduce((acc, value) => acc + value * value, 0);
    const sst = response.reduce((acc, value) => acc + (value - mean) ** 2, 0);
    return { beta, residuals, r2: sst > 0 ? 1 - ssr / sst : 0 };
}

function oracle(input: Input) {
    const n = input.x.length;
    const ones = new Array<number>(n).fill(1);
    const main = leastSquares(input.y, [ones, input.x]);
    const columns = [ones, input.x];
    for (let lag = 1; lag <= input.lags; lag += 1) {
        columns.push(main.residuals.map((_, t) => (t >= lag ? main.residuals[t - lag]! : 0)));
    }
    const auxiliary = leastSquares(main.residuals, columns);
    const lm = n * auxiliary.r2;
    return { lm, r2: auxiliary.r2, pValue: Math.exp(-lm / 2) };
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bars);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

describe("Breusch-Godfrey Test", () => {
    it("matches an independent least-squares and LM oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.y.length);
        const expected = oracle(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["lm"])).toBeCloseTo(expected.lm, 8);
        expect(Number(final?.["pValue"])).toBeCloseTo(expected.pValue, 8);
    });

    it("keeps the statistic nonnegative and the p-value in range", () => {
        const final = [...mod.run(mod.defaultInput)].at(-1)?.meta;
        expect(Number(final?.["lm"])).toBeGreaterThanOrEqual(0);
        expect(Number(final?.["pValue"])).toBeGreaterThanOrEqual(0);
        expect(Number(final?.["pValue"])).toBeLessThanOrEqual(1);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
