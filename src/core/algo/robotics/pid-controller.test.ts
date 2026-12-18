/**
 * pid-controller.test.ts - Independent recurrence oracle, control-law
 * consistency, integral accumulation, edge cases, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./pid-controller";
import type { VisualFrame } from "@/types";

interface Input {
    setpoint: number;
    kp: number;
    ki: number;
    kd: number;
    mass: number;
    damping: number;
    initialPosition: number;
    initialVelocity: number;
    dt: number;
    steps: number;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent forward simulation of the same closed loop. */
function oracle(input: Input): { position: number; velocity: number; history: number[] } {
    let position = input.initialPosition;
    let velocity = input.initialVelocity;
    let integral = 0;
    let previous = input.setpoint - position;
    const history: number[] = [];
    for (let t = 0; t < input.steps; t += 1) {
        const error = input.setpoint - position;
        integral += error * input.dt;
        const derivative = (error - previous) / input.dt;
        const control = input.kp * error + input.ki * integral + input.kd * derivative;
        const acceleration = (control - input.damping * velocity) / input.mass;
        velocity += acceleration * input.dt;
        position += velocity * input.dt;
        previous = error;
        history.push(position);
    }
    return { position, velocity, history };
}

describe("PID controller", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent recurrence oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["position"] as number).toBeCloseTo(expected.position, 5);
        expect(last.meta["velocity"] as number).toBeCloseTo(expected.velocity, 5);
        const history = last.meta["history"] as number[];
        expected.history.forEach((value, index) => expect(history[index]).toBeCloseTo(value, 5));
    });

    it("satisfies the control law at every control frame", () => {
        for (const frame of collect(input)) {
            if (frame.codeLineNumber !== 3) continue;
            const error = frame.meta["error"] as number;
            const integral = frame.meta["integral"] as number;
            const derivative = frame.meta["derivative"] as number;
            const control = frame.meta["control"] as number;
            expect(control).toBeCloseTo(
                input.kp * error + input.ki * integral + input.kd * derivative,
                4,
            );
        }
    });

    it("accumulates the integral as dt times the running error sum", () => {
        const frames = collect(input);
        const errors = frames
            .filter((frame) => String(frame.description).startsWith("Error = "))
            .map((frame) => frame.meta["error"] as number);
        const integrals = frames
            .filter((frame) => String(frame.description).startsWith("Integral = "))
            .map((frame) => frame.meta["integral"] as number);
        let sum = 0;
        errors.forEach((error, index) => {
            sum += error;
            expect(integrals[index] as number).toBeCloseTo(sum * input.dt, 4);
        });
    });

    it("does not move the plant when every gain is zero", () => {
        const last = collect({ ...input, kp: 0, ki: 0, kd: 0 }).at(-1)!;
        expect(last.meta["position"]).toBeCloseTo(input.initialPosition, 8);
        expect(last.meta["velocity"]).toBeCloseTo(input.initialVelocity, 8);
    });

    it("reduces the error over the default run", () => {
        const initial = Math.abs(input.setpoint - input.initialPosition);
        const last = collect(input).at(-1)!;
        expect(last.meta["settledError"] as number).toBeLessThan(initial);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.steps);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
