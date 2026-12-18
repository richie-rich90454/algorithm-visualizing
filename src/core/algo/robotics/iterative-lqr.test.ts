/**
 * iterative-lqr.test.ts - Independent pendulum cost, numerical stationarity,
 * monotone descent, stabilization, frame shape, pseudocode coverage.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./iterative-lqr";

interface Model {
    dt: number;
    g: number;
    l: number;
    b: number;
    m: number;
    q: number;
    qv: number;
    r: number;
    qf: number;
    qvf: number;
}

const model: Model = {
    dt: 0.1,
    g: 9.81,
    l: 1,
    b: 0.1,
    m: 1,
    q: 1,
    qv: 0.1,
    r: 0.1,
    qf: 50,
    qvf: 5,
};

const x0: [number, number] = [0.6, 0];

function next(x: [number, number], u: number): [number, number] {
    const acceleration =
        (model.g / model.l) * Math.sin(x[0]) - model.b * x[1] + u / (model.m * model.l * model.l);
    const omega = x[1] + model.dt * acceleration;
    return [x[0] + model.dt * omega, omega];
}

function costOf(controls: number[]): number {
    let x: [number, number] = [x0[0], x0[1]];
    let cost = 0;
    for (const u of controls) {
        cost += model.q * x[0] ** 2 + model.qv * x[1] ** 2 + model.r * u * u;
        x = next(x, u);
    }
    return cost + model.qf * x[0] ** 2 + model.qvf * x[1] ** 2;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function shapes(frames: VisualFrame[]): Set<number> {
    const code = mod.pseudocode ?? [];
    expect(code.length).toBeGreaterThanOrEqual(5);
    expect(code.length).toBeLessThanOrEqual(12);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(
            true,
        );
        expect(frame.codeLineNumber).toBeTypeOf("number");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    return used;
}

describe("Iterative LQR", () => {
    it("reports a cost that matches an independent pendulum rollout", () => {
        const frames = collect();
        const last = frames[frames.length - 1]!;
        const controls = last.meta["finalControls"] as number[];
        expect(last.meta["finalCost"] as number).toBeCloseTo(costOf(controls), 6);
        expect(last.meta["finalCost"] as number).toBeLessThan(
            costOf(new Array(controls.length).fill(0)),
        );
    });

    it("is stationary: the numerical control gradient is near zero", () => {
        const frames = collect();
        const last = frames[frames.length - 1]!;
        const controls = last.meta["finalControls"] as number[];
        const eps = 1e-5;
        let norm = 0;
        for (let t = 0; t < controls.length; t += 1) {
            const plus = [...controls];
            const minus = [...controls];
            plus[t] = (plus[t] ?? 0) + eps;
            minus[t] = (minus[t] ?? 0) - eps;
            const grad = (costOf(plus) - costOf(minus)) / (2 * eps);
            norm += grad * grad;
        }
        expect(Math.sqrt(norm)).toBeLessThan(0.05);
    });

    it("drives the pendulum toward upright", () => {
        const frames = collect();
        const last = frames[frames.length - 1]!;
        const states = last.meta["finalStates"] as number[][];
        const final = states[states.length - 1]!;
        expect(Math.abs(final[0]!)).toBeLessThan(0.25);
    });

    it("never increases the cost on accepted steps", () => {
        const frames = collect();
        const accepted = frames.filter((f) => f.codeLineNumber === 5);
        expect(accepted.length).toBeGreaterThan(0);
        let previous = Infinity;
        for (const frame of accepted) {
            const value = frame.meta["cost"] as number;
            expect(value).toBeLessThanOrEqual(previous + 1e-9);
            previous = value;
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const used = shapes(collect());
        const code = mod.pseudocode ?? [];
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
