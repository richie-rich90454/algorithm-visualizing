/**
 * lotka-volterra.test.ts - Independent RK4 step oracle, conserved-quantity
 * drift and its convergence order, equilibrium, ranges, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lotka-volterra";
import type { VisualFrame } from "@/types";

interface Input {
    alpha: number;
    beta: number;
    delta: number;
    gamma: number;
    prey: number;
    predator: number;
    dt: number;
    steps: number;
}

function framesOf(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent vector field, written straight from the model definition. */
function field(x: number, y: number, t: Input): [number, number] {
    return [t.alpha * x - t.beta * x * y, t.delta * x * y - t.gamma * y];
}

/** Independent classical RK4 step. */
function rk4(x: number, y: number, h: number, t: Input): [number, number] {
    const [a1, b1] = field(x, y, t);
    const [a2, b2] = field(x + (h / 2) * a1, y + (h / 2) * b1, t);
    const [a3, b3] = field(x + (h / 2) * a2, y + (h / 2) * b2, t);
    const [a4, b4] = field(x + h * a3, y + h * b3, t);
    return [x + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4), y + (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4)];
}

function invariant(x: number, y: number, t: Input): number {
    return t.delta * x - t.gamma * Math.log(x) + t.beta * y - t.alpha * Math.log(y);
}

/** States after each recorded RK4 update. */
function updates(frames: VisualFrame[]): Array<[number, number]> {
    return frames
        .filter((frame) => frame.codeLineNumber === 3)
        .map((frame) => [Number(frame.meta["prey"]), Number(frame.meta["predator"])]);
}

describe("Lotka-Volterra", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent RK4 step on every recorded transition", () => {
        const states = updates(framesOf(input));
        expect(states.length).toBe(input.steps);
        for (let k = 0; k + 1 < states.length; k += 1) {
            const [x, y] = states[k]!;
            const expected = rk4(x, y, input.dt, input);
            expect(states[k + 1]![0]).toBeCloseTo(expected[0], 6);
            expect(states[k + 1]![1]).toBeCloseTo(expected[1], 6);
        }
    });

    it("keeps the conserved quantity nearly constant and of fourth order", () => {
        const coarse = framesOf({ ...input, dt: 0.1, steps: 80 }).at(-1)!;
        const fine = framesOf({ ...input, dt: 0.05, steps: 160 }).at(-1)!;
        const coarseDrift = Number(coarse.meta["maxDrift"]);
        const fineDrift = Number(fine.meta["maxDrift"]);
        expect(coarseDrift).toBeLessThan(1e-2);
        // Halving h should shrink the drift by roughly 2^4.
        expect(fineDrift).toBeLessThan(coarseDrift * 0.2);
    });

    it("stays put at the equilibrium", () => {
        const equilibrium = { prey: input.gamma / input.delta, predator: input.alpha / input.beta };
        const frames = framesOf({ ...input, ...equilibrium });
        const last = frames.at(-1)!;
        expect(Number(last.meta["prey"])).toBeCloseTo(equilibrium.prey, 6);
        expect(Number(last.meta["predator"])).toBeCloseTo(equilibrium.predator, 6);
        expect(Number(last.meta["conservedDrift"])).toBeLessThan(1e-6);
    });

    it("oscillates around the equilibrium with positive populations", () => {
        const last = framesOf(input).at(-1)!;
        const xStar = input.gamma / input.delta;
        const yStar = input.alpha / input.beta;
        expect(last.meta["preyMin"] as number).toBeLessThan(xStar);
        expect(last.meta["preyMax"] as number).toBeGreaterThan(xStar);
        expect(last.meta["predatorMin"] as number).toBeLessThan(yStar);
        expect(last.meta["predatorMax"] as number).toBeGreaterThan(yStar);
        expect(last.meta["preyMin"] as number).toBeGreaterThan(0);
        expect(last.meta["predatorMin"] as number).toBeGreaterThan(0);
    });

    it("keeps the invariant value from every frame within the reported drift", () => {
        const frames = framesOf(input);
        const initial = Number(frames[0]!.meta["conservedInitial"]);
        for (const frame of frames) {
            expect(Math.abs(Number(frame.meta["conserved"]) - initial)).toBeLessThanOrEqual(
                Number(frame.meta["conservedDrift"]) + 1e-9,
            );
        }
        expect(Math.abs(invariant(10, 5, input) - initial)).toBeLessThan(1e-6);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = framesOf(input);
        expect(frames.length).toBeLessThan(500);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(2);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(framesOf().length);
        expect(generator.next().done).toBe(true);
    });
});
