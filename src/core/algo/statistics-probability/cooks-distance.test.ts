/**
 * cooks-distance.test.ts - Leave-one-out brute-force oracle and frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./cooks-distance";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function solve(A: Matrix, b: number[]): number[] {
    const n = b.length;
    const work = A.map((row, i) => [...row, b[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(work[row]?.[col] ?? 0) > Math.abs(work[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const tmp = work[col];
        work[col] = work[pivot] ?? [];
        work[pivot] = tmp ?? [];
        const pivotRow = work[col] ?? [];
        const pivotValue = pivotRow[col] ?? 0;
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const target = work[row] ?? [];
            const factor = (target[col] ?? 0) / pivotValue;
            for (let k = 0; k <= n; k += 1) {
                target[k] = (target[k] ?? 0) - factor * (pivotRow[k] ?? 0);
            }
        }
    }
    return Array.from({ length: n }, (_, i) => (work[i]?.[n] ?? 0) / (work[i]?.[i] ?? 1));
}

function fit(X: Matrix, y: number[]): { beta: number[]; fitted: number[]; mse: number } {
    const p = X[0]?.length ?? 0;
    const XtX: Matrix = Array.from({ length: p }, (_, a) =>
        Array.from({ length: p }, (_, b) =>
            X.reduce((sum, row) => sum + (row[a] ?? 0) * (row[b] ?? 0), 0),
        ),
    );
    const Xty = Array.from({ length: p }, (_, a) =>
        X.reduce((sum, row, i) => sum + (row[a] ?? 0) * (y[i] ?? 0), 0),
    );
    const beta = solve(XtX, Xty);
    const fitted = X.map((row) =>
        row.reduce((sum, value, column) => sum + value * (beta[column] ?? 0), 0),
    );
    const sse = y.reduce((sum, value, i) => sum + (value - (fitted[i] ?? 0)) ** 2, 0);
    return { beta, fitted, mse: sse / Math.max(1, X.length - p) };
}

function bruteForceCook(X: Matrix, y: number[]): number[] {
    const { fitted, mse } = fit(X, y);
    const p = X[0]?.length ?? 0;
    return X.map((_, i) => {
        const reducedX = X.filter((__, j) => j !== i);
        const reducedY = y.filter((__, j) => j !== i);
        const reduced = fit(reducedX, reducedY);
        const changed = fitted.reduce((sum, value, j) => {
            const replacement = (X[j] ?? []).reduce(
                (acc, columnValue, column) => acc + columnValue * (reduced.beta[column] ?? 0),
                0,
            );
            return sum + (value - replacement) ** 2;
        }, 0);
        return changed / (p * mse);
    });
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.codeLineNumber === "number") {
            seenLines.add(frame.codeLineNumber);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("Cook's Distance", () => {
    it("matches a brute-force leave-one-out refit", () => {
        const input = mod.defaultInput as { X: Matrix; y: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = bruteForceCook(input.X, input.y);
        const finalMeta = frames[frames.length - 1]?.meta;
        const distances = finalMeta?.["cook"] as number[];
        distances.forEach((value, i) => {
            expect(value).toBeCloseTo(expected[i] ?? 0, 8);
        });
    });

    it("flags exactly the observations above 4/n", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const finalMeta = frames[frames.length - 1]?.meta;
        const distances = finalMeta?.["cook"] as number[];
        const threshold = Number(finalMeta?.["threshold"]);
        const influential = finalMeta?.["influential"] as number[];
        const expected = distances
            .map((value, i) => ({ value, i }))
            .filter((entry) => entry.value > threshold)
            .map((entry) => entry.i);
        expect([...influential].sort((a, b) => a - b)).toEqual(expected);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
