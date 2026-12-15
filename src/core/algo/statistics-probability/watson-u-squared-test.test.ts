/**
 * watson-u-squared-test.test.ts - Independent formula oracle, rotation
 * invariance, frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./watson-u-squared-test";
import type { VisualFrame } from "@/types";

const TWO_PI = 2 * Math.PI;

/** Independent direct evaluation of Watson's U-squared. */
function oracle(angles: number[]): number {
    const n = angles.length;
    const u = angles
        .map((angle) => (((angle % TWO_PI) + TWO_PI) % TWO_PI) / TWO_PI)
        .sort((a, b) => a - b);
    let mean = 0;
    for (const value of u) mean += value;
    mean /= n;
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
        const gap = (u[i] ?? 0) - (2 * (i + 1) - 1) / (2 * n);
        sum += gap * gap;
    }
    return sum - n * (mean - 0.5) ** 2 + 1 / (12 * n);
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Watson's U-Squared Test", () => {
    it("matches the direct formula on several angle sets", () => {
        const cases: number[][] = [
            [0.1, 0.3, 0.5, 1.2, 1.5, 2.0, 5.8, 6.0],
            [0, 1, 2, 3, 4, 5, 6],
            [0.4, 0.5, 0.6, 3.0, 3.1, 3.2],
        ];
        for (const angles of cases) {
            const frames = [...mod.run({ angles })];
            checkFrames(frames);
            const final = frames[frames.length - 1];
            expect(Number(final?.meta["uSquared"])).toBeCloseTo(oracle(angles), 5);
        }
    });

    it("is invariant under rotating every angle", () => {
        const angles = [0.2, 0.9, 1.7, 2.4, 4.1, 5.3];
        const shifted = angles.map((angle) => angle + 1.234);
        const first = [...mod.run({ angles })];
        const second = [...mod.run({ angles: shifted })];
        expect(Number(first[first.length - 1]?.meta["uSquared"])).toBeCloseTo(
            Number(second[second.length - 1]?.meta["uSquared"]),
            5,
        );
    });

    it("keeps the p-value inside the unit interval", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const p = Number(frames[frames.length - 1]?.meta["pValue"]);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
