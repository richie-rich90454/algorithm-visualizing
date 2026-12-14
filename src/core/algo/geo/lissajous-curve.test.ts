/** lissajous-curve.test.ts - Independent harmonic evaluation, bounds, and closure. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./lissajous-curve";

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

describe("Lissajous Curve", () => {
    it("matches an independent harmonic evaluation", () => {
        const freqX = 3;
        const freqY = 2;
        const amplitude = 1.5;
        const phase = Math.PI / 3;
        const steps = 60;
        const points = finalPoints({ freqX, freqY, amplitude, phase, steps });
        points.forEach(([x, y], i) => {
            const t = (2 * Math.PI * i) / steps;
            expect(x).toBeCloseTo(amplitude * Math.sin(freqX * t + phase), 10);
            expect(y).toBeCloseTo(amplitude * Math.sin(freqY * t), 10);
        });
    });

    it("stays inside the amplitude square", () => {
        const amplitude = 2;
        for (const [x, y] of finalPoints({ amplitude, steps: 50 })) {
            expect(Math.abs(x)).toBeLessThanOrEqual(amplitude + 1e-9);
            expect(Math.abs(y)).toBeLessThanOrEqual(amplitude + 1e-9);
        }
    });

    it("closes for integer frequencies", () => {
        const amplitude = 1;
        const phase = Math.PI / 2;
        const points = finalPoints({ freqX: 3, freqY: 2, amplitude, phase, steps: 72 });
        const first = points[0]!;
        const atPeriodX = amplitude * Math.sin(3 * 2 * Math.PI + phase);
        const atPeriodY = amplitude * Math.sin(2 * 2 * Math.PI);
        expect(first[0]).toBeCloseTo(atPeriodX, 10);
        expect(first[1]).toBeCloseTo(atPeriodY, 10);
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
