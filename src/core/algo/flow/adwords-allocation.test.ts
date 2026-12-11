/**
 * adwords-allocation.test.ts - Offline-optimum brute force, feasibility,
 * a known value, frame shape, coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./adwords-allocation";
import type { VisualFrame } from "@/types";

interface Query {
    id?: string;
    bids: Record<string, number>;
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Exhaustive offline optimum for tiny instances. */
function offlineOptimum(bidders: string[], budgets: number[], queries: Query[]): number {
    let best = 0;
    const spend = new Array<number>(bidders.length).fill(0);
    const recurse = (index: number, revenue: number): void => {
        if (index === queries.length) {
            best = Math.max(best, revenue);
            return;
        }
        recurse(index + 1, revenue);
        const query = queries[index] as Query;
        for (let b = 0; b < bidders.length; b += 1) {
            const bidder = bidders[b] as string;
            const bid = Number(query.bids?.[bidder] ?? 0);
            if (bid <= 0 || (spend[b] as number) + bid > (budgets[b] as number)) continue;
            spend[b] = (spend[b] as number) + bid;
            recurse(index + 1, revenue + bid);
            spend[b] = (spend[b] as number) - bid;
        }
    };
    recurse(0, 0);
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
    });
}

describe("AdWords Allocation (MSVV)", () => {
    it("stays feasible and never beats the offline optimum", () => {
        const cases = [
            {
                bidders: (mod.defaultInput as Record<string, unknown>).bidders as string[],
                budgets: (mod.defaultInput as Record<string, unknown>).budgets as number[],
                queries: (mod.defaultInput as Record<string, unknown>).queries as Query[],
            },
            {
                bidders: ["a", "b"],
                budgets: [5, 5],
                queries: [
                    { bids: { a: 3, b: 2 } },
                    { bids: { a: 2, b: 3 } },
                    { bids: { a: 4 } },
                    { bids: { b: 4 } },
                ],
            },
            {
                bidders: ["p", "q", "r"],
                budgets: [4, 4, 4],
                queries: [
                    { bids: { p: 2, q: 1 } },
                    { bids: { q: 3, r: 2 } },
                    { bids: { p: 1, r: 3 } },
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = framesFor(testCase);
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const revenue = Number(last.meta["revenue"]);
            const remaining = last.meta["remaining"] as number[];
            const assignments = last.meta["assignments"] as string[];
            expect(revenue).toBeLessThanOrEqual(
                offlineOptimum(testCase.bidders, testCase.budgets, testCase.queries),
            );
            expect(new Set(assignments.map((entry) => entry.split(":")[0])).size).toBe(
                assignments.length,
            );
            testCase.bidders.forEach((_, index) => {
                expect(remaining[index]).toBeGreaterThanOrEqual(0);
                expect(remaining[index]).toBeLessThanOrEqual(testCase.budgets[index] as number);
            });
        }
    });

    it("produces the expected revenue on the default instance", () => {
        const last = framesFor(mod.defaultInput).pop() as VisualFrame;
        expect(last.meta["revenue"]).toBe(9);
        expect(last.meta["assignments"]).toEqual(["q1:x", "q2:y"]);
        expect(last.meta["remaining"]).toEqual([2, 1]);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(framesFor(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect(framesFor(mod.defaultInput)).toEqual(framesFor(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
