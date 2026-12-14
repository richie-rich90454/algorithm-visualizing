/**
 * hodgkin-huxley.test.ts - Independent Heun integration of the same membrane
 * equations with many substeps, resting-current balance, spike and threshold
 * behavior, gate bounds, frame shape, pseudocode coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hodgkin-huxley";
import type { VisualFrame } from "@/types";

interface Input {
    current: number;
    dt: number;
    steps: number;
    hold: number;
}

interface State {
    v: number;
    m: number;
    h: number;
    n: number;
}

const input = mod.defaultInput as Input;
const C = 1;
const G_NA = 120;
const E_NA = 50;
const G_K = 36;
const E_K = -77;
const G_L = 0.3;
const E_L = -54.387;

function alphaM(v: number): number {
    const x = v + 40;
    return Math.abs(x) < 1e-7 ? 1 : (0.1 * x) / -Math.expm1(-x / 10);
}
const betaM = (v: number): number => 4 * Math.exp(-(v + 65) / 18);
const alphaH = (v: number): number => 0.07 * Math.exp(-(v + 65) / 20);
const betaH = (v: number): number => 1 / (1 + Math.exp(-(v + 35) / 10));
function alphaN(v: number): number {
    const x = v + 55;
    return Math.abs(x) < 1e-7 ? 0.1 : (0.01 * x) / -Math.expm1(-x / 10);
}
const betaN = (v: number): number => 0.125 * Math.exp(-(v + 65) / 80);

function derivative(s: State, current: number): State {
    const iNa = G_NA * s.m ** 3 * s.h * (s.v - E_NA);
    const iK = G_K * s.n ** 4 * (s.v - E_K);
    const iL = G_L * (s.v - E_L);
    return {
        v: (current - iNa - iK - iL) / C,
        m: alphaM(s.v) * (1 - s.m) - betaM(s.v) * s.m,
        h: alphaH(s.v) * (1 - s.h) - betaH(s.v) * s.h,
        n: alphaN(s.v) * (1 - s.n) - betaN(s.v) * s.n,
    };
}

function add(s: State, k: State, scale: number): State {
    return { v: s.v + scale * k.v, m: s.m + scale * k.m, h: s.h + scale * k.h, n: s.n + scale * k.n };
}

/** Heun's method with many substeps - a different integrator from the module's RK4. */
function heun(s: State, current: number, dt: number, substeps = 1000): State {
    const h = dt / substeps;
    let state = s;
    for (let index = 0; index < substeps; index += 1) {
        const k1 = derivative(state, current);
        const k2 = derivative(add(state, k1, h), current);
        state = add(state, { v: (k1.v + k2.v) / 2, m: (k1.m + k2.m) / 2, h: (k1.h + k2.h) / 2, n: (k1.n + k2.n) / 2 }, h);
    }
    return state;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function restingState(): State {
    const hold = input.hold;
    return {
        v: hold,
        m: alphaM(hold) / (alphaM(hold) + betaM(hold)),
        h: alphaH(hold) / (alphaH(hold) + betaH(hold)),
        n: alphaN(hold) / (alphaN(hold) + betaN(hold)),
    };
}

describe("Hodgkin-Huxley", () => {
    it("matches an independent Heun integration of the membrane equations", () => {
        const last = collect().at(-1)!;
        const voltages = last.meta["voltage"] as number[];
        const gates = last.meta["gates"] as Array<[number, number, number]>;
        let state = restingState();
        for (let index = 0; index < input.steps; index += 1) {
            state = heun(state, input.current, input.dt);
            // The module takes one RK4 step of size dt, so it differs from the
            // converged Heun solution by its own O(dt^5) truncation error.
            expect(Math.abs((voltages[index + 1] as number) - state.v)).toBeLessThan(0.02);
            const [m, h, n] = gates[index + 1] as [number, number, number];
            expect(m).toBeCloseTo(state.m, 3);
            expect(h).toBeCloseTo(state.h, 3);
            expect(n).toBeCloseTo(state.n, 3);
        }
    });

    it("balances the ionic currents at rest", () => {
        const first = collect()[0]!;
        const sum = (first.meta["iNa"] as number) + (first.meta["iK"] as number) + (first.meta["iL"] as number);
        expect(Math.abs(sum)).toBeLessThan(0.01);
    });

    it("fires a spike above threshold and stays below it for a weak current", () => {
        expect(collect({ ...input, current: 10 }).at(-1)!.meta["peak"] as number).toBeGreaterThan(0);
        expect(collect({ ...input, current: 2 }).at(-1)!.meta["peak"] as number).toBeLessThan(-50);
        expect(collect({ ...input, current: 0 }).at(-1)!.meta["peak"] as number).toBeCloseTo(input.hold, 0);
    });

    it("keeps every gate inside [0, 1]", () => {
        for (const frame of collect()) {
            for (const value of [frame.meta["m"], frame.meta["h"], frame.meta["n"]]) {
                expect(value as number).toBeGreaterThanOrEqual(0);
                expect(value as number).toBeLessThanOrEqual(1);
            }
        }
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
