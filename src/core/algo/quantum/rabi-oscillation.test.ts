/**
 * rabi-oscillation.test.ts - Closed-form comparison, pi-pulse check,
 * normalization, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./rabi-oscillation";
import type { VisualFrame } from "@/types";

function closedForm(omega: number, detuning: number, time: number): number {
    const effective = Math.hypot(omega, detuning);
    return effective === 0
        ? 0
        : ((omega * omega) / (effective * effective)) * Math.sin((effective * time) / 2) ** 2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const p0 = Number(frame.meta["p0"]);
        const p1 = Number(frame.meta["p1"]);
        expect(p0 + p1).toBeCloseTo(1, 10);
        expect(p1).toBeGreaterThanOrEqual(-1e-12);
        expect(p1).toBeLessThanOrEqual(1 + 1e-12);
    });
}

describe("Rabi oscillation", () => {
    it("matches the analytic excited-state probability", () => {
        const cases = [
            { omega: 1, detuning: 0.4, duration: 2 * Math.PI, steps: 16 },
            { omega: 0.7, detuning: 1.3, duration: 3.1, steps: 11 },
            { omega: 2, detuning: 0, duration: 1.2, steps: 7 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const last = frames[frames.length - 1]!.meta;
            expect(last["p1"] as number).toBeCloseTo(
                closedForm(input.omega, input.detuning, input.duration),
                9,
            );
            expect(last["error"] as number).toBeLessThan(1e-9);
        }
    });

    it("flips the qubit completely on a resonant pi pulse", () => {
        const frames = [...mod.run({ omega: 1, detuning: 0, duration: Math.PI, steps: 20 })];
        const last = frames[frames.length - 1]!.meta;
        expect(last["p1"] as number).toBeCloseTo(1, 9);
        expect(last["p0"] as number).toBeCloseTo(0, 9);
    });

    it("caps the excited population at omega^2 / omegaEff^2", () => {
        const omega = 1;
        const detuning = 2;
        const frames = [...mod.run({ omega, detuning, duration: 10, steps: 40 })];
        const peak = Math.max(...frames.map((frame) => Number(frame.meta["p1"])));
        const bound = (omega * omega) / (omega * omega + detuning * detuning);
        expect(peak).toBeLessThanOrEqual(bound + 1e-9);
        expect(peak).toBeGreaterThan(bound - 1e-3);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
