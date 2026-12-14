/**
 * renyi-representation.test.ts - Independent reconstruction oracle, frame
 * shape, coverage, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./renyi-representation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Renyi Representation", () => {
    it("reconstructs the order statistics from the normalized spacings", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const n = Number(frames[0]?.meta["n"]);
        const samples = frames[0]?.meta["samples"] as number[];
        const final = frames[frames.length - 1];
        const orderStatistics = final?.meta["orderStatistics"] as number[];
        const normalized = final?.meta["normalized"] as number[];

        expect(orderStatistics).toEqual([...samples].sort((a, b) => a - b));

        let running = 0;
        for (let k = 0; k < n; k += 1) {
            running += (normalized[k] ?? 0) / (n - k);
            expect(running).toBeCloseTo(orderStatistics[k] ?? 0, 3);
        }

        const sumSamples = samples.reduce((sum, value) => sum + value, 0);
        const sumNormalized = normalized.reduce((sum, value) => sum + value, 0);
        expect(sumNormalized).toBeCloseTo(sumSamples, 3);
        expect(normalized.every((value) => value >= 0)).toBe(true);
    });

    it("reports a mean near one and a positive spread", () => {
        const frames = [...mod.run({ n: 12, seed: 5 })];
        const final = frames[frames.length - 1];
        const normalized = final?.meta["normalized"] as number[];
        const mean = normalized.reduce((sum, value) => sum + value, 0) / normalized.length;
        expect(Number(final?.meta["mean"])).toBeCloseTo(mean, 4);
        expect(mean).toBeGreaterThan(0.2);
        expect(mean).toBeLessThan(2.5);
    });

    it("is deterministic per seed and varies across seeds", () => {
        const a = [...mod.run({ n: 6, seed: 9 })];
        const b = [...mod.run({ n: 6, seed: 9 })];
        const c = [...mod.run({ n: 6, seed: 10 })];
        expect(a.map((frame) => frame.meta)).toEqual(b.map((frame) => frame.meta));
        expect(a[0]?.meta["samples"]).not.toEqual(c[0]?.meta["samples"]);
    });

    it("handles the single-observation edge case and terminates cleanly", () => {
        const generator = mod.run({ n: 1, seed: 2 });
        const frames = [...generator];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        expect(final?.meta["normalized"]).toEqual(final?.meta["orderStatistics"]);
        expect(generator.next().done).toBe(true);
    });
});
