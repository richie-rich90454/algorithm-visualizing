/** superellipse-lame-curve.test.ts - Independent implicit-equation and ellipse checks. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./superellipse-lame-curve";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function finalPoints(input: unknown): Array<[number, number]> {
    const fs = frames(input);
    const flat = fs[fs.length - 1]!.meta["points"] as number[];
    const points: Array<[number, number]> = [];
    for (let i = 0; i < flat.length; i += 2) points.push([flat[i]!, flat[i + 1]!]);
    return points;
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber!).toBeLessThan(pc.length);
        if (i > 1) expect(f.entities.length).toBeGreaterThan(0);
        for (const e of f.entities) {
            expect(Number.isFinite(e.x)).toBe(true);
            expect(Number.isFinite(e.y)).toBe(true);
        }
    });
    const used = new Set(fs.map((f) => f.codeLineNumber));
    pc.forEach((_, index) => expect(used.has(index)).toBe(true));
}

describe("Superellipse", () => {
    it("satisfies the implicit equation for several exponents", () => {
        for (const exponent of [0.75, 1, 2, 4, 8]) {
            const a = 1.5;
            const b = 0.8;
            const points = finalPoints({ a, b, exponent, steps: 40 });
            for (const [x, y] of points) {
                const value = Math.pow(Math.abs(x) / a, exponent) + Math.pow(Math.abs(y) / b, exponent);
                expect(value).toBeCloseTo(1, 10);
            }
        }
    });

    it("reduces to an ellipse when the exponent is 2", () => {
        const a = 2;
        const b = 1;
        const steps = 32;
        const points = finalPoints({ a, b, exponent: 2, steps });
        points.forEach(([x, y], i) => {
            const t = (2 * Math.PI * i) / steps;
            expect(x).toBeCloseTo(a * Math.cos(t), 10);
            expect(y).toBeCloseTo(b * Math.sin(t), 10);
        });
    });

    it("hits the axis extremes", () => {
        const points = finalPoints(mod.defaultInput);
        expect(points[0]![0]).toBeCloseTo(1, 10);
        expect(points[0]![1]).toBeCloseTo(0, 10);
        expect(points[8]![0]).toBeCloseTo(0, 6);
        expect(points[8]![1]).toBeCloseTo(1, 10);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        shapes(frames(mod.defaultInput));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
    });
});
