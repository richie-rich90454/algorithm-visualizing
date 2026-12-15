/**
 * differential-dynamic-programming.test.ts - Independent dynamics and cost
 * re-implementation, first-order optimality by finite differences, monotone
 * cost, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./differential-dynamic-programming";

type Vec2 = [number, number];

const DT = 0.1;
const C = 9.81;
const B = 0.2;
const Q_THETA = 1;
const Q_OMEGA = 0.1;
const Q_U = 0.1;
const QF_THETA = 10;
const QF_OMEGA = 1;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function dynamics(x: Vec2, u: number): Vec2 {
    return [x[0] + DT * x[1], x[1] + DT * (-C * Math.sin(x[0]) - B * x[1] + u)];
}

function cost(controls: number[]): { total: number; states: Vec2[] } {
    const states: Vec2[] = [[1, 0]];
    let total = 0;
    for (let t = 0; t < controls.length; t += 1) {
        const x = states[t] as Vec2;
        const u = controls[t] as number;
        total += 0.5 * (Q_THETA * x[0] ** 2 + Q_OMEGA * x[1] ** 2 + Q_U * u * u);
        states.push(dynamics(x, u));
    }
    const last = states[states.length - 1] as Vec2;
    total += 0.5 * (QF_THETA * last[0] ** 2 + QF_OMEGA * last[1] ** 2);
    return { total, states };
}

describe("Differential Dynamic Programming", () => {
    it("returns a rollout that satisfies the dynamics", () => {
        const last = collect().at(-1);
        const controls = last?.meta["controls"] as number[];
        const states = last?.meta["states"] as Vec2[];
        expect(states.length).toBe(controls.length + 1);
        for (let t = 0; t < controls.length; t += 1) {
            const expected = dynamics(states[t] as Vec2, controls[t] as number);
            expect(states[t + 1]?.[0]).toBeCloseTo(expected[0], 10);
            expect(states[t + 1]?.[1]).toBeCloseTo(expected[1], 10);
        }
        expect(Number(last?.meta["answer"])).toBeCloseTo(cost(controls).total, 8);
    });

    it("never increases the cost", () => {
        const history = collect().at(-1)?.meta["costHistory"] as number[];
        expect(history.length).toBeGreaterThan(1);
        for (let i = 1; i < history.length; i += 1) {
            expect(history[i]).toBeLessThanOrEqual((history[i - 1] as number) + 1e-9);
        }
    });

    it("satisfies first-order optimality away from the control bounds", () => {
        const controls = collect().at(-1)?.meta["controls"] as number[];
        const h = 1e-5;
        for (let t = 0; t < controls.length; t += 1) {
            const u = controls[t] as number;
            if (Math.abs(u) > 4.99) continue;
            const plus = [...controls];
            const minus = [...controls];
            plus[t] = u + h;
            minus[t] = u - h;
            const gradient = (cost(plus).total - cost(minus).total) / (2 * h);
            expect(Math.abs(gradient)).toBeLessThan(1e-2);
        }
    });

    it("beats a naive sinusoidal control sequence", () => {
        const controls = Array.from({ length: 14 }, (_, t) => Math.sin(t / 2));
        const baseline = cost(controls).total;
        const answer = Number(collect().at(-1)?.meta["answer"]);
        expect(answer).toBeLessThanOrEqual(baseline);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
