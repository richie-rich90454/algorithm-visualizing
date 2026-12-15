/**
 * nemenyi-test.test.ts - Rank and critical-difference oracle, shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./nemenyi-test";
import type { VisualFrame } from "@/types";

const Q_05 = [1.96, 2.343, 2.569, 2.728, 2.85, 2.949, 3.031, 3.102, 3.164];

function checkFrames(frames: VisualFrame[], k: number): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(k);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

describe("Nemenyi Test", () => {
    it("matches an independent ranking and critical difference", () => {
        const frames = [...mod.run({ treatments: 4, blocks: 10, seed: 13, alpha: 0.05 })];
        checkFrames(frames, 4);
        const final = frames[frames.length - 1]!;
        const data = final.meta["data"] as number[][];
        const k = 4;
        const blocks = data.length;

        const averages = Array.from({ length: k }, (_, treatment) => {
            let total = 0;
            for (const row of data) {
                const value = row[treatment] ?? 0;
                const rank = row.filter((other) => other < value).length + 1;
                total += rank;
            }
            return total / blocks;
        });
        const stored = final.meta["averageRanks"] as number[];
        stored.forEach((value, index) => expect(value).toBeCloseTo(averages[index]!, 10));

        const cd = Q_05[k - 2]! * Math.sqrt((k * (k + 1)) / (6 * blocks));
        expect(Number(final.meta["criticalDifference"])).toBeCloseTo(cd, 10);
        expect(Number(final.meta["qAlpha"])).toBe(Q_05[k - 2]);

        const pairs = final.meta["pairs"] as Array<{ a: number; b: number; difference: number; significant: boolean }>;
        for (const pair of pairs) {
            const difference = Math.abs(averages[pair.a]! - averages[pair.b]!);
            expect(pair.difference).toBeCloseTo(difference, 10);
            expect(pair.significant).toBe(difference > cd);
        }
        expect(averages.reduce((a, b) => a + b, 0)).toBeCloseTo((k * (k + 1)) / 2, 10);
    });

    it("has no tied observations so the ranks are a permutation", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const data = frames[0]?.meta["data"] as number[][];
        for (const row of data) {
            expect(new Set(row).size).toBe(row.length);
        }
        const ranks = frames[0]?.meta["ranks"] as number[][];
        for (const row of ranks) {
            expect([...row].sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
        }
    });

    it("grows the critical difference with the number of treatments", () => {
        const small = [...mod.run({ treatments: 3, blocks: 10, seed: 2 })];
        const large = [...mod.run({ treatments: 6, blocks: 10, seed: 2 })];
        expect(Number(large[4]?.meta["criticalDifference"])).toBeGreaterThan(
            Number(small[4]?.meta["criticalDifference"]),
        );
    });

    it("is deterministic for a fixed seed", () => {
        const input = { treatments: 5, blocks: 8, seed: 7 };
        const a = [...mod.run(input)];
        const b = [...mod.run(input)];
        expect(a[a.length - 1]?.meta["averageRanks"]).toEqual(b[b.length - 1]?.meta["averageRanks"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(7);
        expect(generator.next().done).toBe(true);
    });
});
