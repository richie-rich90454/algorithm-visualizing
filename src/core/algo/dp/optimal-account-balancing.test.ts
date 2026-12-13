/**
 * optimal-account-balancing.test.ts – Exhaustive partition oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./optimal-account-balancing";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Maximum number of zero-sum groups by exhaustive partition search. */
function maxZeroSumGroups(balances: number[]): number {
    let best = 0;
    const search = (remaining: number[], count: number): void => {
        if (remaining.length === 0) {
            best = Math.max(best, count);
            return;
        }
        const first = remaining[0] as number;
        const rest = remaining.slice(1);
        for (let mask = 0; mask < 1 << rest.length; mask += 1) {
            const subset = [first];
            let total = first;
            rest.forEach((value, index) => {
                if ((mask & (1 << index)) !== 0) {
                    subset.push(value);
                    total += value;
                }
            });
            if (total !== 0) continue;
            const kept = rest.filter((_, index) => (mask & (1 << index)) === 0);
            search(kept, count + 1);
        }
    };
    search(balances, 0);
    return best;
}

function oracleTransfers(balances: number[]): number {
    return balances.length - maxZeroSumGroups(balances);
}

function reported(frames: VisualFrame[]): number {
    const last = frames[frames.length - 1];
    return Number(last?.meta["transfers"] ?? -1);
}

describe("Optimal Account Balancing", () => {
    it("matches the exhaustive partition oracle", () => {
        const cases: number[][] = [
            [6, -4, -2, 3, -1, -2],
            [5, -3, -2],
            [10, -5, -5, 4, -2, -2],
            [1, -1, 2, -2, 3, -3],
            [0, 0, 0],
        ];
        for (const balances of cases) {
            expect(reported(collect({ balances }))).toBe(oracleTransfers(balances));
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
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
