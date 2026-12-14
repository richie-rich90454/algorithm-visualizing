/**
 * arcsine-law.test.ts - Independent exhaustive enumeration oracle, frame
 * shape, coverage, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./arcsine-law";
import type { VisualFrame } from "@/types";

/** Independent recursive enumeration of every sign sequence. */
function oracleTally(n: number): number[] {
    const tally = new Array<number>(n + 1).fill(0);
    const walk = (step: number, position: number, positive: number): void => {
        if (step === n) {
            tally[positive] = (tally[positive] ?? 0) + 1;
            return;
        }
        const up = position + 1;
        walk(step + 1, up, positive + (up > 0 ? 1 : 0));
        const down = position - 1;
        walk(step + 1, down, positive + (down > 0 ? 1 : 0));
    };
    walk(0, 0, 0);
    return tally;
}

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

describe("Arcsine Law", () => {
    it("matches exhaustive enumeration of every path", () => {
        const n = 8;
        const frames = [...mod.run({ steps: n })];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const tally = final?.meta["tally"] as number[];
        expect(tally).toEqual(oracleTally(n));
        expect(tally.reduce((sum, value) => sum + value, 0)).toBe(2 ** n);
        const frequencies = final?.meta["frequencies"] as number[];
        frequencies.forEach((value, index) => {
            expect(value).toBeCloseTo((tally[index] ?? 0) / 2 ** n, 5);
        });
    });

    it("is U-shaped and matches the arcsine density formula", () => {
        const frames = [...mod.run({ steps: 10 })];
        const final = frames[frames.length - 1];
        const centers = final?.meta["centers"] as number[];
        const density = final?.meta["density"] as number[];
        density.forEach((value, index) => {
            const x = centers[index] ?? 0.5;
            expect(value).toBeCloseTo(1 / (Math.PI * Math.sqrt(x * (1 - x))), 5);
        });
        const middle = Math.floor(centers.length / 2);
        expect(density[0] ?? 0).toBeGreaterThan(density[middle] ?? 0);
        expect(density[density.length - 1] ?? 0).toBeGreaterThan(density[middle] ?? 0);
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
