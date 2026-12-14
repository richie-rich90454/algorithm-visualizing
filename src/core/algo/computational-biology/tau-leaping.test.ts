/**
 * tau-leaping.test.ts - Independent Poisson quantile and leap-condition replay,
 * population recurrence, analytic mean and variance, frame shape, coverage,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tau-leaping";
import type { VisualFrame } from "@/types";

interface Input {
    initial: number;
    birthRate: number;
    deathRate: number;
    horizon: number;
    tauMax: number;
    epsilon: number;
    seed: number;
}

const input = mod.defaultInput as Input;

function framesOf(): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(): Record<string, unknown> {
    return framesOf().at(-1)!.meta as Record<string, unknown>;
}

/** Independent Poisson quantile: explicit e^-lambda lambda^k / k! terms. */
function poissonQuantile(lambda: number, u: number): number {
    if (!(lambda > 0)) return 0;
    const base = Math.exp(-lambda);
    let k = 0;
    let term = base;
    let cdf = term;
    while (cdf < u) {
        k += 1;
        let factorial = 1;
        for (let i = 2; i <= k; i += 1) factorial *= i;
        term = (base * lambda ** k) / factorial;
        cdf += term;
    }
    return k;
}

describe("Tau-leaping", () => {
    it("replays every Poisson draw from the recorded uniforms", () => {
        const meta = finalMeta();
        const lambdas = meta["lambdas"] as number[][];
        const uniforms = meta["uniforms"] as number[][];
        const firings = meta["firings"] as number[][];
        expect(lambdas.length).toBeGreaterThan(0);
        lambdas.forEach((row, i) => {
            row.forEach((lambda, j) => {
                const u = uniforms[i]?.[j] as number;
                expect(u).toBeGreaterThanOrEqual(0);
                expect(u).toBeLessThan(1);
                expect(firings[i]?.[j]).toBe(poissonQuantile(lambda, u));
            });
        });
    });

    it("recomputes propensities, tau, and the population update", () => {
        const meta = finalMeta();
        const history = meta["history"] as number[];
        const times = meta["times"] as number[];
        const taus = meta["taus"] as number[];
        const propensities = meta["propensities"] as number[][];
        const lambdas = meta["lambdas"] as number[][];
        const firings = meta["firings"] as number[][];
        let negatives = 0;
        for (let i = 0; i < taus.length; i += 1) {
            const x = history[i] as number;
            const birth = input.birthRate * x;
            const death = input.deathRate * x;
            expect(propensities[i]?.[0]).toBeCloseTo(birth, 9);
            expect(propensities[i]?.[1]).toBeCloseTo(death, 9);
            const bound = death > 0 ? (input.epsilon * x) / death : Number.POSITIVE_INFINITY;
            const expectedTau = Math.min(input.tauMax, input.horizon - (times[i] as number), bound);
            expect(taus[i] as number).toBeCloseTo(expectedTau, 9);
            expect(lambdas[i]?.[0]).toBeCloseTo(birth * (taus[i] as number), 9);
            expect(lambdas[i]?.[1]).toBeCloseTo(death * (taus[i] as number), 9);
            const raw = x + (firings[i]?.[0] as number) - (firings[i]?.[1] as number);
            if (raw < 0) negatives += 1;
            expect(history[i + 1]).toBe(Math.max(0, raw));
        }
        expect(meta["clamped"]).toBe(negatives);
    });

    it("stays within five standard deviations of the exact birth-death law", () => {
        const meta = finalMeta();
        const t = meta["time"] as number;
        const x = meta["finalPopulation"] as number;
        const drift = input.birthRate - input.deathRate;
        const expected = input.initial * Math.exp(drift * t);
        const variance =
            drift === 0
                ? input.initial * 2 * input.birthRate * t
                : input.initial *
                  ((input.birthRate + input.deathRate) / drift) *
                  Math.exp(drift * t) *
                  (Math.exp(drift * t) - 1);
        expect(Math.abs(x - expected)).toBeLessThan(5 * Math.sqrt(variance));
        expect(x).toBeGreaterThanOrEqual(0);
    });

    it("emits well-formed array frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe((frame.meta["history"] as number[]).length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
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
