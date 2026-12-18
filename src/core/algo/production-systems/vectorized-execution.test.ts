/**
 * vectorized-execution.test.ts - Scalar oracle for the vectorized pipeline.
 */

import { describe, expect, it } from "vitest";
import mod from "./vectorized-execution";
import type { VisualFrame } from "@/types";

const AMOUNTS = [80, 55, 90, 70, 10, 70, 45, 60, 10, 20, 30, 40];
const REGIONS = [0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1];
const THRESHOLD = 50;
const BATCH = 4;

/** Scalar row-at-a-time reference: filter then group. */
function scalarOracle(
    amounts: number[],
    regions: number[],
    threshold: number,
): Record<string, number> {
    const groups: Record<string, number> = {};
    for (let i = 0; i < Math.min(amounts.length, regions.length); i += 1) {
        if (amounts[i]! >= threshold) {
            const key = String(regions[i]!);
            groups[key] = (groups[key] ?? 0) + amounts[i]!;
        }
    }
    return groups;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(20);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("VectorizedExecution", () => {
    it("matches the scalar filter and group-by", () => {
        const frames = [...mod.run({ amounts: AMOUNTS, regions: REGIONS, threshold: THRESHOLD })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(final.meta["aggregate"]).toEqual(scalarOracle(AMOUNTS, REGIONS, THRESHOLD));

        // Each batch's mask and gathered values match the scalar predicate.
        const maskFrames = frames.filter((frame) => frame.meta["stage"] === "mask");
        const gatherFrames = frames.filter((frame) => frame.meta["stage"] === "gather");
        expect(maskFrames.length).toBe(Math.ceil(AMOUNTS.length / BATCH));
        maskFrames.forEach((frame, batch) => {
            const slice = AMOUNTS.slice(batch * BATCH, batch * BATCH + BATCH);
            const expected = slice.map((amount) => (amount >= THRESHOLD ? 1 : 0));
            expect(frame.meta["mask"]).toEqual(expected);
        });
        gatherFrames.forEach((frame, batch) => {
            const slice = AMOUNTS.slice(batch * BATCH, batch * BATCH + BATCH);
            expect(frame.meta["gathered"]).toEqual(slice.filter((amount) => amount >= THRESHOLD));
        });
    });

    it("takes the fast path exactly when the mask is uniform", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames.filter((f) => f.meta["stage"] === "fast")) {
            const maskFrame = frames.find(
                (f) => f.meta["stage"] === "mask" && f.meta["batch"] === frame.meta["batch"],
            )!;
            const mask = maskFrame.meta["mask"] as number[];
            const selected = mask.reduce((sum, bit) => sum + bit, 0);
            const expected =
                selected === 0 ? "all-false" : selected === mask.length ? "all-true" : "mixed";
            expect(frame.meta["fastPath"]).toBe(expected);
        }
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
        const covered = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(covered.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
