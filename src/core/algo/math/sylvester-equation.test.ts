import { describe, expect, it } from "vitest";
import mod from "./sylvester-equation";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function multiply(a: Matrix, b: Matrix): Matrix {
    return a.map((row) => b[0]!.map((_, j) => row.reduce((sum, value, k) => sum + value * (b[k]?.[j] ?? 0), 0)));
}

function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}

function maxAbs(matrix: Matrix): number {
    return Math.max(...matrix.flat().map(Math.abs));
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Sylvester Equation", () => {
    it("recovers a known X from C = A·X + X·B", () => {
        const cases: Array<{ a: Matrix; b: Matrix; x: Matrix }> = [
            {
                a: [
                    [1, 2],
                    [0, 1],
                ],
                b: [
                    [2, 0],
                    [1, 2],
                ],
                x: [
                    [1, -1],
                    [0.5, 2],
                ],
            },
            {
                a: [
                    [0, 1],
                    [-2, -3],
                ],
                b: [
                    [3, 0],
                    [0, 4],
                ],
                x: [
                    [2, 1],
                    [-1, 0.25],
                ],
            },
            {
                a: [
                    [2, 1],
                    [1, 2],
                ],
                b: [
                    [1, 0],
                    [0, 2],
                ],
                x: [
                    [-3, 2],
                    [1.5, 0],
                ],
            },
        ];

        for (const { a, b, x } of cases) {
            const c = add(multiply(a, x), multiply(x, b));
            const list = frames({ a, b, c });
            checkShape(list);
            const final = list[list.length - 1]?.meta;
            const solution = final?.["solution"] as Matrix;
            const residual = final?.["residual"] as Matrix;
            x.forEach((row, r) => row.forEach((value, col) => expect(solution[r]?.[col]).toBeCloseTo(value, 9)));
            expect(maxAbs(residual)).toBeLessThan(1e-9);
        }
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
