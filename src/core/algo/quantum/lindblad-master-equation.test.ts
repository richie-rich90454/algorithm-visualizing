/**
 * lindblad-master-equation.test.ts - Analytic amplitude-damping oracle,
 * unitary sanity check, physical invariants, frame shape, determinism, and
 * termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./lindblad-master-equation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function metaOf(frame: VisualFrame): Record<string, unknown> {
    return frame.meta as Record<string, unknown>;
}

describe("LindbladMasterEquation", () => {
    it("matches the analytic amplitude-damping solution", () => {
        const gamma = 0.8;
        const dt = 0.02;
        const steps = 100;
        const frames = [...mod.run({ omega: 0, drive: 0, gamma, dt, steps, initial: "excited" })];
        checkFrames(frames);
        const last = metaOf(frames[frames.length - 1]!);
        const populations = last["populations"] as number[];
        const time = Number(last["time"]);
        expect(time).toBeCloseTo(steps * dt, 9);
        expect(populations[1]!).toBeCloseTo(Math.exp(-gamma * time), 4);
        expect(populations[0]!).toBeCloseTo(1 - Math.exp(-gamma * time), 4);
        expect(Number(last["trace"])).toBeCloseTo(1, 9);
    });

    it("keeps every frame physical", () => {
        const frames = [...mod.run({ omega: 1, drive: 2, gamma: 0.4, steps: 30, dt: 0.05 })];
        for (const frame of frames) {
            const meta = metaOf(frame);
            const real = meta["real"] as number[];
            const imaginary = meta["imaginary"] as number[];
            const populations = meta["populations"] as number[];
            expect(Number(meta["trace"])).toBeCloseTo(1, 8);
            expect(populations[0]!).toBeGreaterThanOrEqual(-1e-9);
            expect(populations[1]!).toBeGreaterThanOrEqual(-1e-9);
            const determinant =
                populations[0]! * populations[1]! -
                ((real[1] ?? 0) ** 2 + (imaginary[1] ?? 0) ** 2);
            expect(determinant).toBeGreaterThanOrEqual(-1e-9);
            expect(real[1]).toBeCloseTo(real[2] ?? 0, 9);
            expect(imaginary[1]).toBeCloseTo(-(imaginary[2] ?? 0), 9);
            const purity = Number(meta["purity"]);
            expect(purity).toBeGreaterThanOrEqual(-1e-9);
            expect(purity).toBeLessThanOrEqual(1 + 1e-9);
        }
    });

    it("keeps a pure superposition pure when there is no dissipation", () => {
        const frames = [
            ...mod.run({ omega: 2, drive: 0, gamma: 0, dt: 0.01, steps: 40, initial: "plus" }),
        ];
        const last = metaOf(frames[frames.length - 1]!);
        const populations = last["populations"] as number[];
        expect(populations[0]!).toBeCloseTo(0.5, 6);
        expect(populations[1]!).toBeCloseTo(0.5, 6);
        expect(Number(last["coherence"])).toBeCloseTo(0.5, 6);
        expect(Number(last["purity"])).toBeCloseTo(1, 6);
    });

    it("is deterministic across repeated runs", () => {
        const input = { omega: 1, drive: 1, gamma: 0.3, steps: 10, dt: 0.05 };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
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
