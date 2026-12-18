/**
 * impedance-control.test.ts - Independent Euler oracle, equilibrium and
 * compliance properties, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./impedance-control";
import type { VisualFrame } from "@/types";

interface Input {
    desired: number;
    stiffness: number;
    damping: number;
    mass: number;
    plantDamping: number;
    externalForce: number;
    initialPosition: number;
    initialVelocity: number;
    dt: number;
    steps: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent forward simulation of the same second-order loop. */
function oracle(input: Input): { position: number; velocity: number; history: number[] } {
    let position = input.initialPosition;
    let velocity = input.initialVelocity;
    const history: number[] = [];
    for (let t = 0; t < input.steps; t += 1) {
        const error = input.desired - position;
        const force = input.stiffness * error - input.damping * velocity;
        const acceleration =
            (force + input.externalForce - input.plantDamping * velocity) / input.mass;
        velocity += acceleration * input.dt;
        position += velocity * input.dt;
        history.push(position);
    }
    return { position, velocity, history };
}

describe("Cartesian Impedance Control", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent simulation oracle", () => {
        const expected = oracle(input);
        const last = collect(input).at(-1)!;
        expect(last.meta["position"] as number).toBeCloseTo(expected.position, 6);
        expect(last.meta["velocity"] as number).toBeCloseTo(expected.velocity, 6);
        const history = last.meta["history"] as number[];
        expected.history.forEach((value, index) => expect(history[index]).toBeCloseTo(value, 5));
    });

    it("settles at the designed compliance offset F_ext / K", () => {
        const long = { ...input, steps: 80 };
        const last = collect(long).at(-1)!;
        const expected = input.desired + input.externalForce / input.stiffness;
        expect(last.meta["position"] as number).toBeCloseTo(expected, 2);
        expect(Number(last.meta["compliance"])).toBeCloseTo(1 / input.stiffness, 8);
    });

    it("converges to the target when there is no external force", () => {
        const last = collect({ ...input, externalForce: 0, steps: 80 }).at(-1)!;
        expect(last.meta["position"] as number).toBeCloseTo(input.desired, 3);
        expect(Math.abs(Number(last.meta["velocity"]))).toBeLessThan(0.01);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.steps);
            expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
