/**
 * internal-rate-of-return.test.ts - Independent Newton oracle, zero-NPV check,
 * monotone sign change, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./internal-rate-of-return";
import type { VisualFrame } from "@/types";

const flows = (mod.defaultInput as { cashFlows: number[] }).cashFlows;

function npv(rate: number): number {
    let total = 0;
    for (let t = 0; t < flows.length; t += 1) total += (flows[t] ?? 0) / Math.pow(1 + rate, t);
    return total;
}

/** Newton's method from 0.1, a different root finder than the module's bisection. */
function oracleIrr(): number {
    let rate = 0.1;
    for (let i = 0; i < 200; i += 1) {
        const value = npv(rate);
        const derivative = flows.reduce(
            (sum, flow, t) => sum - (t * flow) / Math.pow(1 + rate, t + 1),
            0,
        );
        if (Math.abs(derivative) < 1e-14) break;
        const next = rate - value / derivative;
        if (!Number.isFinite(next) || next <= -0.9999) break;
        if (Math.abs(next - rate) < 1e-15) {
            rate = next;
            break;
        }
        rate = next;
    }
    return rate;
}

function collect(value: unknown): VisualFrame[] {
    return [...mod.run(value)];
}

describe("Internal rate of return", () => {
    it("matches an independent Newton solve", () => {
        const last = collect(mod.defaultInput).at(-1)!;
        expect(last.meta["irr"] as number).toBeCloseTo(oracleIrr(), 6);
    });

    it("zeroes the net present value", () => {
        const last = collect(mod.defaultInput).at(-1)!;
        expect(Math.abs(npv(last.meta["irr"] as number))).toBeLessThan(1e-6);
    });

    it("straddles the root with a sign change", () => {
        const irr = oracleIrr();
        expect(npv(irr - 0.01)).toBeGreaterThan(0);
        expect(npv(irr + 0.01)).toBeLessThan(0);
    });

    it("reports no IRR when the cash flows never change sign", () => {
        const last = collect({ cashFlows: [100, 50] }).at(-1)!;
        expect(Number.isFinite(last.meta["irr"])).toBe(false);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe((frame.meta["rates"] as number[]).length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
