import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./thermal-erosion";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function total(grid: number[][]): number {
    return grid.reduce((sum, row) => sum + row.reduce((s, v) => s + v, 0), 0);
}

function peak(grid: number[][]): number {
    return grid.reduce((best, row) => Math.max(best, ...row), -Infinity);
}

describe("ThermalErosion", () => {
    it("yields well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const seen = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("conserves mass, never raises the peak, and stays non-negative", () => {
        const initial = (mod.defaultInput as { heights: number[][] }).heights;
        const final = collect(mod.defaultInput).at(-1);
        const heights = final?.meta.heights as number[][];
        expect(total(heights)).toBeCloseTo(total(initial), 6);
        expect(peak(heights)).toBeLessThanOrEqual(peak(initial) + 1e-9);
        for (const row of heights) {
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(-1e-9);
            }
        }
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(5000);
    });
});
