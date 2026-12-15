/**
 * reversible-jump-mcmc.test.ts - Exact posterior oracle, shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./reversible-jump-mcmc";
import type { VisualFrame } from "@/types";

function logNormal(x: number, mean: number, sd: number): number {
    const z = (x - mean) / sd;
    return -0.5 * z * z - Math.log(sd) - 0.5 * Math.log(2 * Math.PI);
}

/** Exact large-model posterior from the marginal likelihoods. */
function exactLarge(y: number, tau: number): number {
    const small = Math.exp(logNormal(y, 0, 1));
    const large = Math.exp(logNormal(y, 0, Math.sqrt(1 + tau * tau)));
    return large / (small + large);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThanOrEqual(2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

describe("Reversible-Jump MCMC", () => {
    it("estimates the exact posterior model probability", () => {
        const input = { y: 0.3, tau: 1, iterations: 12000, seed: 11 };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(Number(final.meta["exactLarge"])).toBeCloseTo(exactLarge(0.3, 1), 12);
        expect(Number(final.meta["estimate"])).toBeGreaterThan(0);
        expect(Number(final.meta["estimate"])).toBeLessThan(1);
        expect(Math.abs(Number(final.meta["estimate"]) - exactLarge(0.3, 1))).toBeLessThan(0.05);
    });

    it("tracks a different data point and prior scale", () => {
        const input = { y: -1.2, tau: 2, iterations: 12000, seed: 5 };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const exact = exactLarge(-1.2, 2);
        expect(Number(final.meta["exactLarge"])).toBeCloseTo(exact, 12);
        expect(Math.abs(Number(final.meta["estimate"]) - exact)).toBeLessThan(0.05);
    });

    it("is deterministic for a fixed seed", () => {
        const input = { y: 0.3, tau: 1, iterations: 2000, seed: 4 };
        const a = [...mod.run(input)];
        const b = [...mod.run(input)];
        expect(a[a.length - 1]?.meta["estimate"]).toBe(b[b.length - 1]?.meta["estimate"]);
    });

    it("keeps every acceptance count consistent", () => {
        const frames = [...mod.run({ y: 0.3, tau: 1, iterations: 4000, seed: 2 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(Number(final.meta["withinAccepted"])).toBeLessThanOrEqual(
            Number(final.meta["withinAttempts"]),
        );
        expect(Number(final.meta["jumpAccepted"])).toBeLessThanOrEqual(
            Number(final.meta["jumpAttempts"]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(8);
        expect(generator.next().done).toBe(true);
    });
});
