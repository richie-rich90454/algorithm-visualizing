/**
 * jonckheere-terpstra-test.test.ts - Brute-force J, reversal identity,
 * numerical normal tail, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./jonckheere-terpstra-test";
import type { VisualFrame } from "@/types";

/** Direct pair counting, written without the module's helpers. */
function bruteForceJ(groups: number[][]): number {
    let total = 0;
    for (let i = 0; i < groups.length; i += 1) {
        for (let j = i + 1; j < groups.length; j += 1) {
            for (const a of groups[i] ?? []) {
                for (const b of groups[j] ?? []) {
                    if (b > a) {
                        total += 1;
                    } else if (b === a) {
                        total += 0.5;
                    }
                }
            }
        }
    }
    return total;
}

/** Standard normal CDF by Simpson integration of the density. */
function normalCdf(z: number): number {
    const f = (t: number): number => Math.exp(-0.5 * t * t) / Math.sqrt(2 * Math.PI);
    const low = -10;
    const high = z;
    const n = 2000;
    const width = (high - low) / n;
    let sum = f(low) + f(high);
    for (let i = 1; i < n; i += 1) {
        sum += f(low + i * width) * (i % 2 === 0 ? 2 : 4);
    }
    return (sum * width) / 3;
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bars);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["J"])).toBeGreaterThanOrEqual(0);
    });
}

describe("Jonckheere-Terpstra Test", () => {
    it("matches brute-force pair counting and the null moments", () => {
        const cases: number[][][] = [
            [
                [1, 2, 3],
                [4, 5, 6],
                [7, 8, 9],
            ],
            [
                [5, 1],
                [2, 6, 3],
                [4, 8],
            ],
            [
                [2, 2],
                [2],
                [1, 2, 3],
            ],
        ];
        for (const groups of cases) {
            const frames = [...mod.run({ groups })];
            const total = groups.reduce((acc, group) => acc + group.length, 0);
            checkFrames(frames, total);
            const final = frames[frames.length - 1]?.meta;
            const expected = bruteForceJ(groups);
            expect(Number(final?.["J"])).toBeCloseTo(expected, 12);
            const sizes = groups.map((group) => group.length);
            const mean = (total * total - sizes.reduce((a, b) => a + b * b, 0)) / 4;
            expect(Number(final?.["mean"])).toBeCloseTo(mean, 12);
            const z = (expected - mean) / Math.sqrt(Number(final?.["variance"]));
            expect(Number(final?.["z"])).toBeCloseTo(z, 12);
            expect(Number(final?.["pValue"])).toBeCloseTo(1 - normalCdf(z), 4);
        }
    });

    it("satisfies the reversal identity", () => {
        const groups = [
            [3, 1, 4],
            [1, 5],
            [9, 2, 6],
        ];
        const forward = [...mod.run({ groups })];
        const backward = [...mod.run({ groups: groups.slice().reverse() })];
        const totalPairs = groups.reduce((acc, group) => acc + group.length, 0) ** 2;
        const cross = (totalPairs - groups.reduce((acc, group) => acc + group.length ** 2, 0)) / 2;
        const jf = Number(forward[forward.length - 1]?.meta["J"]);
        const jb = Number(backward[backward.length - 1]?.meta["J"]);
        expect(jf + jb).toBeCloseTo(cross, 12);
    });

    it("gives a tiny p-value for a perfectly increasing arrangement", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(Number(frames[frames.length - 1]?.meta["pValue"])).toBeLessThan(0.01);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta["J"]);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta["J"]);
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
