/**
 * computed-torque-control.test.ts - Independent inverse-dynamics oracle, the
 * qdd = v identity, the analytic critically damped error, frame shape,
 * coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./computed-torque-control";
import type { VisualFrame } from "@/types";

interface Input {
    masses: number[];
    lengths: number[];
    comLengths: number[];
    inertias: number[];
    gravity: number;
    target: number[];
    kp: number[];
    kd: number[];
    initialQ: number[];
    initialQdot: number[];
    dt: number;
    steps: number;
}

const input = mod.defaultInput as Input;

function framesOf(): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(): Record<string, unknown> {
    return framesOf().at(-1)!.meta as Record<string, unknown>;
}

/** Independent evaluation of the 2-link dynamics. */
function dynamics(q: number[], qdot: number[]): { mass: number[][]; bias: number[] } {
    const [m1, m2] = input.masses as [number, number];
    const [l1] = input.lengths as [number, number];
    const [lc1, lc2] = input.comLengths as [number, number];
    const [i1, i2] = input.inertias as [number, number];
    const [q1, q2] = q as [number, number];
    const [dq1, dq2] = qdot as [number, number];
    const c2 = Math.cos(q2);
    const s2 = Math.sin(q2);
    const h = m2 * l1 * lc2 * s2;
    const mass = [
        [
            m1 * lc1 * lc1 + i1 + m2 * (l1 * l1 + lc2 * lc2 + 2 * l1 * lc2 * c2) + i2,
            m2 * (lc2 * lc2 + l1 * lc2 * c2) + i2,
        ],
        [m2 * (lc2 * lc2 + l1 * lc2 * c2) + i2, m2 * lc2 * lc2 + i2],
    ];
    const coriolis = [-h * (2 * dq1 * dq2 + dq2 * dq2), h * dq1 * dq1];
    const gravity = [
        (m1 * lc1 + m2 * l1) * input.gravity * Math.cos(q1) +
            m2 * lc2 * input.gravity * Math.cos(q1 + q2),
        m2 * lc2 * input.gravity * Math.cos(q1 + q2),
    ];
    return { mass, bias: [coriolis[0]! + gravity[0]!, coriolis[1]! + gravity[1]!] };
}

describe("Computed torque control", () => {
    it("computes tau = M v + C qdot + g at every step", () => {
        const meta = finalMeta();
        const qHistory = meta["qHistory"] as number[][];
        const qdotHistory = meta["qdotHistory"] as number[][];
        const torques = meta["torqueHistory"] as number[][];
        const desired = meta["desiredAccelerationHistory"] as number[][];
        expect(qHistory.length).toBe(input.steps);
        for (let t = 0; t < qHistory.length; t += 1) {
            const { mass, bias } = dynamics(qHistory[t] as number[], qdotHistory[t] as number[]);
            const v = desired[t] as number[];
            for (let row = 0; row < 2; row += 1) {
                const expected =
                    (mass[row]?.[0] ?? 0) * (v[0] as number) +
                    (mass[row]?.[1] ?? 0) * (v[1] as number) +
                    (bias[row] as number);
                expect(torques[t]?.[row] as number).toBeCloseTo(expected, 6);
            }
        }
    });

    it("realizes exactly the requested feedback acceleration", () => {
        const meta = finalMeta();
        const accelerations = meta["accelerationHistory"] as number[][];
        const desired = meta["desiredAccelerationHistory"] as number[][];
        accelerations.forEach((row, t) => {
            row.forEach((value, j) => expect(value).toBeCloseTo(desired[t]?.[j] as number, 9));
        });
        for (const frame of framesOf()) {
            if (frame.meta["matchesDesired"] !== undefined)
                expect(frame.meta["matchesDesired"]).toBe(true);
        }
    });

    it("follows the analytic critically damped error", () => {
        const meta = finalMeta();
        const errors = meta["errorHistory"] as number[][];
        for (let j = 0; j < 2; j += 1) {
            const omega = Math.sqrt(input.kp[j] as number);
            expect(input.kd[j] as number).toBeCloseTo(2 * omega, 12);
            const e0 = (input.target[j] as number) - (input.initialQ[j] as number);
            const de0 = -(input.initialQdot[j] as number);
            (errors[j] as number[]).forEach((value, index) => {
                const t = (index + 1) * input.dt;
                const expected = (e0 + (de0 + omega * e0) * t) * Math.exp(-omega * t);
                expect(Math.abs(value - expected)).toBeLessThan(1e-2);
            });
            expect(Math.abs(errors[j]?.at(-1) as number)).toBeLessThan(Math.abs(e0));
        }
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            const history = frame.meta["errorHistory"] as number[][];
            expect(frame.entities.length).toBe(2 * (history[0]?.length ?? 0));
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
