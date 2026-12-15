/**
 * stuart-maxwell-test.test.ts - McNemar reduction, independent inverse, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./stuart-maxwell-test";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(["grid", "matrix"]).toContain(frame.layout);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

/** Independent two-by-two formula: the Stuart-Maxwell statistic is McNemar's. */
function mcnemar(table: number[][]): number {
    const b = table[0]?.[1] ?? 0;
    const c = table[1]?.[0] ?? 0;
    return b + c === 0 ? 0 : ((b - c) * (b - c)) / (b + c);
}

/** Independent three-category quadratic form using an explicit cofactor inverse. */
function quadraticForm(table: number[][]): number {
    const row = [0, 1, 2].map((i) => (table[i] ?? []).reduce((sum, value) => sum + (value ?? 0), 0));
    const col = [0, 1, 2].map((j) =>
        [0, 1, 2].reduce((sum, i) => sum + (table[i]?.[j] ?? 0), 0),
    );
    const d = [row[0]! - col[0]!, row[1]! - col[1]!];
    const v00 = row[0]! + col[0]! - 2 * (table[0]?.[0] ?? 0);
    const v11 = row[1]! + col[1]! - 2 * (table[1]?.[1] ?? 0);
    const v01 = -((table[0]?.[1] ?? 0) + (table[1]?.[0] ?? 0));
    const det = v00 * v11 - v01 * v01;
    if (Math.abs(det) < 1e-12) {
        return 0;
    }
    const inv00 = v11 / det;
    const inv01 = -v01 / det;
    const inv11 = v00 / det;
    return d[0]! * inv00 * d[0]! + 2 * d[0]! * inv01 * d[1]! + d[1]! * inv11 * d[1]!;
}

describe("Stuart-Maxwell Test", () => {
    it("matches the McNemar statistic on a two-by-two table", () => {
        const table = [
            [10, 4],
            [1, 7],
        ];
        const frames = [...mod.run({ table })];
        checkFrames(frames);
        expect(Number(frames[frames.length - 1]?.meta["statistic"])).toBeCloseTo(mcnemar(table), 10);
    });

    it("matches an independent cofactor inverse on a three-by-three table", () => {
        const table = [
            [20, 5, 3],
            [8, 15, 4],
            [2, 6, 18],
        ];
        const frames = [...mod.run({ table })];
        checkFrames(frames);
        expect(Number(frames[frames.length - 1]?.meta["statistic"])).toBeCloseTo(
            quadraticForm(table),
            8,
        );
    });

    it("returns zero for a symmetric table", () => {
        const table = [
            [5, 2, 1],
            [2, 8, 3],
            [1, 3, 6],
        ];
        const frames = [...mod.run({ table })];
        checkFrames(frames);
        expect(Number(frames[frames.length - 1]?.meta["statistic"])).toBeCloseTo(0, 8);
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.meta["statistic"])).toEqual(
            b.map((frame) => frame.meta["statistic"]),
        );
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
