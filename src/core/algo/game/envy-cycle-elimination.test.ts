/**
 * envy-cycle-elimination.test.ts - Allocation validity and EF1 verification.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./envy-cycle-elimination";

interface AllocationInput {
    players?: string[];
    items?: string[];
    utilities?: number[][];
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

// Independent EF1 check: recompute every bundle value directly from utilities.
function ef1Holds(utilities: number[][], bundles: number[][]): boolean {
    for (let a = 0; a < bundles.length; a += 1) {
        const own = (bundles[a] ?? []).reduce((sum, item) => sum + (utilities[a]?.[item] ?? 0), 0);
        for (let b = 0; b < bundles.length; b += 1) {
            if (a === b) continue;
            const other = bundles[b] ?? [];
            let total = 0;
            let worst = 0;
            for (const item of other) {
                const value = utilities[a]?.[item] ?? 0;
                total += value;
                worst = Math.max(worst, value);
            }
            if (own + 1e-9 < total - worst) return false;
        }
    }
    return true;
}

describe("Envy-Cycle Elimination", () => {
    it("assigns every item once and ends envy-free up to one item", () => {
        const input = mod.defaultInput as AllocationInput;
        const fs = frames(input);
        shapes(fs);
        const final = fs[fs.length - 1]?.meta;
        expect(final?.ef1).toBe(true);
        const bundles = final?.bundles as number[][];
        const items = input.items ?? [];
        const flat = bundles.flat();
        expect(flat.length).toBe(items.length);
        expect(new Set(flat).size).toBe(items.length);
        expect(ef1Holds(input.utilities ?? [], bundles)).toBe(true);
    });

    it("stays EF1 on random utility matrices", () => {
        let seed = 777;
        const random = (): number => {
            seed = (seed * 1103515245 + 12345) >>> 0;
            return seed / 4294967296;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const players = 2 + (trial % 4);
            const items = 2 + (trial % 5);
            const utilities = Array.from({ length: players }, () =>
                Array.from({ length: items }, () => Math.floor(random() * 10)),
            );
            const fs = frames({ utilities });
            const final = fs[fs.length - 1]?.meta;
            expect(final?.ef1, `trial ${trial}`).toBe(true);
            expect(ef1Holds(utilities, final?.bundles as number[][])).toBe(true);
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
