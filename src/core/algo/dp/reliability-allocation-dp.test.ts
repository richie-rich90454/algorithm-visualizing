/**
 * reliability-allocation-dp.test.ts - Exhaustive allocation oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./reliability-allocation-dp";

function compositions(total: number, parts: number): number[][] {
    if (parts === 0) {
        return total === 0 ? [[]] : [];
    }
    if (parts === 1) {
        return [[total]];
    }
    const result: number[][] = [];
    for (let first = 0; first <= total; first += 1) {
        for (const rest of compositions(total - first, parts - 1)) {
            result.push([first, ...rest]);
        }
    }
    return result;
}

function reliabilityOf(p: number, units: number): number {
    return units <= 0 ? 0 : 1 - Math.pow(1 - p, units);
}

function productOf(base: number[], allocation: number[]): number {
    return allocation.reduce(
        (acc, units, index) => acc * reliabilityOf(base[index] ?? 0, units),
        1,
    );
}

function bruteForce(base: number[], budget: number): { best: number; allocation: number[] } {
    let best = -1;
    let allocation: number[] = [];
    for (const candidate of compositions(budget, base.length)) {
        const value = productOf(base, candidate);
        if (value > best) {
            best = value;
            allocation = candidate;
        }
    }
    return { best, allocation };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("Redundancy Allocation DP", () => {
    it("matches exhaustive allocation", () => {
        const input = mod.defaultInput as { budget: number; baseReliabilities: number[] };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const expected = bruteForce(input.baseReliabilities, input.budget);
        expect(final?.meta["bestReliability"]).toBeCloseTo(expected.best, 8);
        const allocation = final?.meta["allocation"] as number[];
        expect(allocation.reduce((acc, value) => acc + value, 0)).toBe(input.budget);
        expect(productOf(input.baseReliabilities, allocation)).toBeCloseTo(expected.best, 8);
    });

    it("treats an empty system as perfectly reliable", () => {
        const frames = [...mod.run({ budget: 3, baseReliabilities: [] })];
        const final = frames[frames.length - 1];
        expect(final?.meta["bestReliability"]).toBe(1);
        expect(final?.meta["allocation"]).toEqual([]);
    });

    it("emits well-formed deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(2000);
    });
});
