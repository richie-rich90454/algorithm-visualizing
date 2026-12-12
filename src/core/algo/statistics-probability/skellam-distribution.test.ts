/**
 * skellam-distribution.test.ts - Poisson convolution oracle, moments, frame
 * shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./skellam-distribution";
import type { VisualFrame } from "@/types";

interface Input {
    mu1: number;
    mu2: number;
    range: number;
}

/** Independent oracle: direct convolution of the two Poisson pmfs. */
function convolution(k: number, mu1: number, mu2: number): number {
    const poisson = (j: number, lambda: number): number => {
        if (j < 0) return 0;
        let logP = -lambda + j * Math.log(lambda);
        for (let i = 2; i <= j; i += 1) logP -= Math.log(i);
        return Math.exp(logP);
    };
    let total = 0;
    for (let j = Math.max(0, k); j <= 80; j += 1) {
        total += poisson(j, mu1) * poisson(j - k, mu2);
    }
    return total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2 * ((mod.defaultInput as Input).range) + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Skellam Distribution", () => {
    it("matches the convolution of the two Poisson laws", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const pmf = final["pmf"] as number[];
        expect(pmf.length).toBe(2 * input.range + 1);
        for (let index = 0; index < pmf.length; index += 1) {
            const k = index - input.range;
            expect(pmf[index]!).toBeCloseTo(convolution(k, input.mu1, input.mu2), 9);
        }
        expect(Number(final["sum"])).toBeGreaterThan(0.98);
        expect(Number(final["sum"])).toBeLessThanOrEqual(1 + 1e-12);
    });

    it("reports the exact mean and variance", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["mean"])).toBe(input.mu1 - input.mu2);
        expect(Number(final["variance"])).toBe(input.mu1 + input.mu2);
        const pmf = final["pmf"] as number[];
        let mean = 0;
        for (let index = 0; index < pmf.length; index += 1) mean += (index - input.range) * pmf[index]!;
        expect(Math.abs(mean - (input.mu1 - input.mu2))).toBeLessThan(0.2);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
