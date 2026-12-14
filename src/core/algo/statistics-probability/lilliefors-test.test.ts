/**
 * lilliefors-test.test.ts - Independent ECDF-vs-normal integration oracle,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lilliefors-test";
import type { VisualFrame } from "@/types";

interface Input {
    values: number[];
}

/** Standard normal CDF by numerical integration, independent of the module's approximation. */
function normalCdf(z: number): number {
    const density = (x: number): number => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
    const lo = -10;
    const steps = 20000;
    const h = (z - lo) / steps;
    let sum = density(lo) + density(z);
    for (let i = 1; i < steps; i += 1) {
        sum += density(lo + i * h) * (i % 2 === 0 ? 2 : 4);
    }
    return Math.min(1, Math.max(0, (sum * h) / 3));
}

/** Independent two-sided KS distance against the fitted normal. */
function oracle(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const n = sorted.length;
    const mean = sorted.reduce((acc, x) => acc + x, 0) / n;
    const sd = Math.sqrt(sorted.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (n - 1));
    let dPlus = 0;
    let dMinus = 0;
    sorted.forEach((x, i) => {
        const cdf = normalCdf((x - mean) / sd);
        dPlus = Math.max(dPlus, (i + 1) / n - cdf);
        dMinus = Math.max(dMinus, cdf - i / n);
    });
    return Math.max(dPlus, dMinus);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Lilliefors Test", () => {
    it("matches the independent integration oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["dStat"])).toBeCloseTo(oracle(input.values), 3);
    });

    it("keeps D+ and D- nondecreasing", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let previousPlus = 0;
        let previousMinus = 0;
        for (const frame of frames) {
            const plus = Number(frame.meta["dPlus"] ?? 0);
            const minus = Number(frame.meta["dMinus"] ?? 0);
            expect(plus).toBeGreaterThanOrEqual(previousPlus);
            expect(minus).toBeGreaterThanOrEqual(previousMinus);
            previousPlus = plus;
            previousMinus = minus;
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
