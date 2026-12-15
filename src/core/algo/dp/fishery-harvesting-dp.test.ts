/** fishery-harvesting-dp.test.ts - Correctness against exhaustive harvest sequences. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./fishery-harvesting-dp";

interface Input {
    carryingCapacity: number;
    growthRate: number;
    price: number;
    cost: number;
    horizon: number;
    initialStock: number;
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

/** Profit of one explicit harvest sequence, recomputed from scratch. */
function profit(input: Input, harvests: number[]): number {
    let stock = input.initialStock;
    let total = 0;
    for (const h of harvests) {
        if (h > stock) return Number.NEGATIVE_INFINITY;
        total += input.price * h - (input.cost * h) / (stock + 1);
        const growth = input.growthRate * stock * (1 - stock / input.carryingCapacity);
        stock = Math.max(0, Math.min(input.carryingCapacity, Math.round(stock + growth - h)));
    }
    return total;
}

/** Independent oracle: enumerate every feasible harvest sequence. */
function brute(input: Input): number {
    let best = Number.NEGATIVE_INFINITY;
    const visit = (season: number, stock: number, harvests: number[]): void => {
        if (season === input.horizon) {
            best = Math.max(best, profit(input, harvests));
            return;
        }
        for (let h = 0; h <= stock; h += 1) {
            harvests.push(h);
            const growth = input.growthRate * stock * (1 - stock / input.carryingCapacity);
            const next = Math.max(0, Math.min(input.carryingCapacity, Math.round(stock + growth - h)));
            visit(season + 1, next, harvests);
            harvests.pop();
        }
    };
    visit(0, input.initialStock, []);
    return best;
}

describe("Fishery Harvesting DP", () => {
    const input = mod.defaultInput as Input;

    it("matches exhaustive enumeration of harvest sequences", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(input), 9);
    });

    it("reports a harvest path whose profit equals the answer", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const path = final?.meta["path"] as number[];
        expect(path.length).toBe(input.horizon);
        expect(profit(input, path)).toBeCloseTo(Number(final?.meta["answer"]), 9);
    });

    it("harvests nothing when the stock starts empty", () => {
        const empty: Input = { ...input, initialStock: 0 };
        const fs = frames(empty);
        const final = fs[fs.length - 1];
        expect(final?.meta["answer"]).toBeCloseTo(0, 9);
        expect(final?.meta["path"]).toEqual(new Array(input.horizon).fill(0));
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
