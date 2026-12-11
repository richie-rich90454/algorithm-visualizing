/**
 * longstaff-schwartz-american-option.test.ts - Correctness, frame shape, and termination checks.
 *
 * The oracle is a Cox-Ross-Rubinstein tree with many steps, which converges to
 * the American put value and shares no code with the regression Monte Carlo.
 */

import { describe, expect, it } from "vitest";
import mod from "./longstaff-schwartz-american-option";
import type { VisualFrame } from "@/types";

function binomialAmericanPut(
    spot: number,
    strike: number,
    rate: number,
    vol: number,
    maturity: number,
    n: number,
): number {
    const dt = maturity / n;
    const up = Math.exp(vol * Math.sqrt(dt));
    const down = 1 / up;
    const p = (Math.exp(rate * dt) - down) / (up - down);
    const discount = Math.exp(-rate * dt);
    const values: number[] = [];
    for (let j = 0; j <= n; j += 1)
        values.push(Math.max(strike - spot * up ** j * down ** (n - j), 0));
    for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = 0; j <= i; j += 1) {
            const continuation = discount * (p * (values[j + 1] ?? 0) + (1 - p) * (values[j] ?? 0));
            const intrinsic = Math.max(strike - spot * up ** j * down ** (i - j), 0);
            values[j] = Math.max(intrinsic, continuation);
        }
    }
    return values[0] ?? 0;
}

function checkFrames(frames: VisualFrame[], paths: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(paths * 4);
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

describe("Longstaff-Schwartz American option", () => {
    it("never prices an American put below intrinsic value", () => {
        const input = {
            spot: 80,
            strike: 100,
            rate: 0.05,
            volatility: 0.2,
            maturity: 1,
            steps: 4,
            paths: 16,
            seed: 5,
        };
        const frames = [...mod.run(input)] as VisualFrame[];
        checkFrames(frames, 16);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["price"])).toBeGreaterThanOrEqual(20 - 1e-9);
    });

    it("collapses to intrinsic value when volatility is zero and exercise is optimal now", () => {
        const frames = [
            ...mod.run({
                spot: 80,
                strike: 100,
                rate: 0.05,
                volatility: 0,
                maturity: 1,
                steps: 4,
                paths: 8,
                seed: 1,
            }),
        ];
        checkFrames(frames, 8);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["price"])).toBeCloseTo(20, 9);
        expect(Number(meta?.["european"])).toBeLessThan(20);
    });

    it("stays close to a converged binomial tree", () => {
        const input = {
            spot: 100,
            strike: 100,
            rate: 0.05,
            volatility: 0.2,
            maturity: 1,
            steps: 6,
            paths: 48,
            seed: 11,
        };
        const frames = [...mod.run(input)] as VisualFrame[];
        checkFrames(frames, 48);
        const meta = frames[frames.length - 1]?.meta;
        const american = Number(meta?.["price"]);
        const european = Number(meta?.["european"]);
        const reference = binomialAmericanPut(100, 100, 0.05, 0.2, 1, 400);
        expect(american).toBeGreaterThan(european - 0.5);
        expect(Math.abs(american - reference)).toBeLessThan(2.5);
        expect(american).toBeLessThanOrEqual(100);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(generator.next().done).toBe(true);
        expect(count).toBeGreaterThan(0);
    });
});
