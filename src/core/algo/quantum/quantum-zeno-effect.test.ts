/**
 * quantum-zeno-effect.test.ts - Closed-form survival, measurement-frequency
 * monotonicity, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./quantum-zeno-effect";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const meta = frame.meta;
        expect((meta["survival"] as number) + (meta["escape"] as number)).toBeCloseTo(1, 12);
        expect(meta["survival"] as number).toBeGreaterThan(0);
        expect(meta["survival"] as number).toBeLessThanOrEqual(1 + 1e-12);
    });
}

describe("Quantum Zeno effect", () => {
    it("matches the closed-form survival probability cos^(2k)(theta)", () => {
        for (const [angle, steps] of [
            [0.1, 20],
            [0.3, 5],
            [0.05, 30],
        ]) {
            const frames = [...mod.run({ angle, steps })];
            checkFrames(frames);
            const final = frames[frames.length - 1]!.meta;
            expect(final["survival"] as number).toBeCloseTo(Math.cos(angle) ** (2 * steps), 12);
            expect(final["unmeasuredEscape"] as number).toBeCloseTo(
                Math.sin(steps * angle) ** 2,
                12,
            );
        }
    });

    it("freezes the state better when measurements are more frequent", () => {
        const total = 0.3;
        const coarse = [...mod.run({ angle: total, steps: 1 })].pop()!.meta["survival"] as number;
        const medium = [...mod.run({ angle: total / 10, steps: 10 })].pop()!.meta[
            "survival"
        ] as number;
        const fine = [...mod.run({ angle: total / 30, steps: 30 })].pop()!.meta[
            "survival"
        ] as number;
        expect(medium).toBeGreaterThan(coarse);
        expect(fine).toBeGreaterThan(medium);
        expect(fine).toBeGreaterThan(0.99);
    });

    it("keeps the conditioned state normalized after each measurement", () => {
        const frames = [...mod.run({ angle: 0.2, steps: 8 })];
        const measurements = frames.filter((frame) => frame.meta["stage"] === "measure");
        expect(measurements.length).toBe(8);
        for (const frame of measurements) {
            const probabilities = frame.entities.map((entity) => Number(entity.value));
            expect(probabilities.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        }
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
