/**
 * sliding-mode-control.test.ts - Independent recurrence oracle, control bound,
 * surface identity, error reduction, reaching consistency, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sliding-mode-control";
import type { VisualFrame } from "@/types";

interface Input {
    setpoint: number;
    lambda: number;
    gain: number;
    boundary: number;
    dt: number;
    steps: number;
    initialPosition: number;
    initialVelocity: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface Trace {
    positions: number[];
    errors: number[];
    surfaces: number[];
    controls: number[];
    finalPosition: number;
    finalVelocity: number;
    reaching: number;
}

/** Independent forward simulation with an explicit saturation clamp. */
function oracle(input: Input): Trace {
    let x = input.initialPosition;
    let v = input.initialVelocity;
    const positions: number[] = [];
    const errors: number[] = [];
    const surfaces: number[] = [];
    const controls: number[] = [];
    let reaching = -1;
    for (let t = 0; t < input.steps; t += 1) {
        const e = input.setpoint - x;
        const edot = -v;
        const s = edot + input.lambda * e;
        const sat = Math.max(-1, Math.min(1, s / input.boundary));
        const u = input.lambda * edot + input.gain * sat;
        v += u * input.dt;
        x += v * input.dt;
        positions.push(x);
        errors.push(e);
        surfaces.push(s);
        controls.push(u);
        if (reaching < 0 && Math.abs(s) <= input.boundary) reaching = t;
    }
    return { positions, errors, surfaces, controls, finalPosition: x, finalVelocity: v, reaching };
}

describe("Sliding mode control", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent recurrence on positions, surfaces, and controls", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        const history = last.meta["history"] as number[];
        const surfaces = last.meta["surfaces"] as number[];
        const controls = last.meta["controls"] as number[];
        expected.positions.forEach((value, index) => {
            expect(history[index]).toBeCloseTo(value, 5);
            expect(surfaces[index]).toBeCloseTo(expected.surfaces[index]!, 5);
            expect(controls[index]).toBeCloseTo(expected.controls[index]!, 5);
        });
        expect(Number(last.meta["position"])).toBeCloseTo(expected.finalPosition, 5);
        expect(Number(last.meta["velocity"])).toBeCloseTo(expected.finalVelocity, 5);
    });

    it("respects the control bound and the surface definition", () => {
        const last = collect().at(-1)!;
        const errors = last.meta["errors"] as number[];
        const surfaces = last.meta["surfaces"] as number[];
        const controls = last.meta["controls"] as number[];
        for (let t = 0; t < errors.length; t += 1) {
            const edot = surfaces[t]! - input.lambda * errors[t]!;
            expect(Math.abs(controls[t]!)).toBeLessThanOrEqual(
                input.lambda * Math.abs(edot) + input.gain + 1e-6,
            );
        }
    });

    it("reduces the error and reports a consistent reaching step", () => {
        const last = collect().at(-1)!;
        const initialError = Math.abs(input.setpoint - input.initialPosition);
        expect(Number(last.meta["settledError"])).toBeLessThan(initialError);
        const reaching = Number(last.meta["reachingStep"]);
        const surfaces = last.meta["surfaces"] as number[];
        if (reaching >= 0) {
            expect(Math.abs(surfaces[reaching]!)).toBeLessThanOrEqual(input.boundary + 1e-9);
            for (let t = 0; t < reaching; t += 1) {
                expect(Math.abs(surfaces[t]!)).toBeGreaterThan(input.boundary - 1e-9);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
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
            seen.add(frame.codeLineNumber as number);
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
