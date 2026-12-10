/** p-hacking.test.ts - Pascal-triangle binomial oracle, selection checks, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./p-hacking";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent binomial tail built from Pascal's triangle. */
function tailOracle(heads: number, flips: number): number {
    let row = [1];
    for (let n = 1; n <= flips; n += 1) {
        const next = new Array<number>(n + 1).fill(0);
        for (let k = 0; k <= n; k += 1) {
            next[k] = (row[k - 1] ?? 0) + (row[k] ?? 0);
        }
        row = next;
    }
    let numerator = 0;
    for (let k = heads; k <= flips; k += 1) numerator += row[k] ?? 0;
    return numerator / 2 ** flips;
}

describe("P-Hacking", () => {
    it("computes exact binomial p-values and reports the luckiest look", () => {
        const task = mod.defaultInput as { studies: number; flips: number; alpha: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const heads = frames
            .filter((frame) => typeof frame.meta["heads"] === "number")
            .map((frame) => Number(frame.meta["heads"]));
        const finalMeta = frames[frames.length - 1]?.meta;
        const pValues = finalMeta?.["pValues"] as number[];
        expect(heads.length).toBe(task.studies);
        expect(pValues.length).toBe(task.studies);
        pValues.forEach((p, i) => {
            expect(p).toBeCloseTo(tailOracle(heads[i] as number, task.flips), 12);
            expect(p).toBeGreaterThanOrEqual(0);
            expect(p).toBeLessThanOrEqual(1);
        });
        expect(finalMeta?.["minP"]).toBeCloseTo(Math.min(...pValues), 12);
        expect(finalMeta?.["minStudy"]).toBe(pValues.indexOf(Math.min(...pValues)));
        expect(finalMeta?.["corrected"]).toBeCloseTo(task.alpha / task.studies, 12);
        expect(finalMeta?.["rawSignificant"]).toBe(pValues.filter((p) => p <= task.alpha).length);
        expect(finalMeta?.["correctedSignificant"]).toBe(
            pValues.filter((p) => p <= task.alpha / task.studies).length,
        );
    });

    it("keeps the tail exact at its endpoints", () => {
        const frames = [...mod.run({ studies: 1, flips: 4, seed: 3 })];
        checkFrames(frames);
        const heads = Number(
            frames.find((frame) => typeof frame.meta["heads"] === "number")?.meta["heads"],
        );
        const p = (frames[frames.length - 1]?.meta["pValues"] as number[])[0] as number;
        expect(p).toBeCloseTo(tailOracle(heads, 4), 12);
    });

    it("is deterministic for a fixed seed", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
