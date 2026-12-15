/**
 * group-lasso.test.ts - Independent proximal gradient, sparsity, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./group-lasso";
import type { VisualFrame } from "@/types";

interface Input {
    a: number[][];
    b: number[];
    groups: number[][];
    lambda: number;
    step: number;
    iterations: number;
}

/** Independent proximal gradient loop written from the update rule. */
function reference(input: Input): number[] {
    const p = input.a[0]?.length ?? 0;
    const x = new Array<number>(p).fill(0);
    for (let t = 0; t < input.iterations; t += 1) {
        const residual = input.a.map(
            (row, i) => row.reduce((s, v, j) => s + v * (x[j] ?? 0), 0) - (input.b[i] ?? 0),
        );
        const gradient = new Array<number>(p).fill(0);
        for (let j = 0; j < p; j += 1) {
            gradient[j] = input.a.reduce(
                (s, row, i) => s + (row[j] ?? 0) * (residual[i] ?? 0),
                0,
            );
        }
        const stepped = x.map((v, j) => v - input.step * (gradient[j] ?? 0));
        for (const group of input.groups) {
            const norm = Math.sqrt(group.reduce((s, j) => s + (stepped[j] ?? 0) ** 2, 0));
            const factor = norm <= 1e-12 ? 0 : Math.max(0, 1 - (input.step * input.lambda) / norm);
            for (const j of group) {
                x[j] = (stepped[j] ?? 0) * factor;
            }
        }
    }
    return x;
}

function objective(input: Input, x: number[]): number {
    const residual = input.a.map(
        (row, i) => row.reduce((s, v, j) => s + v * (x[j] ?? 0), 0) - (input.b[i] ?? 0),
    );
    const fit = 0.5 * residual.reduce((s, r) => s + r * r, 0);
    const penalty = input.groups.reduce(
        (s, group) => s + Math.sqrt(group.reduce((t, j) => t + (x[j] ?? 0) ** 2, 0)),
        0,
    );
    return fit + input.lambda * penalty;
}

function checkFrames(frames: VisualFrame[], p: number): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(p);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("GroupLasso", () => {
    it("matches the independent proximal gradient iterates", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.a[0]?.length ?? 0);
        const final = frames[frames.length - 1];
        const expected = reference(input);
        const actual = final?.meta["coefficients"] as number[];
        actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i] ?? 0, 9));
        expect(Number(final?.meta["objective"])).toBeCloseTo(objective(input, actual), 9);
    });

    it("zeroes at least one whole group and never increases the objective", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const coefficients = final?.meta["coefficients"] as number[];
        const zeroGroups = input.groups.filter((group) =>
            group.every((j) => Math.abs(coefficients[j] ?? 0) < 1e-12),
        );
        expect(zeroGroups.length).toBeGreaterThanOrEqual(1);
        expect(input.groups.some((group) => group.every((j) => Math.abs(coefficients[j] ?? 0) > 1e-9))).toBe(true);

        const recorded = frames
            .filter((frame) => typeof frame.meta["objective"] === "number" && frame.codeLineNumber === 6)
            .map((frame) => Number(frame.meta["objective"]));
        for (let i = 1; i < recorded.length; i += 1) {
            expect(recorded[i]).toBeLessThanOrEqual((recorded[i - 1] ?? Infinity) + 1e-9);
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
