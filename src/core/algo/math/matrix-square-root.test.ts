/** Residual checks, known roots, frame shape, and termination for matrix square root. */
import { describe, expect, it } from "vitest";
import mod from "./matrix-square-root";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function reshape(flat: number[], n: number): Matrix {
    return Array.from({ length: n }, (_, i) => flat.slice(i * n, (i + 1) * n));
}

function multiply(a: Matrix, b: Matrix): Matrix {
    return a.map((row) => b[0]!.map((_, j) => row.reduce((sum, value, k) => sum + value * (b[k]?.[j] ?? 0), 0)));
}

function maxDiff(a: Matrix, b: Matrix): number {
    let worst = 0;
    a.forEach((row, i) => row.forEach((value, j) => {
        worst = Math.max(worst, Math.abs(value - (b[i]?.[j] ?? 0)));
    }));
    return worst;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function lastMeta(input: unknown): Record<string, unknown> {
    const list = frames(input);
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Matrix square root", () => {
    it("produces a matrix whose square is the default input", () => {
        const meta = lastMeta(mod.defaultInput);
        expect(meta["valid"]).toBe(true);
        const y = reshape(meta["result"] as number[], 2);
        const z = reshape(meta["z"] as number[], 2);
        expect(maxDiff(multiply(y, y), [[4, 1], [1, 3]])).toBeLessThan(1e-9);
        expect(maxDiff(multiply(y, z), [[1, 0], [0, 1]])).toBeLessThan(1e-9);
    });

    it("takes exact roots of diagonal matrices", () => {
        const meta = lastMeta({ matrix: [[9, 0], [0, 4]] });
        const y = reshape(meta["result"] as number[], 2);
        expect(y[0]![0]).toBeCloseTo(3, 9);
        expect(y[1]![1]).toBeCloseTo(2, 9);
        expect(Math.abs(y[0]![1] ?? 0)).toBeLessThan(1e-9);

        const irrational = reshape(lastMeta({ matrix: [[2, 0], [0, 8]] })["result"] as number[], 2);
        expect(irrational[0]![0]).toBeCloseTo(Math.SQRT2, 9);
        expect(irrational[1]![1]).toBeCloseTo(Math.sqrt(8), 9);
    });

    it("handles a three by three symmetric positive definite matrix", () => {
        const a = [[4, 1, 0], [1, 3, 1], [0, 1, 2]];
        const meta = lastMeta({ matrix: a });
        const y = reshape(meta["result"] as number[], 3);
        expect(maxDiff(multiply(y, y), a)).toBeLessThan(1e-8);
    });

    it("rejects invalid input without throwing", () => {
        for (const matrix of [[[0]], [[1, 2, 3]], [[1, 2], [2]], [[1, 2], [3, 4], [5, 6]]]) {
            const list = frames({ matrix });
            expect(list.length).toBeGreaterThan(0);
            expect(list[list.length - 1]?.meta["valid"]).toBe(false);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames(mod.defaultInput).map((frame) => frame.codeLineNumber));
        const missing: number[] = [];
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            if (!used.has(line)) missing.push(line);
        }
        expect(missing).toEqual([]);
    });

    it("has well-shaped frames and terminates", () => {
        const list = frames(mod.defaultInput);
        checkShape(list);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(list.length);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
