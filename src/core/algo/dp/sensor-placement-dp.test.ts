/** sensor-placement-dp.test.ts - Correctness against subset enumeration with greedy cover. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sensor-placement-dp";

interface Input {
    positions: number[];
    weights: number[];
    radius: number;
    sensors: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

/** Minimum number of span-2r intervals needed to cover the chosen targets (greedy is exact on a line). */
function intervalsNeeded(input: Input, chosen: number[]): number {
    let count = 0;
    let i = 0;
    while (i < chosen.length) {
        count += 1;
        const start = input.positions[chosen[i] ?? 0] ?? 0;
        while (i < chosen.length && (input.positions[chosen[i] ?? 0] ?? 0) - start <= 2 * input.radius) i += 1;
    }
    return count;
}

/** Independent oracle: enumerate target subsets and keep those coverable by k sensors. */
function brute(input: Input): number {
    const n = input.positions.length;
    let best = 0;
    for (let mask = 0; mask < (1 << n); mask += 1) {
        const chosen: number[] = [];
        let weight = 0;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                chosen.push(i);
                weight += input.weights[i] ?? 0;
            }
        }
        if (weight > best && intervalsNeeded(input, chosen) <= input.sensors) best = weight;
    }
    return best;
}

describe("Sensor Placement DP", () => {
    const input = mod.defaultInput as Input;

    it("matches exhaustive subset coverage", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(input), 9);
    });

    it("returns disjoint blocks whose weight equals the answer", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const placement = final?.meta["placement"] as { start: number; end: number }[];
        let weight = 0;
        let lastEnd = -1;
        for (const block of placement) {
            expect(block.start).toBeGreaterThan(lastEnd);
            expect((input.positions[block.end] ?? 0) - (input.positions[block.start] ?? 0)).toBeLessThanOrEqual(2 * input.radius);
            for (let i = block.start; i <= block.end; i += 1) weight += input.weights[i] ?? 0;
            lastEnd = block.end;
        }
        expect(weight).toBeCloseTo(Number(final?.meta["answer"]), 9);
    });

    it("handles a radius large enough for one sensor to cover everything", () => {
        const wide: Input = { ...input, radius: 10, sensors: 1 };
        const fs = frames(wide);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(wide), 9);
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
