/**
 * highest-density-interval.test.ts - Brute-force shortest window, minimality, contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./highest-density-interval";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    credibility: number;
}

/** Brute-force shortest contiguous window whose mass reaches the target. */
function shortestWindow(x: number[], density: number[], target: number): number {
    const pairs = x
        .map((value, index) => ({ x: value, p: density[index] ?? 0 }))
        .sort((left, right) => left.x - right.x);
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < pairs.length; i += 1) {
        let mass = 0;
        for (let j = i; j < pairs.length; j += 1) {
            mass += pairs[j]?.p ?? 0;
            if (mass >= target - 1e-12) {
                best = Math.min(best, (pairs[j]?.x ?? 0) - (pairs[i]?.x ?? 0));
                break;
            }
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Highest Density Interval", () => {
    it("matches the brute-force shortest window on unimodal densities", () => {
        const input = mod.defaultInput as Input;
        const x = input.x;
        const raw = x.map((point) => point * Math.exp(-point / 4));
        const total = raw.reduce((sum, value) => sum + value, 0);
        const density = raw.map((value) => value / total);
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const width = Number(final?.["upper"]) - Number(final?.["lower"]);
        expect(width).toBeCloseTo(shortestWindow(x, density, input.credibility), 10);
        expect(Number(final?.["actualMass"])).toBeGreaterThanOrEqual(input.credibility - 1e-12);
    });

    it("is minimal: dropping the least dense included point falls below the target", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const threshold = Number(final?.["threshold"]);
        const mass = Number(final?.["actualMass"]);
        const x = input.x;
        const raw = x.map((point) => point * Math.exp(-point / 4));
        const total = raw.reduce((sum, value) => sum + value, 0);
        const density = raw.map((value) => value / total);
        const below = density.filter((value) => value < threshold - 1e-15);
        const dropped = mass - Math.min(...density.filter((value) => value >= threshold - 1e-15));
        expect(below.length).toBeGreaterThan(0);
        expect(dropped).toBeLessThan(input.credibility);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(second).toBe(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
