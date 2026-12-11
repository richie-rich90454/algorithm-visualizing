/**
 * lifecycle-consumption-savings-dp.test.ts - Exhaustive consumption-path
 * oracle, monotonicity, frame shape, pseudocode coverage, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./lifecycle-consumption-savings-dp";

interface Case {
    horizon: number;
    wealth: number;
    income: number[];
    discount: number;
}

/** Enumerate every consumption path, no dynamic programming. */
function brute(input: Case): number {
    const { horizon, wealth, income, discount } = input;
    let best = Number.NEGATIVE_INFINITY;
    const walk = (t: number, w: number, utility: number, factor: number): void => {
        if (t === horizon) {
            best = Math.max(best, utility + factor * Math.sqrt(w));
            return;
        }
        const available = w + (income[t] ?? 0);
        for (let c = 0; c <= available; c += 1) {
            walk(t + 1, available - c, utility + factor * Math.sqrt(c), factor * discount);
        }
    };
    walk(0, wealth, 0, 1);
    return best;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return Array.from(mod.run(input));
}

function answer(input: unknown): number {
    const all = frames(input);
    return Number(all[all.length - 1]?.meta.answer ?? Number.NaN);
}

describe("LifecycleConsumptionSavings", () => {
    it("matches exhaustive enumeration on small horizons", () => {
        const cases: Case[] = [
            { horizon: 3, wealth: 2, income: [2, 2, 2], discount: 0.9 },
            { horizon: 4, wealth: 3, income: [1, 2, 3, 1], discount: 0.5 },
            { horizon: 2, wealth: 0, income: [4, 4], discount: 1 },
            { horizon: 3, wealth: 5, income: [0, 0, 0], discount: 0.8 },
        ];
        for (const input of cases) {
            expect(answer(input)).toBeCloseTo(brute(input), 9);
        }
    });

    it("never values more starting wealth less", () => {
        let previous = -1;
        for (let wealth = 0; wealth <= 8; wealth += 1) {
            const value = answer({ horizon: 3, wealth, income: [2, 2, 2], discount: 0.9 });
            expect(value).toBeGreaterThanOrEqual(previous - 1e-12);
            previous = value;
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? 0);
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
