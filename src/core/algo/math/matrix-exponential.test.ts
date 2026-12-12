/** Independent Taylor oracle, frame shape, determinism, and termination for the matrix exponential. */
import { describe, expect, it } from "vitest";
import mod from "./matrix-exponential";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function mul(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < n; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            return sum;
        }),
    );
}
function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}
function scale(a: Matrix, c: number): Matrix {
    return a.map((row) => row.map((value) => value * c));
}

/** Plain unscaled Taylor series, deliberately independent of the module. */
function naiveExpm(a: Matrix): Matrix {
    const n = a.length;
    let sum: Matrix = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
    let term = sum.map((row) => [...row]);
    for (let k = 1; k <= 150; k += 1) {
        term = scale(mul(term, a), 1 / k);
        sum = add(sum, term);
    }
    return sum;
}

function expectClose(actual: Matrix, expected: Matrix, tolerance = 1e-7): void {
    expect(actual.length).toBe(expected.length);
    for (let i = 0; i < expected.length; i += 1) {
        for (let j = 0; j < (expected[i]?.length ?? 0); j += 1) {
            expect(Math.abs((actual[i]?.[j] ?? 0) - (expected[i]?.[j] ?? 0))).toBeLessThan(tolerance);
        }
    }
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Matrix Exponential", () => {
    const cases: Matrix[] = [
        [[0, -2], [2, 0]],
        [[1, 2], [3, 4]],
        [[0.5]],
        [[0, 1], [0, 0]],
        [[2, 0], [0, -1]],
        [[-1, 0.5], [0.25, 1]],
    ];

    for (const matrix of cases) {
        it(`matches the naive series for ${JSON.stringify(matrix)}`, () => {
            const frames = [...mod.run({ matrix })];
            checkFrames(frames, JSON.stringify(matrix) === JSON.stringify((mod.defaultInput as { matrix: number[][] }).matrix));
            const result = frames[frames.length - 1]?.entities.map((entity) => Number(entity.value)) ?? [];
            const n = matrix.length;
            const actual: Matrix = Array.from({ length: n }, (_, i) => result.slice(i * n, (i + 1) * n));
            expectClose(actual, naiveExpm(matrix));
        });
    }

    it("gives the rotation by two radians for the default generator", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const result = frames[frames.length - 1]?.entities.map((entity) => Number(entity.value)) ?? [];
        expectClose([[result[0] ?? 0, result[1] ?? 0], [result[2] ?? 0, result[3] ?? 0]], [
            [Math.cos(2), -Math.sin(2)],
            [Math.sin(2), Math.cos(2)],
        ]);
    });

    it("satisfies exp(A) exp(-A) = I", () => {
        const matrix = [[1, 2], [3, 4]];
        const negated = matrix.map((row) => row.map((value) => -value));
        const forward = [...mod.run({ matrix })];
        const backward = [...mod.run({ matrix: negated })];
        const flatten = (frames: VisualFrame[]) => frames[frames.length - 1]?.entities.map((entity) => Number(entity.value)) ?? [];
        const f = flatten(forward);
        const b = flatten(backward);
        const product = mul([[f[0] ?? 0, f[1] ?? 0], [f[2] ?? 0, f[3] ?? 0]], [[b[0] ?? 0, b[1] ?? 0], [b[2] ?? 0, b[3] ?? 0]]);
        expectClose(product, [[1, 0], [0, 1]], 1e-6);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
