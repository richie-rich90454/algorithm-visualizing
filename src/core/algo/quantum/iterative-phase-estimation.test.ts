/**
 * iterative-phase-estimation.test.ts - Binary-expansion oracle, exact
 * interference check, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./iterative-phase-estimation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], bits: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBe(bits + 1);
        expect(frame.entities[bits]?.type).toBe("bar");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const estimate = frame.meta["estimate"] as number[];
        expect(estimate.length).toBe(bits);
    });
}

/** Independent oracle: the bits are exactly the binary expansion. */
function oracle(numerator: number, bits: number): number[] {
    return String(numerator.toString(2)).padStart(bits, "0").slice(-bits).split("").map(Number);
}

describe("IterativePhaseEstimation", () => {
    it("recovers every phase bit from the binary expansion", () => {
        for (const [numerator, bits] of [
            [5, 4],
            [1, 3],
            [6, 3],
            [13, 4],
            [0, 3],
        ] as Array<[number, number]>) {
            const frames = [...mod.run({ phaseNumerator: numerator, bits })];
            checkFrames(frames, bits);
            const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
            expect(meta["estimate"]).toEqual(oracle(numerator, bits));
        }
    });

    it("sees a deterministic interference outcome at every step", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const codeLine = frame.codeLineNumber ?? -1;
            if (codeLine >= 4 && codeLine <= 6) {
                const p0 = Number(frame.meta["p0"]);
                expect(Math.min(Math.abs(p0), Math.abs(1 - p0))).toBeLessThan(1e-9);
            }
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
