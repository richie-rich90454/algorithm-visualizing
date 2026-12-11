/**
 * black-scholes-merton.test.ts - Correctness, frame shape, and termination checks.
 *
 * The oracle integrates the discounted lognormal payoff numerically with
 * Simpson's rule, which shares no code with the closed form under test.
 */

import { describe, expect, it } from "vitest";
import mod from "./black-scholes-merton";
import type { VisualFrame } from "@/types";

interface Case {
    spot: number;
    strike: number;
    rate: number;
    volatility: number;
    maturity: number;
    dividend: number;
}

function normalDensity(x: number): number {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Price a European option by integrating the lognormal payoff over log returns. */
function quadraturePrice(c: Case, kind: "call" | "put"): number {
    const sd = c.volatility * Math.sqrt(c.maturity);
    const drift = (c.rate - c.dividend - 0.5 * c.volatility * c.volatility) * c.maturity;
    const lo = -10 * sd;
    const hi = 10 * sd;
    const n = 20000;
    const h = (hi - lo) / n;
    let sum = 0;
    for (let i = 0; i <= n; i += 1) {
        const x = lo + i * h;
        const terminal = c.spot * Math.exp(x);
        const payoff =
            kind === "call" ? Math.max(terminal - c.strike, 0) : Math.max(c.strike - terminal, 0);
        const density = normalDensity((x - drift) / sd) / sd;
        const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * payoff * density;
    }
    return (Math.exp(-c.rate * c.maturity) * (sum * h)) / 3;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const lines = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Black-Scholes-Merton", () => {
    const cases: Case[] = [
        { spot: 100, strike: 100, rate: 0.05, volatility: 0.2, maturity: 1, dividend: 0 },
        { spot: 120, strike: 90, rate: 0.03, volatility: 0.35, maturity: 0.5, dividend: 0.01 },
        { spot: 45, strike: 50, rate: 0.07, volatility: 0.15, maturity: 2, dividend: 0.02 },
    ];

    it("matches the numerical integration oracle for both call and put", () => {
        for (const c of cases) {
            const frames = [...mod.run(c)] as VisualFrame[];
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const call = Number(final?.meta["call"]);
            const put = Number(final?.meta["put"]);
            expect(call).toBeCloseTo(quadraturePrice(c, "call"), 3);
            expect(put).toBeCloseTo(quadraturePrice(c, "put"), 3);
        }
    });

    it("satisfies put-call parity", () => {
        for (const c of cases) {
            const frames = [...mod.run(c)];
            const meta = frames[frames.length - 1]?.meta;
            const call = Number(meta?.["call"]);
            const put = Number(meta?.["put"]);
            const lhs = call - put;
            const rhs =
                c.spot * Math.exp(-c.dividend * c.maturity) -
                c.strike * Math.exp(-c.rate * c.maturity);
            expect(lhs).toBeCloseTo(rhs, 6);
        }
    });

    it("reproduces the textbook one-year at-the-money call", () => {
        const frames = [
            ...mod.run({ spot: 100, strike: 100, rate: 0.05, volatility: 0.2, maturity: 1 }),
        ];
        const call = Number(frames[frames.length - 1]?.meta["call"]);
        expect(call).toBeCloseTo(10.4506, 2);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
