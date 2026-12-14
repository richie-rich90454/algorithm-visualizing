/** lemniscate-of-bernoulli.test.ts - Independent implicit equation, extremes, and symmetry. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./lemniscate-of-bernoulli";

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

describe("Lemniscate of Bernoulli", () => {
    it("satisfies (x²+y²)² = a²(x²-y²)", () => {
        for (const a of [0.5, 1, 2.5]) {
            for (const [x, y] of finalPoints({ scale: a, steps: 48 })) {
                const lhs = (x * x + y * y) * (x * x + y * y);
                const rhs = a * a * (x * x - y * y);
                expect(lhs).toBeCloseTo(rhs, 9);
            }
        }
    });

    it("reaches the tips and the origin", () => {
        const a = 1;
        const steps = 64;
        const points = finalPoints({ scale: a, steps });
        expect(points[0]![0]).toBeCloseTo(a, 10);
        expect(points[0]![1]).toBeCloseTo(0, 10);
        expect(points[steps / 2]![0]).toBeCloseTo(-a, 10);
        expect(points[steps / 2]![1]).toBeCloseTo(0, 10);
        expect(points[steps / 4]![0]).toBeCloseTo(0, 10);
        expect(points[steps / 4]![1]).toBeCloseTo(0, 10);
    });

    it("is symmetric about the horizontal axis", () => {
        const steps = 64;
        const points = finalPoints({ scale: 1, steps });
        for (let i = 1; i < steps; i += 1) {
            expect(points[i]![0]).toBeCloseTo(points[steps - i]![0], 10);
            expect(points[i]![1]).toBeCloseTo(-points[steps - i]![1], 10);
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
