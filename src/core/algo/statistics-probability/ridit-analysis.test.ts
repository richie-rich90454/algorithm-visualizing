/**
 * ridit-analysis.test.ts - Independent midpoint oracle, frame shape,
 * reference-mean property, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./ridit-analysis";
import type { VisualFrame } from "@/types";

/** Independent ridit midpoints and group means from raw counts. */
function oracle(reference: number[], groups: number[][]) {
    const total = reference.reduce((sum, value) => sum + value, 0);
    const midpoints = reference.map((_count, k) => {
        let before = 0;
        for (let i = 0; i < k; i += 1) before += reference[i] ?? 0;
        return (before + 0.5 * (reference[k] ?? 0)) / total;
    });
    const means = groups.map((group) => {
        const n = group.reduce((sum, value) => sum + value, 0);
        const weighted = group.reduce((sum, count, k) => sum + count * (midpoints[k] ?? 0), 0);
        return weighted / n;
    });
    return { midpoints, means };
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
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

describe("Ridit Analysis", () => {
    it("matches independent midpoints and group means", () => {
        const reference = [10, 20, 40, 20, 10];
        const groups = [
            [15, 25, 30, 20, 10],
            [5, 15, 45, 25, 10],
        ];
        const frames = [...mod.run({ reference, groups })];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const expected = oracle(reference, groups);
        const ridits = final?.meta["ridits"] as number[];
        const means = final?.meta["means"] as number[];
        expected.midpoints.forEach((value, index) => {
            expect(ridits[index]).toBeCloseTo(value, 6);
        });
        expected.means.forEach((value, index) => {
            expect(means[index]).toBeCloseTo(value, 6);
        });
    });

    it("places the reference distribution at a mean ridit of one half", () => {
        const reference = [10, 20, 40, 20, 10];
        const frames = [...mod.run({ reference, groups: [reference] })];
        const final = frames[frames.length - 1];
        expect((final?.meta["means"] as number[])[0]).toBeCloseTo(0.5, 10);
    });

    it("keeps ridits ordered inside the unit interval", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const ridits = frames[frames.length - 1]?.meta["ridits"] as number[];
        expect(ridits[0]).toBeGreaterThan(0);
        expect(ridits[ridits.length - 1]).toBeLessThan(1);
        for (let i = 1; i < ridits.length; i += 1) {
            expect(ridits[i] ?? 0).toBeGreaterThan(ridits[i - 1] ?? 0);
        }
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
