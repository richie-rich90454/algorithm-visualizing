/**
 * bond-duration-convexity.test.ts - Correctness, frame shape, and termination checks.
 *
 * The oracle re-prices the bond at shifted yields and reads duration and
 * convexity off central finite differences, independent of the accumulators
 * under test.
 */

import { describe, expect, it } from "vitest";
import mod from "./bond-duration-convexity";
import type { VisualFrame } from "@/types";

interface Bond {
    face: number;
    couponRate: number;
    yieldRate: number;
    periods: number;
}

function cashFlows(b: Bond): number[] {
    const coupon = b.face * b.couponRate;
    return Array.from({ length: b.periods }, (_, i) => coupon + (i === b.periods - 1 ? b.face : 0));
}

function priceAt(b: Bond, y: number): number {
    return cashFlows(b).reduce((sum, cash, i) => sum + cash / (1 + y) ** (i + 1), 0);
}

function checkFrames(frames: VisualFrame[], periods: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(periods);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const lines = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Bond duration and convexity", () => {
    it("matches finite-difference duration and convexity", () => {
        const cases: Bond[] = [
            { face: 1000, couponRate: 0.05, yieldRate: 0.06, periods: 5 },
            { face: 100, couponRate: 0.08, yieldRate: 0.03, periods: 10 },
            { face: 500, couponRate: 0.02, yieldRate: 0.09, periods: 7 },
        ];
        for (const b of cases) {
            const frames = [...mod.run(b)] as VisualFrame[];
            checkFrames(frames, b.periods);
            const meta = frames[frames.length - 1]?.meta;
            const price = priceAt(b, b.yieldRate);
            const h = 1e-5;
            const up = priceAt(b, b.yieldRate + h);
            const down = priceAt(b, b.yieldRate - h);
            const modified = (down - up) / (2 * h * price);
            const convexity = (up + down - 2 * price) / (h * h * price);
            expect(Number(meta?.["price"])).toBeCloseTo(price, 8);
            expect(Number(meta?.["modified"])).toBeCloseTo(modified, 4);
            expect(Number(meta?.["convexity"])).toBeCloseTo(convexity, 2);
        }
    });

    it("gives a zero-coupon bond Macaulay duration equal to its maturity", () => {
        const periods = 8;
        const y = 0.04;
        const frames = [...mod.run({ face: 1000, couponRate: 0, yieldRate: y, periods })];
        checkFrames(frames, periods);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["macaulay"])).toBeCloseTo(periods, 10);
        expect(Number(meta?.["modified"])).toBeCloseTo(periods / (1 + y), 10);
        expect(Number(meta?.["convexity"])).toBeCloseTo(
            (periods * (periods + 1)) / (1 + y) ** 2,
            8,
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
