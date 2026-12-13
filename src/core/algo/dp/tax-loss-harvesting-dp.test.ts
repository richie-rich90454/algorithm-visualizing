/**
 * tax-loss-harvesting-dp.test.ts - Exhaustive harvest-schedule search as an
 * independent oracle, plus frame shape, line coverage, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tax-loss-harvesting-dp";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every subset of harvest years and simulate the cash flows. */
function brute(prices: number[], initialBasis: number, taxRate: number): number {
    const years = prices.length;
    const decisions = years - 1;
    let best = Number.NEGATIVE_INFINITY;
    for (let mask = 0; mask < 1 << decisions; mask += 1) {
        let basis = initialBasis;
        let cash = 0;
        for (let year = 0; year < decisions; year += 1) {
            if ((mask & (1 << year)) === 0) continue;
            const price = prices[year] ?? 0;
            cash += price - taxRate * (price - basis);
            cash -= prices[year + 1] ?? 0;
            basis = prices[year + 1] ?? 0;
        }
        cash += (prices[years - 1] ?? 0) - taxRate * ((prices[years - 1] ?? 0) - basis);
        best = Math.max(best, cash);
    }
    return best;
}

describe("Tax-Loss Harvesting", () => {
    it("matches exhaustive harvest-schedule search", () => {
        const cases = [
            { prices: [100, 90, 80, 70, 75, 72, 78], initialBasis: 100, taxRate: 0.3 },
            { prices: [50, 60, 45, 70, 40], initialBasis: 55, taxRate: 0.2 },
            { prices: [10, 10, 10, 10], initialBasis: 10, taxRate: 0.5 },
            { prices: [20, 15, 18, 12, 25, 22], initialBasis: 18, taxRate: 0 },
        ];
        for (const settings of cases) {
            const last = frames(settings).at(-1);
            expect(Number(last?.meta.answer)).toBeCloseTo(
                brute(settings.prices, settings.initialBasis, settings.taxRate),
                9,
            );
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
