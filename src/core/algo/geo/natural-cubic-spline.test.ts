import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./natural-cubic-spline";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

type Point = [number, number];

describe("NaturalCubicSpline", () => {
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

    it("interpolates every knot", () => {
        const knots = (mod.defaultInput as { points: Point[] }).points;
        const final = collect(mod.defaultInput).at(-1);
        const curve = final?.meta.curve as Point[];
        expect(curve.length).toBeGreaterThan(0);
        for (const [x, y] of knots) {
            const hit = curve.find((point) => Math.abs(point[0] - x) < 1e-9);
            expect(hit).toBeDefined();
            expect(hit?.[1]).toBeCloseTo(y, 9);
        }
    });

    it("reproduces a straight line exactly", () => {
        const points: Point[] = [
            [0, 1],
            [1, 3],
            [2, 5],
            [3, 7],
        ];
        const final = collect({ points }).at(-1);
        const curve = final?.meta.curve as Point[];
        const second = final?.meta.secondDerivatives as number[];
        for (const value of second) expect(value).toBeCloseTo(0, 12);
        for (const [x, y] of curve) expect(y).toBeCloseTo(2 * x + 1, 9);
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(5000);
    });
});
