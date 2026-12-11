/**
 * shut-the-box-dp.test.ts - Top-down expectation oracle, bounds, frame shape,
 * pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./shut-the-box-dp";

const WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];

function tileSum(mask: number): number {
    let total = 0;
    for (let i = 0; i < 32; i += 1) if ((mask & (1 << i)) !== 0) total += i + 1;
    return total;
}

/** Independent top-down memoized recursion over the dice outcomes. */
function oracle(n: number): number {
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if (mask === 0) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        let total = 0;
        for (let roll = 2; roll <= 12; roll += 1) {
            let best = Number.POSITIVE_INFINITY;
            for (let sub = mask; sub > 0; sub = (sub - 1) & mask) {
                if (tileSum(sub) === roll) best = Math.min(best, solve(mask ^ sub));
            }
            if (!Number.isFinite(best)) best = tileSum(mask);
            total += (WAYS[roll] ?? 0) * best;
        }
        const value = total / 36;
        memo.set(mask, value);
        return value;
    };
    return solve((1 << n) - 1);
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return Array.from(mod.run(input));
}

describe("ShutTheBox", () => {
    it("matches the top-down expectation oracle", () => {
        for (let n = 1; n <= 7; n += 1) {
            const all = frames({ tiles: n });
            const answer = Number(all[all.length - 1]?.meta.answer ?? Number.NaN);
            expect(answer).toBeCloseTo(oracle(n), 9);
        }
    });

    it("stays between zero and the total of all tiles", () => {
        for (let n = 1; n <= 8; n += 1) {
            const all = frames({ tiles: n });
            const answer = Number(all[all.length - 1]?.meta.answer ?? -1);
            expect(answer).toBeGreaterThanOrEqual(0);
            expect(answer).toBeLessThanOrEqual((n * (n + 1)) / 2);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBe(6);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? 0);
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
