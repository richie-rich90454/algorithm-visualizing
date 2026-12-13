/**
 * perishable-inventory-dp.test.ts – Exhaustive order-sequence oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./perishable-inventory-dp";

interface Costs {
    order: number;
    holding: number;
    stockout: number;
}

interface Setting {
    demand: number[];
    shelfLife: number;
    maxOrder: number;
    maxInventory: number;
    costs: Costs;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Simulate one order sequence under the stated cost model. */
function simulate(setting: Setting, orders: number[]): number {
    const { demand, shelfLife, maxInventory, costs } = setting;
    let stock = new Array<number>(shelfLife).fill(0);
    let total = 0;
    for (let period = 0; period < demand.length; period += 1) {
        stock[0] = Math.min((stock[0] ?? 0) + (orders[period] ?? 0), maxInventory);
        let remaining = demand[period] ?? 0;
        for (let age = shelfLife - 1; age >= 0; age -= 1) {
            const take = Math.min(stock[age] ?? 0, remaining);
            stock[age] = (stock[age] ?? 0) - take;
            remaining -= take;
        }
        const leftover = stock.reduce((sum, value) => sum + value, 0);
        total +=
            (orders[period] ?? 0) * costs.order +
            leftover * costs.holding +
            remaining * costs.stockout;
        const next = new Array<number>(shelfLife).fill(0);
        for (let age = 0; age < shelfLife - 1; age += 1) next[age + 1] = stock[age] ?? 0;
        stock = next;
    }
    return total;
}

/** Minimum cost over every order sequence. */
function bruteForce(setting: Setting): number {
    let best = Number.POSITIVE_INFINITY;
    const orders = new Array<number>(setting.demand.length).fill(0);
    const recurse = (period: number): void => {
        if (period === setting.demand.length) {
            best = Math.min(best, simulate(setting, orders));
            return;
        }
        for (let order = 0; order <= setting.maxOrder; order += 1) {
            orders[period] = order;
            recurse(period + 1);
        }
    };
    recurse(0);
    return best;
}

function reported(frames: VisualFrame[]): number {
    const last = frames[frames.length - 1];
    return Number(last?.meta["total"] ?? -1);
}

describe("Perishable Inventory (DP)", () => {
    it("matches the exhaustive order-sequence oracle", () => {
        const cases: Setting[] = [
            {
                demand: [1, 2, 1],
                shelfLife: 2,
                maxOrder: 2,
                maxInventory: 3,
                costs: { order: 2, holding: 1, stockout: 5 },
            },
            {
                demand: [2, 2, 2],
                shelfLife: 1,
                maxOrder: 2,
                maxInventory: 2,
                costs: { order: 1, holding: 1, stockout: 4 },
            },
            {
                demand: [0, 3, 1],
                shelfLife: 3,
                maxOrder: 2,
                maxInventory: 3,
                costs: { order: 3, holding: 2, stockout: 10 },
            },
            {
                demand: [0, 0, 0],
                shelfLife: 2,
                maxOrder: 1,
                maxInventory: 2,
                costs: { order: 1, holding: 1, stockout: 1 },
            },
        ];
        for (const setting of cases) {
            const frames = collect(setting);
            expect(reported(frames)).toBe(bruteForce(setting));
        }
    });

    it("emits well-formed array frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(1500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
