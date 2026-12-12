/** sS-inventory-policy-dp.test.ts - Exhaustive order-sequence oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sS-inventory-policy-dp";

interface InventoryInput {
    demands: number[];
    capacity: number;
    backlog: number;
    fixedCost: number;
    unitCost: number;
    holding: number;
    penalty: number;
    start: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

/** Independent oracle: try every order quantity in every period. */
function brute(input: InventoryInput): number {
    let best = Number.POSITIVE_INFINITY;
    const walk = (t: number, level: number, cost: number): void => {
        if (t === input.demands.length) {
            best = Math.min(best, cost);
            return;
        }
        for (let q = 0; q <= input.capacity - level; q += 1) {
            const end = level + q - (input.demands[t] ?? 0);
            if (end < -input.backlog || end > input.capacity) continue;
            const stock = end > 0 ? input.holding * end : input.penalty * -end;
            walk(t + 1, end, cost + (q > 0 ? input.fixedCost : 0) + input.unitCost * q + stock);
        }
    };
    walk(0, input.start, 0);
    return best;
}

function shape(fs: VisualFrame[], input: InventoryInput): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    const levels = input.backlog + input.capacity + 1;
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe((input.demands.length + 1) * levels);
        expect(f.meta).toBeDefined();
    });
    const lines = new Set(fs.map((f) => f.codeLineNumber));
    for (let i = 0; i < pc.length; i += 1) expect(lines.has(i)).toBe(true);
}

const CASES: InventoryInput[] = [
    {
        demands: [2, 3, 1, 2],
        capacity: 5,
        backlog: 3,
        fixedCost: 3,
        unitCost: 1,
        holding: 1,
        penalty: 4,
        start: 0,
    },
    {
        demands: [1, 1, 1],
        capacity: 2,
        backlog: 1,
        fixedCost: 2,
        unitCost: 1,
        holding: 1,
        penalty: 3,
        start: 0,
    },
    {
        demands: [2, 0, 3],
        capacity: 3,
        backlog: 2,
        fixedCost: 5,
        unitCost: 2,
        holding: 0.5,
        penalty: 2,
        start: 1,
    },
];

describe("Inventory Control DP", () => {
    it("matches exhaustive order sequences", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs, input);
            expect(fs[fs.length - 1]!.meta["optimal"]).toBeCloseTo(brute(input), 9);
        }
    });

    it("defaults to the documented instance", () => {
        const fs = frames(mod.defaultInput);
        expect(fs[fs.length - 1]!.meta["optimal"]).toBeCloseTo(brute(CASES[0]!), 9);
    });

    it("is deterministic and terminates", () => {
        const a = frames(CASES[2]);
        const b = frames(CASES[2]);
        expect(a[a.length - 1]!.meta["optimal"]).toBe(b[b.length - 1]!.meta["optimal"]);
        const g = mod.run(CASES[2]);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
