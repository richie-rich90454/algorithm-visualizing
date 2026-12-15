/**
 * topp-leone-distribution.test.ts - Independent numerical-integration oracle,
 * moment checks, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./topp-leone-distribution";
import type { VisualFrame } from "@/types";

function density(alpha: number, x: number): number {
    if (x <= 0 || x >= 1) return 0;
    return 2 * alpha * x ** (alpha - 1) * (1 - x) * (2 - x) ** (alpha - 1);
}

/** Simpson integral of the density from a to b. */
function integrate(alpha: number, a: number, b: number, intervals: number): number {
    const h = (b - a) / intervals;
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const x = a + i * h;
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * density(alpha, x);
    }
    return (h / 3) * sum;
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Topp-Leone Distribution", () => {
    it("matches numerically integrated cumulative probabilities", () => {
        const alpha = 2;
        const frames = [...mod.run({ alpha, points: 21 })];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const xs = final?.meta["xs"] as number[];
        const cdfs = final?.meta["cdfs"] as number[];
        for (const index of [5, 10, 15]) {
            const x = xs[index] ?? 0;
            expect(cdfs[index]).toBeCloseTo(integrate(alpha, 0, x, 4000), 4);
        }
    });

    it("has unit mass and consistent moments", () => {
        const alpha = 1.5;
        const frames = [...mod.run({ alpha, points: 41 })];
        const final = frames[frames.length - 1];
        const intervals = 20000;
        const moment = (weight: (x: number) => number): number => {
            const h = 1 / intervals;
            let sum = 0;
            for (let i = 0; i <= intervals; i += 1) {
                const x = i * h;
                const w = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
                sum += w * weight(x) * density(alpha, x);
            }
            return (h / 3) * sum;
        };
        const mass = moment(() => 1);
        const mean = moment((x) => x);
        const second = moment((x) => x * x);
        expect(mass).toBeCloseTo(1, 4);
        expect(mean).toBeCloseTo(Number(final?.meta["mean"]), 2);
        expect(second - mean * mean).toBeCloseTo(Number(final?.meta["variance"]), 2);
    });

    it("keeps the CDF monotone from zero to one", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const cdfs = frames[frames.length - 1]?.meta["cdfs"] as number[];
        expect(cdfs[0]).toBeCloseTo(0, 10);
        expect(cdfs[cdfs.length - 1]).toBeCloseTo(1, 10);
        for (let i = 1; i < cdfs.length; i += 1) {
            expect(cdfs[i] ?? 0).toBeGreaterThanOrEqual(cdfs[i - 1] ?? 0);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
