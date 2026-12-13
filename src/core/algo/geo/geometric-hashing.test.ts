/** geometric-hashing.test.ts - Verifies recovery of a known similarity transform. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./geometric-hashing";

type Point = [number, number];

function similarity(points: Point[], scale: number, angle: number, tx: number, ty: number): Point[] {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return points.map(([x, y]) => [
        scale * (cos * x - sin * y) + tx,
        scale * (sin * x + cos * y) + ty,
    ]);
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

describe("Geometric Hashing", () => {
    it("recovers a known rotation, scale, and translation", () => {
        const model: Point[] = [
            [0, 0],
            [2, 0],
            [2, 1],
            [1, 2],
            [0, 1],
        ];
        const scale = 1.4;
        const angle = 0.6;
        const scene = [...similarity(model, scale, angle, 5, -2), [12, 9] as Point, [-4, 7] as Point];
        const fs = frames({ model, scene, binSize: 0.2, tolerance: 0.6 });
        shapes(fs);
        const final = fs[fs.length - 1];
        expect(final?.meta["matches"]).toBe(model.length);
        expect(Number(final?.meta["scale"])).toBeCloseTo(scale, 1);
        expect(Number(final?.meta["angleDegrees"])).toBeCloseTo((angle * 180) / Math.PI, 0);
    });

    it("rejects a scene that does not contain the model", () => {
        const model: Point[] = [
            [0, 0],
            [2, 0],
            [2, 1],
            [1, 2],
            [0, 1],
        ];
        const scene: Point[] = [
            [20, 20],
            [23, 21],
            [21, 24],
            [19, 23],
            [24, 25],
        ];
        const fs = frames({ model, scene, binSize: 0.2, tolerance: 0.4 });
        shapes(fs);
        expect(Number(fs[fs.length - 1]?.meta["matches"])).toBeLessThan(model.length);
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
