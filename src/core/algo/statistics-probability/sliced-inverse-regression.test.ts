/**
 * sliced-inverse-regression.test.ts - Independent angle-scan SIR oracle,
 * covariance check, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sliced-inverse-regression";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[][];
    y: number[];
    slices: number;
}

/** Independent SIR via standardization, slicing, and an angle scan. */
function reference(input: Input): { gamma: number[][]; direction: [number, number]; eigenvalue: number } {
    const n = input.x.length;
    const mean = [0, 1].map((c) => input.x.reduce((s, row) => s + (row[c] ?? 0), 0) / n);
    const sd = [0, 1].map((c) => {
        const m = mean[c] ?? 0;
        return Math.sqrt(input.x.reduce((s, row) => s + ((row[c] ?? 0) - m) ** 2, 0) / n) || 1;
    });
    const z = input.x.map((row) => [((row[0] ?? 0) - (mean[0] ?? 0)) / (sd[0] ?? 1), ((row[1] ?? 0) - (mean[1] ?? 0)) / (sd[1] ?? 1)]);
    const order = input.y.map((_, i) => i).sort((a, b) => ((input.y[a] ?? 0) - (input.y[b] ?? 0)) || a - b);
    const sliceOf = new Array<number>(n).fill(0);
    for (let h = 0; h < input.slices; h += 1) {
        for (let i = Math.floor((h * n) / input.slices); i < Math.floor(((h + 1) * n) / input.slices); i += 1) {
            sliceOf[order[i] ?? 0] = h;
        }
    }
    const overall = [0, 1].map((c) => z.reduce((s, row) => s + (row[c] ?? 0), 0) / n);
    const gamma = [
        [0, 0],
        [0, 0],
    ];
    for (let h = 0; h < input.slices; h += 1) {
        const members = order.filter((i) => sliceOf[i] === h);
        const m = [0, 1].map((c) => members.reduce((s, i) => s + (z[i]?.[c] ?? 0), 0) / members.length);
        const c = [(m[0] ?? 0) - (overall[0] ?? 0), (m[1] ?? 0) - (overall[1] ?? 0)];
        const w = members.length / n;
        (gamma[0] as number[])[0] = (gamma[0]?.[0] ?? 0) + w * (c[0] ?? 0) ** 2;
        (gamma[0] as number[])[1] = (gamma[0]?.[1] ?? 0) + w * (c[0] ?? 0) * (c[1] ?? 0);
        (gamma[1] as number[])[0] = (gamma[1]?.[0] ?? 0) + w * (c[1] ?? 0) * (c[0] ?? 0);
        (gamma[1] as number[])[1] = (gamma[1]?.[1] ?? 0) + w * (c[1] ?? 0) ** 2;
    }
    let bestAngle = 0;
    let bestValue = Number.NEGATIVE_INFINITY;
    for (let k = 0; k <= 200000; k += 1) {
        const angle = (Math.PI * k) / 200000;
        const v = [Math.cos(angle), Math.sin(angle)];
        const a = gamma[0]?.[0] ?? 0;
        const b = gamma[0]?.[1] ?? 0;
        const c = gamma[1]?.[1] ?? 0;
        const value = a * v[0]! * v[0]! + 2 * b * v[0]! * v[1]! + c * v[1]! * v[1]!;
        if (value > bestValue) {
            bestValue = value;
            bestAngle = angle;
        }
    }
    return { gamma, direction: [Math.cos(bestAngle), Math.sin(bestAngle)], eigenvalue: bestValue };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? 0);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("Sliced Inverse Regression", () => {
    it("matches an independent covariance and angle-scan direction", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const gammaFrame = frames.find((f) => f.codeLineNumber === 4);
        const gamma = gammaFrame?.meta["gamma"] as number[][];
        for (let r = 0; r < 2; r += 1) {
            for (let c = 0; c < 2; c += 1) {
                expect(gamma[r]?.[c]).toBeCloseTo(expected.gamma[r]?.[c] ?? 0, 9);
            }
        }
        const final = frames[frames.length - 1]?.meta;
        const direction = final?.["direction"] as number[];
        const dot = (direction[0] ?? 0) * expected.direction[0] + (direction[1] ?? 0) * expected.direction[1];
        expect(Math.abs(dot)).toBeGreaterThan(0.999);
        const eigenvalues = final?.["eigenvalues"] as number[];
        expect(eigenvalues[0]).toBeCloseTo(expected.eigenvalue, 6);
    });

    it("keeps the covariance symmetric and positive semidefinite", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const gammaFrame = frames.find((f) => f.codeLineNumber === 4);
        const gamma = gammaFrame?.meta["gamma"] as number[][];
        expect(gamma[0]?.[1]).toBeCloseTo(gamma[1]?.[0] ?? 0, 12);
        const a = gamma[0]?.[0] ?? 0;
        const b = gamma[0]?.[1] ?? 0;
        const c = gamma[1]?.[1] ?? 0;
        expect(a).toBeGreaterThanOrEqual(-1e-12);
        expect(c).toBeGreaterThanOrEqual(-1e-12);
        expect(a * c - b * b).toBeGreaterThanOrEqual(-1e-12);
    });

    it("is deterministic", () => {
        const run = (): string => {
            const frames = [...mod.run(mod.defaultInput)];
            const final = frames[frames.length - 1]?.meta;
            return JSON.stringify({ direction: final?.["direction"], eigenvalues: final?.["eigenvalues"], gamma: final?.["gamma"] });
        };
        expect(run()).toBe(run());
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
