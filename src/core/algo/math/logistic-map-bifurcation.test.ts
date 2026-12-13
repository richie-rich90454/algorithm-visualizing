/**
 * logistic-map-bifurcation.test.ts – Analytic fixed points, period-2
 * stability, chaotic spread, frame shape, determinism, and termination.
 */
import { describe, expect, it } from "vitest";
import mod from "./logistic-map-bifurcation";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function attractorFor(r: number, extra: Record<string, number> = {}): number[] {
    const frames = collect({ rMin: r, rMax: r, samples: 1, iterations: 500, transient: 1000, x0: 0.3, ...extra });
    const withAttractor = [...frames].reverse().find((frame) => Array.isArray(frame.meta["attractor"]));
    return (withAttractor?.meta["attractor"] as number[]) ?? [];
}

describe("Logistic Map Bifurcation", () => {
    it("settles on the analytic fixed points", () => {
        for (const r of [2, 2.5, 2.8]) {
            const values = attractorFor(r);
            const expected = 1 - 1 / r;
            expect(values.length).toBe(1);
            expect(values[0] as number).toBeCloseTo(expected, 5);
        }
        expect(attractorFor(0.5)).toEqual([0]);
    });

    it("finds a stable 2-cycle just past the first period doubling", () => {
        const r = 3.2;
        const values = attractorFor(r);
        expect(values.length).toBe(2);
        for (const value of values) {
            const twice = r * (r * value * (1 - value)) * (1 - r * value * (1 - value));
            expect(Math.abs(twice - value)).toBeLessThan(1e-3);
        }
    });

    it("spreads over many values at r = 4", () => {
        expect(attractorFor(4).length).toBeGreaterThan(10);
    });

    it("yields well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
