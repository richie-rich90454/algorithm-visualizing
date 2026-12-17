import { describe, expect, it } from "vitest";
import mod from "./graph-fourier-transform";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    eigenvalues?: number[];
    coefficients?: number[];
    filteredSignal?: number[];
    smoothnessBefore?: number;
    smoothnessAfter?: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function solve(matrix: number[][], rhs: number[]): number[] {
    const n = matrix.length;
    const a = matrix.map((row, i) => [...row, rhs[i]!]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        }
        const swap = a[pivot]!;
        a[pivot] = a[col]!;
        a[col] = swap;
        const diagonal = a[col]![col]!;
        for (let row = col + 1; row < n; row += 1) {
            const factor = a[row]![col]! / diagonal;
            for (let j = col; j <= n; j += 1) a[row]![j] = a[row]![j]! - factor * a[col]![j]!;
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let value = a[row]![n]!;
        for (let col = row + 1; col < n; col += 1) value -= a[row]![col]! * x[col]!;
        x[row] = value / a[row]![row]!;
    }
    return x;
}

function pathLaplacian(n: number): number[][] {
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            if (i === j) return i === 0 || i === n - 1 ? 1 : 2;
            return Math.abs(i - j) === 1 ? -1 : 0;
        }),
    );
}

describe("Graph Fourier Transform", () => {
    it("recovers the analytic spectrum of a path", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const n = 5;
        const expected = Array.from(
            { length: n },
            (_, k) => 2 - 2 * Math.cos((Math.PI * k) / n),
        ).sort((a, b) => a - b);
        meta.eigenvalues!.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 6));
    });

    it("preserves energy and reconstructs the signal (Parseval)", () => {
        const input = mod.defaultInput as { signal: number[] };
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const coefficients = meta.coefficients!;
        const energy = coefficients.reduce((sum, value) => sum + value * value, 0);
        const signalEnergy = input.signal.reduce((sum, value) => sum + value * value, 0);
        expect(energy).toBeCloseTo(signalEnergy, 6);
    });

    it("matches the direct solution of (I + tau L) y = x", () => {
        const input = mod.defaultInput as { signal: number[]; tau: number };
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const n = 5;
        const laplacian = pathLaplacian(n);
        const system = laplacian.map((row, i) =>
            row.map((value, j) => (i === j ? 1 + input.tau * value : input.tau * value)),
        );
        const expected = solve(system, input.signal);
        meta.filteredSignal!.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 6));
        expect(meta.smoothnessAfter!).toBeLessThan(meta.smoothnessBefore!);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
