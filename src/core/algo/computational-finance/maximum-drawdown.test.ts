/**
 * maximum-drawdown.test.ts - Brute-force pair oracle, underwater curve, edge
 * cases, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-drawdown";
import type { VisualFrame } from "@/types";

interface Input {
    prices: number[];
}

/** Worst decline over every ordered pair of times. */
function oracle(prices: number[]): { maxDrawdown: number; peak: number; trough: number } {
    let best = 0;
    let peak = 0;
    let trough = 0;
    for (let i = 0; i < prices.length; i += 1) {
        for (let j = i + 1; j < prices.length; j += 1) {
            const drawdown = ((prices[i] as number) - (prices[j] as number)) / (prices[i] as number);
            if (drawdown > best) {
                best = drawdown;
                peak = i;
                trough = j;
            }
        }
    }
    return { maxDrawdown: best, peak, trough };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Maximum Drawdown", () => {
    const input = mod.defaultInput as Input;

    it("matches the brute-force pair oracle", () => {
        const expected = oracle(input.prices);
        const last = collect().at(-1)!;
        expect(last.meta["maxDrawdown"]).toBeCloseTo(expected.maxDrawdown, 6);
        expect(last.meta["maxPeakIndex"]).toBe(expected.peak);
        expect(last.meta["maxTroughIndex"]).toBe(expected.trough);
    });

    it("reports the underwater curve as the decline from the running peak", () => {
        const last = collect().at(-1)!;
        const underwater = last.meta["underwater"] as number[];
        let peak = -Infinity;
        input.prices.forEach((price, t) => {
            peak = Math.max(peak, price);
            expect(underwater[t]).toBeCloseTo((peak - price) / peak, 6);
        });
        expect(Math.max(...underwater)).toBeCloseTo(last.meta["maxDrawdown"] as number, 6);
    });

    it("handles a monotone series and a single price", () => {
        const rising = collect({ prices: [1, 2, 3, 4] }).at(-1)!;
        expect(rising.meta["maxDrawdown"]).toBe(0);
        const single = collect({ prices: [42] }).at(-1)!;
        expect(single.meta["maxDrawdown"]).toBe(0);
        expect(single.meta["maxPeakIndex"]).toBe(0);
        expect(single.meta["maxTroughIndex"]).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.prices.length);
            expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
