/**
 * capacity-expansion-planning-dp.test.ts - Exhaustive plan enumeration,
 * reconstructed-plan check, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./capacity-expansion-planning-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface Case {
    years: number;
    demand: number[];
    initialCapacity: number;
    block: number;
    maxCapacity: number;
    unitCost: number;
    fixedCost: number;
    shortagePenalty: number;
}

/** Evaluate one concrete plan without using the module's tables. */
function planCost(plan: number[], task: Case): number {
    let installed = task.initialCapacity;
    let total = 0;
    for (let t = 0; t < task.years; t += 1) {
        const added = plan[t] as number;
        installed = Math.min(task.maxCapacity, installed + added);
        if (added > 0) total += task.fixedCost + task.unitCost * (added / task.block);
        total += task.shortagePenalty * Math.max(0, (task.demand[t] as number) - installed);
    }
    return total;
}

/** Enumerate every legal expansion sequence and keep the cheapest. */
function brute(task: Case): number {
    let best = Number.POSITIVE_INFINITY;
    const walk = (t: number, installed: number, plan: number[]): void => {
        if (t === task.years) {
            best = Math.min(best, planCost(plan, task));
            return;
        }
        for (let added = 0; installed + added <= task.maxCapacity; added += task.block) {
            walk(t + 1, installed + added, [...plan, added]);
        }
    };
    walk(0, task.initialCapacity, []);
    return best;
}

const cases: Case[] = [
    { years: 3, demand: [2, 4, 6], initialCapacity: 0, block: 2, maxCapacity: 8, unitCost: 3, fixedCost: 2, shortagePenalty: 5 },
    { years: 4, demand: [2, 4, 6, 7], initialCapacity: 0, block: 2, maxCapacity: 10, unitCost: 3, fixedCost: 2, shortagePenalty: 5 },
    { years: 3, demand: [1, 5, 2], initialCapacity: 3, block: 1, maxCapacity: 6, unitCost: 4, fixedCost: 1, shortagePenalty: 3 },
    { years: 2, demand: [3, 3], initialCapacity: 1, block: 3, maxCapacity: 9, unitCost: 2, fixedCost: 0, shortagePenalty: 4 },
];

describe("Capacity Expansion Planning", () => {
    it("matches exhaustive plan enumeration", () => {
        for (const task of cases) {
            expect(collect(task).at(-1)?.meta["answer"]).toBe(brute(task));
        }
    });

    it("returns a plan whose cost equals the reported optimum", () => {
        for (const task of cases) {
            const final = collect(task).at(-1);
            const plan = final?.meta["plan"] as number[];
            expect(plan.length).toBe(task.years);
            expect(planCost(plan, task)).toBe(final?.meta["answer"]);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(first));
    });
});
