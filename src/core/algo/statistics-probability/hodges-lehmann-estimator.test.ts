/**
 * hodges-lehmann-estimator.test.ts - Brute-force Walsh median, median
 * property, shift equivariance, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hodges-lehmann-estimator";
import type { VisualFrame } from "@/types";

/** Independent construction of all Walsh averages and their median. */
function bruteForce(values: number[]): number {
    const averages: number[] = [];
    for (let i = 0; i < values.length; i += 1) {
        for (let j = i; j < values.length; j += 1) {
            averages.push(((values[i] ?? 0) + (values[j] ?? 0)) / 2);
        }
    }
    averages.sort((a, b) => a - b);
    const middle = Math.floor(averages.length / 2);
    return averages.length % 2 === 1
        ? (averages[middle] ?? 0)
        : ((averages[middle - 1] ?? 0) + (averages[middle] ?? 0)) / 2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Hodges-Lehmann Estimator", () => {
    it("matches the brute-force median of Walsh averages", () => {
        const cases = [
            [3.1, 2.4, 7.9, 3.5, 2.8, 4.2],
            [1, 2, 10],
            [-4, 0, 0.5, 9],
            [5],
        ];
        for (const values of cases) {
            const frames = [...mod.run({ values })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            expect(Number(final?.["median"])).toBeCloseTo(bruteForce(values), 12);
        }
    });

    it("is a median of the averages and shifts equivariantly", () => {
        const values = [3.1, 2.4, 7.9, 3.5, 2.8, 4.2];
        const frames = [...mod.run({ values })];
        const sorted = frames[frames.length - 1]?.meta["sorted"] as number[];
        const estimate = Number(frames[frames.length - 1]?.meta["median"]);
        expect(sorted.filter((value) => value <= estimate).length).toBeGreaterThanOrEqual(sorted.length / 2);
        expect(sorted.filter((value) => value >= estimate).length).toBeGreaterThanOrEqual(sorted.length / 2);

        const shift = 11.5;
        const shifted = [...mod.run({ values: values.map((value) => value + shift) })];
        expect(Number(shifted[shifted.length - 1]?.meta["median"])).toBeCloseTo(estimate + shift, 9);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta["pairs"]);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta["pairs"]);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
