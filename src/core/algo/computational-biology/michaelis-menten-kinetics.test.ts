/**
 * michaelis-menten-kinetics.test.ts - Independent RK4 integration of the same
 * ODE, the exact implicit time relation, mass conservation, monotonicity,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./michaelis-menten-kinetics";

interface Input {
    substrate: number;
    km: number;
    vmax: number;
    dt: number;
    steps: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent fourth-order Runge-Kutta integration of dS/dt = -Vmax S/(Km+S). */
function rk4Substrate({ substrate, km, vmax, dt, steps }: Input): number[] {
    const rate = (s: number): number => (vmax * Math.max(0, s)) / (km + Math.max(0, s));
    let s = substrate;
    const history = [s];
    for (let t = 0; t < steps; t += 1) {
        const k1 = -rate(s);
        const k2 = -rate(s + (dt * k1) / 2);
        const k3 = -rate(s + (dt * k2) / 2);
        const k4 = -rate(s + dt * k3);
        s = Math.max(0, s + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4));
        history.push(s);
    }
    return history;
}

describe("Michaelis-Menten Kinetics", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent RK4 integration of the ODE", () => {
        const last = collect().at(-1)!;
        const ours = last.meta["substrateHistory"] as number[];
        const reference = rk4Substrate(input);
        expect(ours.length).toBe(reference.length);
        ours.forEach((value, index) => {
            expect(value).toBeCloseTo(reference[index] as number, 1);
        });
    });

    it("lies on the exact implicit solution t = ((S0 - S) + Km ln(S0/S)) / Vmax", () => {
        const last = collect().at(-1)!;
        const ours = last.meta["substrateHistory"] as number[];
        ours.forEach((value, index) => {
            const t = index * input.dt;
            const exact = ((input.substrate - value) + input.km * Math.log(input.substrate / value)) / input.vmax;
            expect(Math.abs(exact - t)).toBeLessThan(0.06);
        });
    });

    it("conserves mass and keeps both series monotone", () => {
        const last = collect().at(-1)!;
        const substrates = last.meta["substrateHistory"] as number[];
        const products = last.meta["productHistory"] as number[];
        const velocities = last.meta["velocityHistory"] as number[];
        substrates.forEach((value, index) => {
            expect((value + (products[index] as number))).toBeCloseTo(input.substrate, 9);
            if (index > 0) {
                expect(value).toBeLessThanOrEqual((substrates[index - 1] as number) + 1e-12);
                expect(products[index] as number).toBeGreaterThanOrEqual((products[index - 1] as number) - 1e-12);
                expect(velocities[index - 1] as number).toBeLessThanOrEqual((velocities[index - 2] as number ?? Infinity) + 1e-12);
            }
        });
        expect(last.meta["massBalance"] as number).toBeCloseTo(input.substrate, 9);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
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
