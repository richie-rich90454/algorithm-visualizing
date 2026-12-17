/** shooting-method.test.ts - Analytic sine and cosine oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./shooting-method";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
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

describe("Shooting Method", () => {
    it("converges to the exact sine slope and endpoint", () => {
        const input = mod.defaultInput as { a: number; b: number; steps: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["converged"]).toBe(true);
        expect(Number(final?.["slope"])).toBeCloseTo(1, 4);
        expect(Number(final?.["yEnd"])).toBeCloseTo(1, 4);
        expect(Number(final?.["residual"])).toBeLessThan(1e-6);
    });

    it("trajectory samples match sin(x) on the interval", () => {
        const input = mod.defaultInput as { a: number; b: number; steps: number };
        const frames = [...mod.run(input)];
        const trajectory = frames[frames.length - 1]?.meta["trajectory"] as number[];
        const h = (input.b - input.a) / input.steps;
        expect(trajectory.length).toBe(input.steps + 1);
        trajectory.forEach((value, index) => {
            expect(value).toBeCloseTo(Math.sin(input.a + index * h), 3);
        });
    });

    it("solves the cosine boundary value problem with a zero slope", () => {
        const frames = [
            ...mod.run({ a: 0, b: Math.PI / 2, ya: 1, yb: 0, slope: 1, tol: 1e-8, steps: 24 }),
        ];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["converged"]).toBe(true);
        expect(Number(final?.["slope"])).toBeCloseTo(0, 4);
        expect(Number(final?.["yEnd"])).toBeCloseTo(0, 4);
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
