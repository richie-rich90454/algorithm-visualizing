/** polygon-moment-of-inertia.test.ts - Analytic rectangle and triangle checks. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./polygon-moment-of-inertia";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function final(input: unknown): VisualFrame {
    const fs = frames(input);
    return fs[fs.length - 1] as VisualFrame;
}

function num(frame: VisualFrame, key: string): number {
    return Number(frame.meta[key]);
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        expect(f.meta).toBeDefined();
        seen.add(f.codeLineNumber ?? 0);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Polygon Moment of Inertia", () => {
    it("matches the closed form for a rectangle about its centroid", () => {
        const w = 4;
        const h = 2;
        const rectangle: [number, number][] = [
            [-w / 2, -h / 2],
            [w / 2, -h / 2],
            [w / 2, h / 2],
            [-w / 2, h / 2],
        ];
        const fs = frames({ polygon: rectangle });
        shapes(fs);
        const f = final({ polygon: rectangle });
        expect(num(f, "area")).toBeCloseTo(w * h, 6);
        expect(num(f, "ixx")).toBeCloseTo((w * h * h * h) / 12, 6);
        expect(num(f, "iyy")).toBeCloseTo((h * w * w * w) / 12, 6);
        expect(num(f, "ixy")).toBeCloseTo(0, 6);
        expect(num(f, "major")).toBeCloseTo((h * w * w * w) / 12, 6);
        expect(num(f, "minor")).toBeCloseTo((w * h * h * h) / 12, 6);
    });

    it("matches the closed form for a right triangle", () => {
        const a = 3;
        const b = 4;
        const triangle: [number, number][] = [
            [0, 0],
            [a, 0],
            [0, b],
        ];
        const f = final({ polygon: triangle });
        expect(num(f, "area")).toBeCloseTo((a * b) / 2, 6);
        expect(num(f, "ixx")).toBeCloseTo((a * b * b * b) / 36, 6);
        expect(num(f, "iyy")).toBeCloseTo((b * a * a * a) / 36, 6);
        expect(num(f, "ixy")).toBeCloseTo(-(a * a * b * b) / 72, 6);
    });

    it("keeps the trace and determinant invariant under the principal rotation", () => {
        const f = final(mod.defaultInput);
        const ixx = num(f, "ixx");
        const iyy = num(f, "iyy");
        const ixy = num(f, "ixy");
        const major = num(f, "major");
        const minor = num(f, "minor");
        expect(major + minor).toBeCloseTo(ixx + iyy, 6);
        const determinant = ixx * iyy - ixy * ixy;
        expect(Math.abs(major * minor - determinant) / Math.abs(determinant)).toBeLessThan(1e-12);
        expect(major).toBeGreaterThanOrEqual(minor);
    });

    it("is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.length).toBe(second.length);
        first.forEach((f, i) => {
            expect(f.description).toBe(second[i]?.description);
            expect(f.codeLineNumber).toBe(second[i]?.codeLineNumber);
        });
    });

    it("terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
    });
});
