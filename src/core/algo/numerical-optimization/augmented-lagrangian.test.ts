/** augmented-lagrangian.test.ts - Independent recurrence, consistency, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./augmented-lagrangian";
import type { VisualFrame } from "@/types";

interface Params {
    x: number;
    multiplier: number;
    penalty: number;
    iterations: number;
    tolerance: number;
}

/** Independent replay of the outer recurrence. */
function reference(p: Params) {
    let x = p.x;
    let lambda = p.multiplier;
    let rho = p.penalty;
    for (let i = 0; i < p.iterations && Math.abs(x - 1) >= p.tolerance; i += 1) {
        x = (6 - lambda + rho) / (2 + rho);
        lambda += rho * (x - 1);
        rho = Math.min(1000, rho * 1.5);
    }
    return { x, lambda, rho };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const x = Number(frame.meta["x"]);
        expect(Number(frame.meta["constraint"])).toBeCloseTo(x - 1, 12);
        expect(Number(frame.meta["objective"])).toBeCloseTo((x - 3) ** 2, 12);
    });
}

describe("AugmentedLagrangian", () => {
    it("matches an independent recurrence and reaches the constrained optimum", () => {
        const params = mod.defaultInput as Params;
        const frames = [...mod.run(params)];
        checkFrames(frames);
        const expected = reference(params);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["x"])).toBeCloseTo(expected.x, 10);
        expect(Number(meta?.["lambda"])).toBeCloseTo(expected.lambda, 10);
        expect(Number(meta?.["rho"])).toBeCloseTo(expected.rho, 10);
        expect(Number(meta?.["x"])).toBeCloseTo(1, 6);
        expect(Math.abs(Number(meta?.["constraint"]))).toBeLessThan(1e-6);
        expect(Number(meta?.["objective"])).toBeCloseTo(4, 6);
        expect(meta?.["converged"]).toBe(true);
    });

    it("keeps the penalty weight nondecreasing", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let previous = -Infinity;
        for (const frame of frames) {
            const rho = Number(frame.meta["rho"]);
            expect(rho).toBeGreaterThanOrEqual(previous);
            previous = rho;
        }
    });

    it("produces identical frames on repeated runs", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
