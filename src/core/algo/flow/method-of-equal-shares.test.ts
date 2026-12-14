/**
 * method-of-equal-shares.test.ts - Binary-search pricing oracle and budget checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./method-of-equal-shares";

interface BudgetInput {
    voters?: string[];
    projects?: string[];
    costs?: number[];
    approvals?: number[][];
    budget?: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pseudo = mod.pseudocode ?? [];
    expect(pseudo.length).toBeGreaterThanOrEqual(5);
    expect(pseudo.length).toBeLessThanOrEqual(12);
    const used = new Set<number>();
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? 0).toBeLessThan(pseudo.length);
        used.add(frame.codeLineNumber ?? 0);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        frame.entities.forEach((entity) => {
            expect(entity.metadata.row).toBeDefined();
            expect(entity.metadata.col).toBeDefined();
        });
    });
    expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
}

// Independent oracle: find rho by bisection instead of the closed form, then
// repeat the greedy equal-shares choice with plain arrays.
function oracle(input: BudgetInput): { funded: number[]; remaining: number[] } {
    const costs = input.costs ?? [];
    const approvals = input.approvals ?? [];
    const voterCount = (input.voters ?? []).length;
    const budget = input.budget ?? 0;
    const share = budget / Math.max(1, voterCount);
    const remaining = Array.from({ length: voterCount }, () => share);
    const funded: number[] = [];
    for (;;) {
        let choice = -1;
        let choicePrice = Infinity;
        for (let project = 0; project < costs.length; project += 1) {
            if (funded.includes(project)) continue;
            const supporters = (approvals[project] ?? []).filter(
                (voter) => (remaining[voter] ?? 0) > 1e-9,
            );
            const cost = costs[project] ?? 0;
            const available = supporters.reduce((sum, voter) => sum + (remaining[voter] ?? 0), 0);
            let price = Infinity;
            if (supporters.length > 0 && available + 1e-9 >= cost) {
                let lo = 0;
                let hi = Math.max(...supporters.map((voter) => remaining[voter] ?? 0));
                for (let iteration = 0; iteration < 200; iteration += 1) {
                    const mid = (lo + hi) / 2;
                    const paid = supporters.reduce(
                        (sum, voter) => sum + Math.min(remaining[voter] ?? 0, mid),
                        0,
                    );
                    if (paid >= cost) hi = mid;
                    else lo = mid;
                }
                price = hi;
            }
            if (price <= share + 1e-9 && price < choicePrice - 1e-9) {
                choice = project;
                choicePrice = price;
            }
        }
        if (choice < 0) break;
        funded.push(choice);
        for (const voter of approvals[choice] ?? []) {
            remaining[voter] =
                (remaining[voter] ?? 0) - Math.min(remaining[voter] ?? 0, choicePrice);
        }
    }
    return { funded, remaining };
}

describe("Method of Equal Shares", () => {
    it("matches the bisection oracle and respects budget limits", () => {
        const input = mod.defaultInput as BudgetInput;
        const fs = frames(input);
        shapes(fs);
        const expected = oracle(input);
        const final = fs[fs.length - 1]?.meta;
        expect(final?.funded).toEqual(expected.funded);
        const remaining = final?.remaining as number[];
        expected.remaining.forEach((value, index) =>
            expect(remaining[index]).toBeCloseTo(value, 6),
        );

        const share = (input.budget ?? 0) / (input.voters ?? []).length;
        remaining.forEach((value) => {
            expect(value).toBeGreaterThanOrEqual(-1e-9);
            expect(value).toBeLessThanOrEqual(share + 1e-9);
        });
        const spent = (input.budget ?? 0) - remaining.reduce((a, b) => a + b, 0);
        const cost = (final?.funded as number[]).reduce(
            (sum, project) => sum + (input.costs?.[project] ?? 0),
            0,
        );
        expect(spent).toBeCloseTo(cost, 6);
    });

    it("charges supporters exactly the project cost", () => {
        const fs = frames(mod.defaultInput);
        for (const frame of fs) {
            if (frame.codeLineNumber !== 5) continue;
            const payments = frame.meta.payments as number[];
            const chosen = frame.meta.chosen as number;
            const cost = (mod.defaultInput as BudgetInput).costs?.[chosen] ?? 0;
            expect(payments.reduce((a, b) => a + b, 0)).toBeCloseTo(cost, 6);
            payments.forEach((payment) => expect(payment).toBeGreaterThanOrEqual(0));
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
