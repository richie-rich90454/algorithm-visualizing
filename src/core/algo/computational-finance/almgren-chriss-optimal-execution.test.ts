/**
 * almgren-chriss-optimal-execution.test.ts - Closed-form recurrence oracle,
 * boundary and telescoping properties, optimality against uniform trading,
 * frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./almgren-chriss-optimal-execution";
import type { VisualFrame } from "@/types";

interface Input {
    shares: number;
    steps: number;
    tau: number;
    impact: number;
    volatility: number;
    riskAversion: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Almgren-Chriss optimal execution", () => {
    const input = mod.defaultInput as Input;

    it("matches the closed-form solution of the recurrence", () => {
        const last = collect(input).at(-1)!;
        const q = Number(last.meta["q"]);
        const holdings = last.meta["holdings"] as number[];
        const theta = Math.acosh(1 + q / 2);
        const denominator = Math.sinh(theta * input.steps);
        for (let j = 0; j <= input.steps; j += 1) {
            const expected = input.shares * Math.sinh(theta * (input.steps - j)) / denominator;
            expect(holdings[j]).toBeCloseTo(expected, 5);
        }
    });

    it("satisfies the recurrence at every interior index", () => {
        const last = collect(input).at(-1)!;
        const q = Number(last.meta["q"]);
        const holdings = last.meta["holdings"] as number[];
        for (let j = 1; j < input.steps; j += 1) {
            const residual = holdings[j - 1]! - (2 + q) * holdings[j]! + holdings[j + 1]!;
            expect(Math.abs(residual)).toBeLessThan(1e-3);
        }
        expect(holdings[0]).toBeCloseTo(input.shares, 6);
        expect(holdings[input.steps]).toBeCloseTo(0, 6);
    });

    it("telescopes the trades to the initial position", () => {
        const last = collect(input).at(-1)!;
        const trades = last.meta["trades"] as number[];
        expect(trades.reduce((sum, t) => sum + t, 0)).toBeCloseTo(input.shares, 4);
        for (const trade of trades) expect(trade).toBeGreaterThanOrEqual(-1e-9);
        const holdings = last.meta["holdings"] as number[];
        for (let j = 0; j < input.steps; j += 1) {
            expect(holdings[j]!).toBeGreaterThanOrEqual(holdings[j + 1]! - 1e-9);
        }
    });

    it("is no worse than uniform trading", () => {
        const last = collect(input).at(-1)!;
        expect(Number(last.meta["cost"])).toBeLessThanOrEqual(Number(last.meta["twapCost"]) + 1e-6);
    });

    it("reports the cost of the holdings it produced", () => {
        const last = collect(input).at(-1)!;
        const holdings = last.meta["holdings"] as number[];
        const trades = last.meta["trades"] as number[];
        const impactCost = (input.impact / input.tau) * trades.reduce((sum, t) => sum + t * t, 0);
        let riskCost = 0;
        for (let j = 1; j < input.steps; j += 1) {
            riskCost += input.riskAversion * input.volatility ** 2 * input.tau * holdings[j]! ** 2;
        }
        expect(Number(last.meta["impactCost"])).toBeCloseTo(impactCost, 3);
        expect(Number(last.meta["riskCost"])).toBeCloseTo(riskCost, 3);
        expect(Number(last.meta["cost"])).toBeCloseTo(impactCost + riskCost, 3);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.steps + 1);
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
