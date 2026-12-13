/** quantum-natural-gradient.test.ts - Dense-matrix oracle, finite-difference metric, monotone energy, frame shape. */

import { describe, expect, it } from "vitest";
import mod, {
    circuitState,
    energyOf,
    gradientOf,
    metricOf,
    qngRun,
} from "./quantum-natural-gradient";
import type { VisualFrame } from "@/types";

type C = { re: number; im: number };
const cAdd = (a: C, b: C): C => ({ re: a.re + b.re, im: a.im + b.im });
const cSub = (a: C, b: C): C => ({ re: a.re - b.re, im: a.im - b.im });
const cMul = (a: C, b: C): C => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const cScale = (a: C, s: number): C => ({ re: a.re * s, im: a.im * s });

function kron(a: number[][], b: number[][]): number[][] {
    const out = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < 2; i += 1)
        for (let j = 0; j < 2; j += 1)
            for (let k = 0; k < 2; k += 1)
                for (let l = 0; l < 2; l += 1) out[2 * i + k]![2 * j + l] = a[i]![j]! * b[k]![l]!;
    return out;
}

const I2 = [
    [1, 0],
    [0, 1],
];
const X2 = [
    [0, 1],
    [1, 0],
];
const Z2 = [
    [1, 0],
    [0, -1],
];

function matVec(matrix: number[][], vector: C[]): C[] {
    return matrix.map((row) =>
        row.reduce((sum, entry, j) => cAdd(sum, cScale(vector[j]!, entry)), { re: 0, im: 0 } as C),
    );
}

function referenceState(theta: number[]): C[] {
    const ry = (angle: number) => {
        const c = Math.cos(angle / 2);
        const s = Math.sin(angle / 2);
        return [
            [c, -s],
            [s, c],
        ];
    };
    const ry0 = kron(ry(theta[0] ?? 0), I2);
    const cnot = [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 0, 1],
        [0, 0, 1, 0],
    ];
    const ry1 = kron(I2, ry(theta[1] ?? 0));
    const start: C[] = [
        { re: 1, im: 0 },
        { re: 0, im: 0 },
        { re: 0, im: 0 },
        { re: 0, im: 0 },
    ];
    return matVec(ry1, matVec(cnot, matVec(ry0, start)));
}

const H = (() => {
    const terms: Array<[number, number[][]]> = [
        [0.6, kron(Z2, I2)],
        [0.4, kron(I2, Z2)],
        [0.5, kron(X2, X2)],
        [0.3, kron(Z2, Z2)],
    ];
    return Array.from({ length: 4 }, (_, i) =>
        Array.from({ length: 4 }, (_, j) => terms.reduce((s, [w, m]) => s + w * m[i]![j]!, 0)),
    );
})();

function referenceEnergy(theta: number[]): number {
    const state = referenceState(theta);
    let energy = 0;
    for (let i = 0; i < 4; i += 1)
        for (let j = 0; j < 4; j += 1)
            energy +=
                state[i]!.re * H[i]![j]! * state[j]!.re + state[i]!.im * H[i]![j]! * state[j]!.im;
    return energy;
}

function referenceMetric(theta: number[]): number[][] {
    const h = 1e-5;
    const derivatives: C[][] = theta.map((_, i) => {
        const plus = [...theta];
        const minus = [...theta];
        plus[i] = (plus[i] ?? 0) + h;
        minus[i] = (minus[i] ?? 0) - h;
        const a = referenceState(plus);
        const b = referenceState(minus);
        return a.map((value, index) => cScale(cSub(value, b[index]!), 1 / (2 * h)));
    });
    const state = referenceState(theta);
    return theta.map((_, i) =>
        theta.map((_, j) => {
            let overlap: C = { re: 0, im: 0 };
            for (let k = 0; k < 4; k += 1)
                overlap = cAdd(
                    overlap,
                    cMul(
                        { re: derivatives[i]![k]!.re, im: -derivatives[i]![k]!.im },
                        derivatives[j]![k]!,
                    ),
                );
            let cross: C = { re: 0, im: 0 };
            for (let k = 0; k < 4; k += 1)
                cross = cAdd(
                    cross,
                    cMul({ re: derivatives[i]![k]!.re, im: -derivatives[i]![k]!.im }, state[k]!),
                );
            let back: C = { re: 0, im: 0 };
            for (let k = 0; k < 4; k += 1)
                back = cAdd(
                    back,
                    cMul({ re: state[k]!.re, im: -state[k]!.im }, derivatives[j]![k]!),
                );
            return overlap.re - cMul(cross, back).re;
        }),
    );
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(12);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length);
}

describe("Quantum natural gradient", () => {
    it("matches a dense-matrix state and energy oracle", () => {
        for (const theta of [
            [0.3, -0.2],
            [1.1, 0.7],
            [-2, 0.4],
        ]) {
            const state = circuitState(theta);
            const expected = referenceState(theta);
            for (let i = 0; i < 4; i += 1) {
                expect(state[i]!.re).toBeCloseTo(expected[i]!.re, 12);
                expect(state[i]!.im).toBeCloseTo(expected[i]!.im, 12);
            }
            expect(energyOf(theta)).toBeCloseTo(referenceEnergy(theta), 12);
        }
    });

    it("matches finite-difference gradients and metrics", () => {
        const theta = [0.3, -0.2];
        const gradient = gradientOf(theta);
        const h = 1e-5;
        for (let i = 0; i < 2; i += 1) {
            const plus = [...theta];
            const minus = [...theta];
            plus[i] = (plus[i] ?? 0) + h;
            minus[i] = (minus[i] ?? 0) - h;
            expect(gradient[i]).toBeCloseTo(
                (referenceEnergy(plus) - referenceEnergy(minus)) / (2 * h),
                5,
            );
        }
        const metric = metricOf(theta);
        const expected = referenceMetric(theta);
        for (let i = 0; i < 2; i += 1) {
            for (let j = 0; j < 2; j += 1) expect(metric[i]![j]).toBeCloseTo(expected[i]![j]!, 4);
        }
        expect(metric[0]![1]).toBeCloseTo(metric[1]![0]!, 12);
        expect(
            metric[0]![0]! * metric[1]![1]! - metric[0]![1]! * metric[1]![0]!,
        ).toBeGreaterThanOrEqual(0);
    });

    it("never increases the energy and keeps the metric positive semidefinite", () => {
        const result = qngRun({});
        expect(result.history.length).toBe(8);
        let previous = energyOf([0.3, -0.2]);
        for (const iteration of result.history) {
            expect(iteration.energy).toBeLessThanOrEqual(previous + 1e-12);
            previous = iteration.energy;
            expect(iteration.metric[0]![0]).toBeGreaterThanOrEqual(0);
            expect(iteration.metric[1]![1]).toBeGreaterThanOrEqual(0);
        }
        expect(result.finalEnergy).toBeLessThan(energyOf([0.3, -0.2]));
        expect(result.regularizedSteps).toBeGreaterThanOrEqual(0);
    });

    it("is deterministic and emits well-formed frames covering every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]!.meta["done"]).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
