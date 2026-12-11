/** newsvendor-inventory-dp.test.ts - Correctness against an exhaustive policy tree. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./newsvendor-inventory-dp";

interface Input {
    periods: number;
    capacity: number;
    orderCost: number;
    price: number;
    holdingCost: number;
    salvage: number;
    demand: number[];
    probability: number[];
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

/** Recursively try every feasible order quantity, without memoization. */
function brute(input: Input): number {
    const value = (period: number, inventory: number): number => {
        if (period === input.periods) return input.salvage * inventory;
        let best = Number.NEGATIVE_INFINITY;
        for (let q = 0; q <= input.capacity - inventory; q += 1) {
            let expected = -input.orderCost * q;
            for (let d = 0; d < input.demand.length; d += 1) {
                const probability = input.probability[d] ?? 0;
                const demand = input.demand[d] ?? 0;
                const sold = Math.min(inventory + q, demand);
                const next = Math.max(0, inventory + q - demand);
                expected += probability * (
                    input.price * sold
                    - input.holdingCost * next
                    + value(period + 1, next)
                );
            }
            best = Math.max(best, expected);
        }
        return best;
    };
    return value(0, 0);
}

describe("Multi-Period Newsvendor DP", () => {
    const input = mod.defaultInput as Input;

    it("matches the exhaustive expected-profit optimum", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(input), 9);
    });

    it("returns a feasible order plan with one entry per period", () => {
        const fs = frames(input);
        const plan = fs[fs.length - 1]?.meta["plan"] as number[];
        expect(plan.length).toBe(input.periods);
        expect(plan.every((q) => q >= 0 && q <= input.capacity)).toBe(true);
    });

    it("handles a single period with no option to order", () => {
        const fs = frames({ ...input, periods: 1, capacity: 0 });
        const final = fs[fs.length - 1];
        expect(final?.meta["answer"]).toBeCloseTo(brute({ ...input, periods: 1, capacity: 0 }), 9);
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
