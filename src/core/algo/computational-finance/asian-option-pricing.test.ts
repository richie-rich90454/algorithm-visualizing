/**
 * asian-option-pricing.test.ts - Numerical-integration oracle for the geometric
 * price, path-level inequalities, put-call parity, control-variate variance
 * reduction, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./asian-option-pricing";
import type { VisualFrame } from "@/types";

interface Input {
    spot: number;
    strike: number;
    rate: number;
    volatility: number;
    timeToMaturity: number;
    steps: number;
    paths: number;
    seed: number;
}

const input = mod.defaultInput as Input;

function framesOf(): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(): Record<string, unknown> {
    return framesOf().at(-1)!.meta as Record<string, unknown>;
}

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

const variance = (values: number[]): number =>
    values.reduce((sum, value) => sum + (value - mean(values)) ** 2, 0) / (values.length - 1);

/** Exact geometric price by numerical integration over the normal density. */
function geometricByQuadrature(): number {
    const { spot, strike, rate, volatility, timeToMaturity, steps } = input;
    const dt = timeToMaturity / steps;
    const count = steps + 1;
    let meanTime = 0;
    let varianceSum = 0;
    for (let i = 0; i < count; i += 1) {
        meanTime += i * dt;
        for (let j = 0; j < count; j += 1) varianceSum += Math.min(i, j) * dt;
    }
    meanTime /= count;
    const varLog = (volatility * volatility * varianceSum) / (count * count);
    const meanLog = Math.log(spot) + (rate - (volatility * volatility) / 2) * meanTime;
    const sd = Math.sqrt(varLog);
    const h = 0.002;
    let integral = 0;
    for (let z = -12; z <= 12; z += h) {
        const density = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
        integral += Math.max(Math.exp(meanLog + sd * z) - strike, 0) * density * h;
    }
    return Math.exp(-rate * timeToMaturity) * integral;
}

describe("Asian option pricing", () => {
    const discount = Math.exp(-input.rate * input.timeToMaturity);

    it("reproduces the arithmetic price from the stored payoffs", () => {
        const meta = finalMeta();
        const call = meta["callPayoffs"] as number[];
        expect(call.length).toBe(input.paths);
        expect(Number(meta["arithmeticPrice"])).toBeCloseTo(discount * mean(call), 12);
    });

    it("matches a numerical-integration oracle for the geometric price", () => {
        const meta = finalMeta();
        expect(Number(meta["exactGeometric"])).toBeCloseTo(geometricByQuadrature(), 6);
    });

    it("has the geometric Monte Carlo estimate inside four standard errors", () => {
        const meta = finalMeta();
        const geometric = meta["geometricPayoffs"] as number[];
        const estimate = discount * mean(geometric);
        const standardError = (discount * Math.sqrt(variance(geometric) / geometric.length));
        expect(Math.abs(estimate - (meta["exactGeometric"] as number))).toBeLessThan(4 * standardError + 1e-9);
    });

    it("keeps the arithmetic average above the geometric one and honors put-call parity", () => {
        const meta = finalMeta();
        const call = meta["callPayoffs"] as number[];
        const put = meta["putPayoffs"] as number[];
        const geometric = meta["geometricPayoffs"] as number[];
        call.forEach((value, index) => expect(value).toBeGreaterThanOrEqual(geometric[index] as number));
        const averages = call.map((value, index) => value - (put[index] as number) + input.strike);
        const averageSe = Math.sqrt(variance(averages) / averages.length);
        expect(Math.abs(mean(averages) - (meta["expectedMeanArithmetic"] as number))).toBeLessThan(4 * averageSe + 1e-9);
    });

    it("reduces variance with the optimal control variate", () => {
        const meta = finalMeta();
        const call = meta["callPayoffs"] as number[];
        const geometric = meta["geometricPayoffs"] as number[];
        const meanCall = mean(call);
        const meanGeo = mean(geometric);
        let covariance = 0;
        let varianceGeo = 0;
        for (let i = 0; i < call.length; i += 1) {
            covariance += ((call[i] as number) - meanCall) * ((geometric[i] as number) - meanGeo);
            varianceGeo += ((geometric[i] as number) - meanGeo) ** 2;
        }
        const beta = covariance / varianceGeo;
        expect(Number(meta["beta"])).toBeCloseTo(beta, 9);
        const adjusted = call.map((value, i) => value - beta * (geometric[i] as number));
        expect(variance(adjusted)).toBeLessThan(variance(call));
    });

    it("emits well-formed array frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.paths);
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
