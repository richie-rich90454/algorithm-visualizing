/** spirograph-hypotrochoid.test.ts - Independent parametric evaluation, closure, and bounds. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./spirograph-hypotrochoid";

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y > 0) {
        [x, y] = [y, x % y];
    }
    return x || 1;
}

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

describe("Spirograph Hypotrochoid", () => {
    it("matches an independent parametric evaluation", () => {
        const outer = 6;
        const inner = 4;
        const offset = 3;
        const steps = 90;
        const period = 2 * Math.PI * (inner / gcd(outer, inner));
        const points = finalPoints({ outer, inner, offset, steps });
        points.forEach(([x, y], i) => {
            const theta = (period * i) / steps;
            const ratio = (outer - inner) / inner;
            expect(x).toBeCloseTo((outer - inner) * Math.cos(theta) + offset * Math.cos(ratio * theta), 9);
            expect(y).toBeCloseTo((outer - inner) * Math.sin(theta) - offset * Math.sin(ratio * theta), 9);
        });
    });

    it("closes after the period and stays bounded", () => {
        const outer = 5;
        const inner = 3;
        const offset = 5;
        const steps = 120;
        const period = 2 * Math.PI * (inner / gcd(outer, inner));
        const points = finalPoints({ outer, inner, offset, steps });
        const ratio = (outer - inner) / inner;
        const closingX = (outer - inner) * Math.cos(period) + offset * Math.cos(ratio * period);
        const closingY = (outer - inner) * Math.sin(period) - offset * Math.sin(ratio * period);
        expect(points[0]![0]).toBeCloseTo(closingX, 9);
        expect(points[0]![1]).toBeCloseTo(closingY, 9);
        for (const [x, y] of points) {
            expect(Math.hypot(x, y)).toBeLessThanOrEqual(outer - inner + offset + 1e-9);
        }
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
