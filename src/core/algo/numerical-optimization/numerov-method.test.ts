/** numerov-method.test.ts - Independent recurrence, exact solution, convergence order, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./numerov-method";
import type { VisualFrame } from "@/types";

interface Input {
    h: number;
    k: number;
    y0: number;
    steps: number;
    y1?: number;
}

function reference(input: Input): number[] {
    const y1 = input.y1 ?? input.y0 * Math.cos(input.k * input.h);
    const alpha = 1 + (input.k * input.k * input.h * input.h) / 12;
    const beta = 1 - (5 * input.k * input.k * input.h * input.h) / 12;
    const values = [input.y0, y1];
    for (let i = 1; i < input.steps; i += 1) {
        values.push((2 * beta * (values[i] ?? 0) - alpha * (values[i - 1] ?? 0)) / alpha);
    }
    return values;
}

function finalValues(input: Input): number[] {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta["values"] as number[];
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(3);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(input.steps + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("Numerov Method", () => {
    it("matches the independent three-term recurrence", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = reference(input);
        const actual = frames[frames.length - 1]?.meta["values"] as number[];
        expect(actual.length).toBe(expected.length);
        actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index] ?? 0, 12));
    });

    it("tracks the exact harmonic solution", () => {
        const values = finalValues({ h: 0.1, k: 1, y0: 1, steps: 10 });
        values.forEach((value, index) => {
            expect(Math.abs(value - Math.cos(index * 0.1))).toBeLessThan(1e-4);
        });
    });

    it("converges at fourth order as the step is halved", () => {
        const coarse = finalValues({ h: 0.1, k: 1, y0: 1, steps: 10 });
        const fine = finalValues({ h: 0.05, k: 1, y0: 1, steps: 20 });
        const errorCoarse = Math.max(...coarse.map((v, i) => Math.abs(v - Math.cos(i * 0.1))));
        const errorFine = Math.max(...fine.map((v, i) => Math.abs(v - Math.cos(i * 0.05))));
        expect(errorFine).toBeGreaterThan(0);
        expect(errorCoarse / errorFine).toBeGreaterThan(8);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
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
