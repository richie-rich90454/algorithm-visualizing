/**
 * ackermann-steering.test.ts - Independent closed-form arc oracle, circle
 * geometry, straight-line limit, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ackermann-steering";
import type { VisualFrame } from "@/types";

interface Input {
    wheelbase: number;
    steering: number;
    speed: number;
    dt: number;
    steps: number;
    start: [number, number, number];
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Closed form from the start pose, independent of the incremental update. */
function oracle(task: Input): { xs: number[]; ys: number[]; thetas: number[] } {
    const kappa = Math.tan(task.steering) / task.wheelbase;
    const [x0, y0, theta0] = task.start;
    const xs = [x0];
    const ys = [y0];
    const thetas = [theta0];
    for (let k = 1; k <= task.steps; k += 1) {
        const theta = theta0 + k * task.speed * kappa * task.dt;
        let x: number;
        let y: number;
        if (Math.abs(kappa) > 1e-9) {
            x = x0 + (Math.sin(theta) - Math.sin(theta0)) / kappa;
            y = y0 - (Math.cos(theta) - Math.cos(theta0)) / kappa;
        } else {
            const s = task.speed * task.dt * k;
            x = x0 + s * Math.cos(theta0);
            y = y0 + s * Math.sin(theta0);
        }
        xs.push(x);
        ys.push(y);
        thetas.push(theta);
    }
    return { xs, ys, thetas };
}

describe("Ackermann steering", () => {
    it("matches the closed-form arc oracle", () => {
        const expected = oracle(input);
        const last = framesOf().at(-1)!;
        const xs = last.meta["xs"] as number[];
        const ys = last.meta["ys"] as number[];
        const thetas = last.meta["thetas"] as number[];
        expect(xs).toHaveLength(expected.xs.length);
        expected.xs.forEach((value, index) => {
            expect(xs[index] as number).toBeCloseTo(value, 5);
            expect(ys[index] as number).toBeCloseTo(expected.ys[index] as number, 5);
            expect(thetas[index] as number).toBeCloseTo(expected.thetas[index] as number, 5);
        });
    });

    it("keeps every pose on the circle of radius 1/kappa", () => {
        const kappa = Math.tan(input.steering) / input.wheelbase;
        const [x0, y0, theta0] = input.start;
        const centerX = x0 - Math.sin(theta0) / kappa;
        const centerY = y0 + Math.cos(theta0) / kappa;
        const radius = 1 / Math.abs(kappa);
        const xs = framesOf().at(-1)?.meta["xs"] as number[];
        const ys = framesOf().at(-1)?.meta["ys"] as number[];
        xs.forEach((x, index) => {
            const distance = Math.hypot(x - centerX, (ys[index] as number) - centerY);
            expect(distance).toBeCloseTo(radius, 5);
        });
    });

    it("drives a straight line when the steering is zero", () => {
        const last = framesOf({ ...input, steering: 0, start: [0, 0, 0] }).at(-1)!;
        const xs = last.meta["xs"] as number[];
        const ys = last.meta["ys"] as number[];
        expect(ys.every((value) => Math.abs(value) < 1e-9)).toBe(true);
        xs.forEach((value, index) => expect(value).toBeCloseTo(index * input.speed * input.dt, 6));
        expect(last.meta["radius"]).toBe(-1);
    });

    it("emits well-formed point frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_unused, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
