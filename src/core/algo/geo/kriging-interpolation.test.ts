import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./kriging-interpolation";

type Pt = [number, number];
type Sample = { point: Pt; value: number };

function framesOf(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        covered.add(frame.codeLineNumber!);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
    });
    expect([...covered].sort((a, b) => a - b)).toEqual(module.pseudocode!.map((_, i) => i));
}

function semivariance(a: Pt, b: Pt, range: number, sill: number): number {
    const h = Math.hypot(a[0] - b[0], a[1] - b[1]);
    return sill * (1 - Math.exp(-h / range));
}

function buildSystem(samples: Sample[], query: Pt, range: number, sill: number): { matrix: number[][]; rhs: number[] } {
    const n = samples.length;
    const matrix: number[][] = Array.from({ length: n + 1 }, () => Array.from({ length: n + 1 }, () => 0));
    const rhs: number[] = Array.from({ length: n + 1 }, () => 0);
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) matrix[i]![j] = semivariance(samples[i]!.point, samples[j]!.point, range, sill);
        matrix[i]![n] = 1;
        matrix[n]![i] = 1;
        rhs[i] = semivariance(samples[i]!.point, query, range, sill);
    }
    rhs[n] = 1;
    return { matrix, rhs };
}

function* permutations(items: number[], k = 0): Generator<number[]> {
    if (k === items.length) {
        yield [...items];
        return;
    }
    for (let i = k; i < items.length; i += 1) {
        [items[k], items[i]] = [items[i]!, items[k]!];
        yield* permutations(items, k + 1);
        [items[k], items[i]] = [items[i]!, items[k]!];
    }
}

/** Brute-force determinant by the Leibniz formula over all permutations. */
function determinant(matrix: number[][]): number {
    const n = matrix.length;
    let total = 0;
    for (const permutation of permutations([...Array(n).keys()])) {
        let inversions = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) if (permutation[i]! > permutation[j]!) inversions += 1;
        }
        let product = 1;
        for (let i = 0; i < n; i += 1) product *= matrix[i]![permutation[i]!]!;
        total += (inversions % 2 === 0 ? 1 : -1) * product;
    }
    return total;
}

function cramer(matrix: number[][], rhs: number[]): number[] {
    const base = determinant(matrix);
    return rhs.map((_, column) => {
        const replaced = matrix.map((row, i) => row.map((value, j) => (j === column ? rhs[i]! : value)));
        return determinant(replaced) / base;
    });
}

describe("Ordinary Kriging", () => {
    it("terminates with well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(module.defaultInput));
    });

    it("matches a brute-force Cramer solve for the first query", () => {
        const { samples, queries, range, sill } = module.defaultInput as {
            samples: Sample[];
            queries: Pt[];
            range: number;
            sill: number;
        };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const weights = last.meta.weights as number[][];
        const { matrix, rhs } = buildSystem(samples, queries[0]!, range, sill);
        const expected = cramer(matrix, rhs).slice(0, samples.length);
        expected.forEach((value, j) => expect(weights[0]![j]).toBeCloseTo(value, 6));
    });

    it("has unit-sum weights and reproduces samples exactly", () => {
        const { samples } = module.defaultInput as { samples: Sample[] };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const weights = last.meta.weights as number[][];
        for (const row of weights) expect(row.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 6);

        for (const sample of samples) {
            const run = framesOf({ samples, queries: [sample.point] });
            const end = run[run.length - 1]!;
            const prediction = (end.meta.predictions as number[])[0]!;
            expect(prediction).toBeCloseTo(sample.value, 6);
        }
    });

    it("reproduces a constant field and is deterministic", () => {
        const constant: Sample[] = [
            { point: [0, 0], value: 42 },
            { point: [2, 1], value: 42 },
            { point: [1, 3], value: 42 },
        ];
        const run = framesOf({ samples: constant, queries: [[1, 1], [3, 3]] });
        const end = run[run.length - 1]!;
        for (const prediction of end.meta.predictions as number[]) expect(prediction).toBeCloseTo(42, 9);

        expect(JSON.stringify(framesOf(module.defaultInput))).toBe(
            JSON.stringify(framesOf(module.defaultInput)),
        );
    });
});
