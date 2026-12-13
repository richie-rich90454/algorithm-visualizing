/** Circulant eigenpairs checked directly against A v = lambda v. */
import { describe, expect, it } from "vitest";
import mod from "./circulant-matrix-diagonalization";
import type { VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function buildMatrix(row: number[]): number[][] {
    const n = row.length;
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => row[(((j - i) % n) + n) % n] as number),
    );
}

function multiply(matrix: number[][], vector: Complex[]): Complex[] {
    return matrix.map((line) => {
        let re = 0;
        let im = 0;
        line.forEach((value, col) => {
            re += value * (vector[col] as Complex).re;
            im += value * (vector[col] as Complex).im;
        });
        return { re, im };
    });
}

describe("Circulant Matrix Diagonalization", () => {
    for (const row of [[4, 1, 0, 1], [1, 2, 3, 4], [2, 5, 5]]) {
        it(`verifies every eigenpair for (${row.join(",")})`, () => {
            const frames = [...mod.run({ row })];
            checkFrames(frames, row.length === 4);
            const final = frames[frames.length - 1];
            const eigenvalues = final?.meta.eigenvalues as unknown as Complex[];
            expect(eigenvalues).toHaveLength(row.length);

            const matrix = buildMatrix(row);
            const n = row.length;
            eigenvalues.forEach((lambda, k) => {
                const vector: Complex[] = Array.from({ length: n }, (_, j) => ({
                    re: Math.cos((2 * Math.PI * k * j) / n),
                    im: Math.sin((2 * Math.PI * k * j) / n),
                }));
                const left = multiply(matrix, vector);
                left.forEach((value, i) => {
                    const expectedRe = lambda.re * vector[i]!.re - lambda.im * vector[i]!.im;
                    const expectedIm = lambda.re * vector[i]!.im + lambda.im * vector[i]!.re;
                    expect(Math.abs(value.re - expectedRe)).toBeLessThan(1e-9);
                    expect(Math.abs(value.im - expectedIm)).toBeLessThan(1e-9);
                });
            });

            const trace = eigenvalues.reduce((sum, value) => sum + value.re, 0);
            expect(Math.abs(trace - row.length * (row[0] as number))).toBeLessThan(1e-9);
            expect(Math.abs(eigenvalues[0]!.re - row.reduce((sum, value) => sum + value, 0))).toBeLessThan(1e-9);
            expect(Math.abs(eigenvalues[0]!.im)).toBeLessThan(1e-9);
        });
    }

    it("recovers the known real eigenvalues of a symmetric circulant", () => {
        const row = [4, 1, 0, 1];
        const frames = [...mod.run({ row })];
        const eigenvalues = frames[frames.length - 1]?.meta.eigenvalues as unknown as Complex[];
        const real = eigenvalues.map((value) => Math.round(value.re));
        expect(real).toEqual([6, 4, 2, 4]);
        eigenvalues.forEach((value) => expect(Math.abs(value.im)).toBeLessThan(1e-9));
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(JSON.stringify(second.map((frame) => frame.meta))).toBe(
            JSON.stringify(first.map((frame) => frame.meta)),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
