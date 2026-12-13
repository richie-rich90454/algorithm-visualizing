/** coherent-point-drift.test.ts - Recovers a known rigid transform. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./coherent-point-drift";

type Point = [number, number];

function transform(points: Point[], angle: number, t: Point): Point[] {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return points.map(([x, y]) => [cos * x - sin * y + t[0], sin * x + cos * y + t[1]]);
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "node")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Coherent Point Drift", () => {
    it("recovers a known rotation and translation with noise and outliers", () => {
        const model: Point[] = [
            [0, 0],
            [1, 0],
            [2, 0],
            [0, 1],
            [0, 2],
            [1, 1],
            [2, 1],
            [1, 2],
        ];
        const angle = 0.5;
        const t: Point = [3, 1];
        const scene: Point[] = [
            ...transform(model, angle, t).map(([x, y], i) => [
                x + ((i % 3) - 1) * 0.03,
                y + ((i % 2) - 0.5) * 0.04,
            ] as Point),
            [0, 5],
            [6, -1],
        ];
        const fs = frames({ model, scene, outlierWeight: 0.1, iterations: 24 });
        shapes(fs);
        const final = fs[fs.length - 1];
        expect(Number(final?.meta["angleDegrees"])).toBeCloseTo((angle * 180) / Math.PI, 0);
        expect(Number(final?.meta["tx"])).toBeCloseTo(t[0], 0);
        expect(Number(final?.meta["ty"])).toBeCloseTo(t[1], 0);
    });

    it("reduces the reported residual over the iterations", () => {
        const fs = frames(mod.defaultInput);
        const residuals = fs
            .filter((f) => (f.codeLineNumber ?? 0) === 6 && f.meta["residual"] !== undefined)
            .map((f) => Number(f.meta["residual"]));
        expect(residuals.length).toBeGreaterThan(1);
        expect(residuals[residuals.length - 1] ?? 0).toBeLessThan(residuals[0] ?? Infinity);
    });

    it("covers every pseudocode line on the default input", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber ?? 0));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
