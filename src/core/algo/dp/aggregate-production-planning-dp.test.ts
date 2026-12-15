/** aggregate-production-planning-dp.test.ts - Correctness against exhaustive production plans. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./aggregate-production-planning-dp";

interface Input {
    horizon: number;
    maxInventory: number;
    maxWorkforce: number;
    productivity: number;
    demand: number[];
    productionCost: number;
    holdingCost: number;
    hiringCost: number;
    firingCost: number;
    shortagePenalty: number;
    initialInventory: number;
    initialWorkforce: number;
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

function workersFor(production: number, productivity: number, maxWorkforce: number): number {
    return Math.min(maxWorkforce, Math.ceil(production / productivity));
}

/** Total cost of an explicit production plan, recomputed from scratch. */
function planCost(input: Input, plan: number[]): number {
    let inventory = input.initialInventory;
    let workforce = input.initialWorkforce;
    let total = 0;
    for (let t = 0; t < input.horizon; t += 1) {
        const p = plan[t] ?? 0;
        const nextWorkforce = workersFor(p, input.productivity, input.maxWorkforce);
        const nextInventory = Math.max(0, Math.min(input.maxInventory, inventory + p - (input.demand[t] ?? 0)));
        const shortage = Math.max(0, (input.demand[t] ?? 0) - inventory - p);
        total += input.productionCost * p
            + input.holdingCost * nextInventory
            + input.hiringCost * Math.max(0, nextWorkforce - workforce)
            + input.firingCost * Math.max(0, workforce - nextWorkforce)
            + input.shortagePenalty * shortage;
        inventory = nextInventory;
        workforce = nextWorkforce;
    }
    return total;
}

/** Independent oracle: enumerate every production plan of the right length. */
function brute(input: Input): number {
    const maxProduction = input.maxWorkforce * input.productivity;
    let best = Number.POSITIVE_INFINITY;
    const visit = (t: number, plan: number[]): void => {
        if (t === input.horizon) {
            best = Math.min(best, planCost(input, plan));
            return;
        }
        for (let p = 0; p <= maxProduction; p += 1) {
            plan.push(p);
            visit(t + 1, plan);
            plan.pop();
        }
    };
    visit(0, []);
    return best;
}

describe("Aggregate Production Planning DP", () => {
    const input = mod.defaultInput as Input;

    it("matches exhaustive production plan enumeration", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(input), 9);
    });

    it("returns a plan whose cost equals the reported answer", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const schedule = final?.meta["schedule"] as number[];
        expect(schedule.length).toBe(input.horizon);
        expect(planCost(input, schedule)).toBeCloseTo(Number(final?.meta["answer"]), 9);
    });

    it("handles zero demand with full inventory", () => {
        const quiet: Input = { ...input, demand: [0, 0, 0], initialInventory: input.maxInventory };
        const fs = frames(quiet);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(quiet), 9);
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
