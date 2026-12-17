/**
 * capture-point-lipm.test.ts - Independent RK4 integration of the pendulum,
 * the capture-point recurrence, the step-placement rule, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./capture-point-lipm";
import type { VisualFrame } from "@/types";

interface Input {
    com: number;
    velocity: number;
    foot: number;
    omega: number;
    halfSupport: number;
    dt: number;
    steps: number;
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function lastMeta(value: unknown = mod.defaultInput): Record<string, unknown> {
    return collect(value).at(-1)!.meta as Record<string, unknown>;
}

/** Independent RK4 integration of x'' = omega^2 (x - p) over one interval. */
function rk4(
    x: number,
    v: number,
    p: number,
    omega: number,
    dt: number,
    substeps = 64,
): [number, number] {
    const h = dt / substeps;
    const accel = (pos: number): number => omega * omega * (pos - p);
    for (let index = 0; index < substeps; index += 1) {
        const k1x = v;
        const k1v = accel(x);
        const k2x = v + (h / 2) * k1v;
        const k2v = accel(x + (h / 2) * k1x);
        const k3x = v + (h / 2) * k2v;
        const k3v = accel(x + (h / 2) * k2x);
        const k4x = v + h * k3v;
        const k4v = accel(x + h * k3x);
        x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
        v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    }
    return [x, v];
}

describe("Capture Point (LIPM)", () => {
    it("matches an independent RK4 integration when no step is taken", () => {
        const scenario = { ...input, com: 0, velocity: 0.2, foot: 0, halfSupport: 1 };
        const meta = lastMeta(scenario);
        const xs = meta["comHistory"] as number[];
        const vs = meta["velocityHistory"] as number[];
        expect(meta["stepMarks"]).toEqual([]);
        for (let index = 0; index + 1 < xs.length; index += 1) {
            const [expectedX, expectedV] = rk4(
                xs[index] as number,
                vs[index] as number,
                0,
                input.omega,
                input.dt,
            );
            expect(Math.abs((xs[index + 1] as number) - expectedX)).toBeLessThan(1e-6);
            expect(Math.abs((vs[index + 1] as number) - expectedV)).toBeLessThan(1e-6);
        }
    });

    it("follows the exact capture-point recurrence between steps", () => {
        const scenario = { ...input, com: 0, velocity: 0.2, foot: 0, halfSupport: 1 };
        const meta = lastMeta(scenario);
        const captures = meta["captureHistory"] as number[];
        const omega = input.omega;
        const factor = Math.exp(omega * input.dt);
        for (let index = 0; index + 1 < captures.length; index += 1) {
            expect(captures[index + 1] as number).toBeCloseTo(
                (captures[index] as number) * factor,
                5,
            );
        }
    });

    it("steps to the capture point only when it leaves the support polygon", () => {
        const meta = lastMeta();
        const marks = meta["stepMarks"] as number[];
        const captures = meta["captureHistory"] as number[];
        const feet = meta["footHistory"] as number[];
        expect(marks.length).toBeGreaterThan(0);
        for (const index of marks) {
            expect(
                Math.abs((captures[index + 1] as number) - (feet[index] as number)),
            ).toBeGreaterThan(input.halfSupport);
            expect(feet[index + 1] as number).toBeCloseTo(captures[index + 1] as number, 9);
        }
        expect(meta["balanced"]).toBe(true);
    });

    it("emits well-formed array frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.steps);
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
