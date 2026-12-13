/**
 * restless-bandit-whittle-index-dp.test.ts - Fine-grid crossing oracle,
 * indexability monotonicity, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./restless-bandit-whittle-index-dp";

interface Model {
    active: number[][];
    passive: number[][];
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Stationary law of a 2x2 stochastic matrix, solved from scratch. */
function stationary(transition: number[][]): [number, number] {
    const a = transition[0]?.[0] ?? 1;
    const b = transition[0]?.[1] ?? 0;
    const c = transition[1]?.[0] ?? 0;
    const d = transition[1]?.[1] ?? 1;
    // Solve pi0 = pi0*a + pi1*c and pi0 + pi1 = 1.
    const denominator = 1 - a + c;
    const pi0 = denominator !== 0 ? c / denominator : 0.5;
    const pi1 = 1 - pi0;
    void b;
    void d;
    return [pi0, pi1];
}

function meanReward(model: Model, lambda: number, actions: [number, number]): number {
    const transition = [0, 1].map((s) => (actions[s] === 1 ? model.active[s]! : model.passive[s]!));
    const reward = [0, 1].map((s) => (actions[s] === 1 ? s : 0) + (actions[s] === 0 ? lambda : 0));
    const [pi0, pi1] = stationary(transition);
    return pi0 * reward[0]! + pi1 * reward[1]!;
}

function best(model: Model, lambda: number, s: number, action: number): number {
    const otherActions = [0, 1].map((other) => {
        const actions: [number, number] = [0, 0];
        actions[s] = action;
        actions[1 - s] = other;
        return meanReward(model, lambda, actions);
    });
    return Math.max(...otherActions);
}

function gap(model: Model, lambda: number, s: number): number {
    return best(model, lambda, s, 1) - best(model, lambda, s, 0);
}

/** Find the first sign change on a fine grid and interpolate linearly. */
function oracleIndex(model: Model, s: number): number {
    const step = 0.001;
    let previousLambda = -5;
    let previousGap = gap(model, previousLambda, s);
    for (let lambda = -5 + step; lambda <= 5 + 1e-12; lambda += step) {
        const currentGap = gap(model, lambda, s);
        if (previousGap >= 0 && currentGap < 0) {
            const fraction = previousGap / (previousGap - currentGap);
            return previousLambda + fraction * (lambda - previousLambda);
        }
        previousLambda = lambda;
        previousGap = currentGap;
    }
    return previousGap >= 0 ? 5 : -5;
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(1);
    const used = new Set<number>();
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        const line = frame.codeLineNumber ?? -1;
        expect(line).toBeGreaterThanOrEqual(0);
        expect(line).toBeLessThan(pc.length);
        used.add(line);
    });
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const SECOND: Model = {
    active: [
        [0.6, 0.4],
        [0.2, 0.8],
    ],
    passive: [
        [0.4, 0.6],
        [0.7, 0.3],
    ],
};

const CASES: Model[] = [mod.defaultInput as Model, SECOND];

describe("RestlessBanditWhittleIndexDP", () => {
    it("matches the fine-grid crossing oracle", () => {
        for (const model of CASES) {
            const fs = frames(model);
            shape(fs);
            const indices = fs[fs.length - 1]!.meta["indices"] as number[];
            for (let s = 0; s < 2; s += 1) {
                expect(indices[s]).toBeCloseTo(oracleIndex(model, s), 2);
            }
        }
    });

    it("keeps the advantage monotone in the subsidy for the default arm", () => {
        const model = CASES[0]!;
        for (let s = 0; s < 2; s += 1) {
            let previous = gap(model, -5, s);
            for (let lambda = -5 + 0.05; lambda <= 5; lambda += 0.05) {
                const current = gap(model, lambda, s);
                expect(current).toBeLessThanOrEqual(previous + 1e-9);
                previous = current;
            }
        }
    });

    it("is deterministic and terminates", () => {
        expect(frames()).toEqual(frames());
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
