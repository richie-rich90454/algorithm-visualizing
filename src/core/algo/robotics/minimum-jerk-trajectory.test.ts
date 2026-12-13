/**
 * minimum-jerk-trajectory.test.ts - Closed-form 10-15-6 oracle for the
 * rest-to-rest case, boundary conditions for a general case, degree bound,
 * monotonicity, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-jerk-trajectory";
import type { VisualFrame } from "@/types";

interface Input {
    start: number;
    end: number;
    duration: number;
    startVelocity: number;
    startAcceleration: number;
    endVelocity: number;
    endAcceleration: number;
    samples: number;
    maxVelocity: number;
    maxAcceleration: number;
}

function framesOf(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independently derived duration and closed-form rest-to-rest profile. */
function restToRest(task: Input): { T: number; position: (t: number) => number; velocity: (t: number) => number; acceleration: (t: number) => number } {
    const distance = task.end - task.start;
    let T = task.duration;
    if (task.maxVelocity > 0) T = Math.max(T, ((15 / 8) * Math.abs(distance)) / task.maxVelocity);
    if (task.maxAcceleration > 0) T = Math.max(T, Math.sqrt(((10 / Math.sqrt(3)) * Math.abs(distance)) / task.maxAcceleration));
    const s = (t: number): number => t / T;
    return {
        T,
        position: (t) => task.start + distance * (10 * s(t) ** 3 - 15 * s(t) ** 4 + 6 * s(t) ** 5),
        velocity: (t) => (distance / T) * 30 * s(t) ** 2 * (1 - s(t)) ** 2,
        acceleration: (t) => (distance / T ** 2) * 60 * s(t) * (1 - s(t)) * (1 - 2 * s(t)),
    };
}

describe("Minimum-Jerk Trajectory", () => {
    const input = mod.defaultInput as Input;

    it("samples the 10-15-6 quintic at the independently derived duration", () => {
        const expected = restToRest(input);
        const last = framesOf(input).at(-1)!;
        expect(Number(last.meta["duration"])).toBeCloseTo(expected.T, 9);
        const times = last.meta["times"] as number[];
        times.forEach((t, index) => {
            expect(last.meta["positions"] as number[]).toBeDefined();
            expect((last.meta["positions"] as number[])[index]!).toBeCloseTo(expected.position(t), 6);
            expect((last.meta["velocities"] as number[])[index]!).toBeCloseTo(expected.velocity(t), 6);
            expect((last.meta["accelerations"] as number[])[index]!).toBeCloseTo(expected.acceleration(t), 5);
        });
    });

    it("reports the closed-form peaks for a rest-to-rest move", () => {
        const expected = restToRest(input);
        const distance = Math.abs(input.end - input.start);
        const last = framesOf(input).at(-1)!;
        const analyticVelocity = (15 / 8) * distance / expected.T;
        const analyticAcceleration = (10 / Math.sqrt(3)) * distance / expected.T ** 2;
        const sampledVelocity = Number(last.meta["peakVelocity"]);
        const sampledAcceleration = Number(last.meta["peakAcceleration"]);
        expect(sampledVelocity).toBeLessThanOrEqual(analyticVelocity + 1e-6);
        expect(sampledVelocity).toBeGreaterThan(0.97 * analyticVelocity);
        expect(sampledAcceleration).toBeLessThanOrEqual(analyticAcceleration + 1e-6);
        expect(sampledAcceleration).toBeGreaterThan(0.97 * analyticAcceleration);
    });

    it("meets all six boundary conditions for a general move", () => {
        const task: Input = {
            ...input,
            startVelocity: 2,
            startAcceleration: -1,
            endVelocity: 0.5,
            endAcceleration: 0.2,
            maxVelocity: 0,
            maxAcceleration: 0,
        };
        const last = framesOf(task).at(-1)!;
        const positions = last.meta["positions"] as number[];
        const velocities = last.meta["velocities"] as number[];
        const accelerations = last.meta["accelerations"] as number[];
        const n = positions.length;
        expect(positions[0]!).toBeCloseTo(task.start, 6);
        expect(velocities[0]!).toBeCloseTo(task.startVelocity, 6);
        expect(accelerations[0]!).toBeCloseTo(task.startAcceleration, 6);
        expect(positions[n - 1]!).toBeCloseTo(task.end, 5);
        expect(velocities[n - 1]!).toBeCloseTo(task.endVelocity, 5);
        expect(accelerations[n - 1]!).toBeCloseTo(task.endAcceleration, 5);
    });

    it("produces a polynomial of degree at most five", () => {
        const positions = framesOf(input).at(-1)!.meta["positions"] as number[];
        const choose = [1, 6, 15, 20, 15, 6, 1];
        for (let i = 0; i + 6 < positions.length; i += 1) {
            let difference = 0;
            for (let k = 0; k <= 6; k += 1) difference += (k % 2 === 0 ? 1 : -1) * (choose[k] as number) * (positions[i + k] as number);
            expect(Math.abs(difference)).toBeLessThan(1e-6);
        }
    });

    it("moves monotonically from start to end", () => {
        const positions = framesOf(input).at(-1)!.meta["positions"] as number[];
        for (let i = 1; i < positions.length; i += 1) expect(positions[i]!).toBeGreaterThanOrEqual(positions[i - 1]! - 1e-9);
        expect(positions[0]!).toBeCloseTo(input.start, 9);
        expect(positions[positions.length - 1]!).toBeCloseTo(input.end, 5);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = framesOf(input);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(6 + 3 * input.samples);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(framesOf().length);
        expect(generator.next().done).toBe(true);
    });
});
