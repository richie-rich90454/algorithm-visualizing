/**
 * battery-energy-arbitrage-dp.test.ts - Exhaustive dispatch oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./battery-energy-arbitrage-dp";

interface Case {
    prices: number[];
    capacity: number;
    rate: number;
    efficiency: number;
    start: number;
}

/** Enumerate every charge/discharge sequence, no dynamic programming. */
function brute(input: Case): number {
    const { prices, capacity, rate, efficiency, start } = input;
    let best = Number.NEGATIVE_INFINITY;
    const walk = (t: number, stored: number, profit: number): void => {
        if (t === prices.length) {
            best = Math.max(best, profit);
            return;
        }
        const price = prices[t] ?? 0;
        for (let d = -Math.min(rate, stored); d <= Math.min(rate, capacity - stored); d += 1) {
            const cash = d > 0 ? -(d / efficiency) * price : d < 0 ? -d * efficiency * price : 0;
            walk(t + 1, stored + d, profit + cash);
        }
    };
    walk(0, start, 0);
    return best;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return Array.from(mod.run(input));
}

describe("BatteryEnergyArbitrage", () => {
    it("matches exhaustive enumeration on small batteries", () => {
        const cases: Case[] = [
            { prices: [2, 5, 1], capacity: 3, rate: 1, efficiency: 1, start: 0 },
            { prices: [4, 1, 6, 2], capacity: 2, rate: 2, efficiency: 0.8, start: 1 },
            { prices: [3, 3, 3], capacity: 4, rate: 2, efficiency: 1, start: 2 },
            { prices: [1, 9], capacity: 2, rate: 1, efficiency: 1, start: 0 },
        ];
        for (const input of cases) {
            const all = frames(input);
            const answer = Number(all[all.length - 1]?.meta.answer ?? Number.NaN);
            expect(answer).toBeCloseTo(brute(input), 9);
        }
    });

    it("never loses money because idling is always allowed", () => {
        for (const prices of [[5, 4, 3], [1, 2, 3], [7], []]) {
            const all = frames({ prices, capacity: 3, rate: 1, efficiency: 1, start: 0 });
            expect(Number(all[all.length - 1]?.meta.answer ?? -1)).toBeGreaterThanOrEqual(0);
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
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? 0);
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
