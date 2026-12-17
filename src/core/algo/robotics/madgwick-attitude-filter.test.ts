/**
 * madgwick-attitude-filter.test.ts - Independent axis-angle integration
 * oracle, unit-norm and gravity-alignment invariants, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./madgwick-attitude-filter";

interface Input {
    gyro: number[];
    accel: number[];
    beta: number;
    dt: number;
    steps: number;
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

type Q = [number, number, number, number];

function gravity(q: Q): [number, number, number] {
    const [w, x, y, z] = q;
    return [2 * (x * z - w * y), 2 * (w * x + y * z), 2 * (0.5 - x * x - y * y)];
}

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
}

describe("Madgwick attitude filter", () => {
    it("keeps every quaternion on the unit sphere", () => {
        const history = collect().at(-1)!.meta["history"] as number[][];
        for (const q of history) expect(Math.hypot(q[0]!, q[1]!, q[2]!, q[3]!)).toBeCloseTo(1, 12);
    });

    it("reduces to axis-angle rotation when the correction gain is zero", () => {
        const gyro = [0.1, -0.2, 0.3];
        const dt = 0.001;
        const steps = 200;
        const frames = collect({ gyro, accel: [0, 0, 1], beta: 0, dt, steps });
        const final = frames.at(-1)!.meta["quaternion"] as Q;

        const magnitude = Math.hypot(gyro[0]!, gyro[1]!, gyro[2]!);
        const angle = magnitude * dt * steps;
        const axis = gyro.map((value) => value / magnitude);
        const expected: Q = [
            Math.cos(angle / 2),
            ...axis.map((value) => value * Math.sin(angle / 2)),
        ] as Q;

        const agreement = Math.abs(dot(final, expected));
        expect(agreement).toBeGreaterThan(0.999);
    });

    it("drives the predicted gravity toward the accelerometer measurement", () => {
        // The accelerometer reports gravity for a 30 degree rotation about x.
        const base: Q = [Math.cos(Math.PI / 12), Math.sin(Math.PI / 12), 0, 0];
        const target = gravity(base);
        const frames = collect({ gyro: [0, 0, 0], accel: target, beta: 0.5, dt: 0.05, steps: 40 });
        const final = frames.at(-1)!.meta["quaternion"] as Q;
        const predicted = gravity(final);
        const norm = Math.hypot(predicted[0], predicted[1], predicted[2]);
        expect(
            dot(
                predicted.map((value) => value / norm),
                target,
            ),
        ).toBeGreaterThan(0.999);
    });

    it("leaves the identity fixed when the measurement already matches", () => {
        const frames = collect({
            gyro: [0, 0, 0],
            accel: [0, 0, 1],
            beta: 0.5,
            dt: 0.01,
            steps: 20,
        });
        expect(frames.at(-1)!.meta["quaternion"]).toEqual([1, 0, 0, 0]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength((input.steps + 1) * 4);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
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
