/** sparse-grid-quadrature.test.ts - Independent Smolyak expansion, exactness, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./sparse-grid-quadrature";
import type { VisualFrame } from "@/types";

type FunctionName = "constant" | "bilinear" | "x2y2";

function evaluate(name: FunctionName, x: number, y: number): number {
    if (name === "constant") return 1;
    if (name === "bilinear") return x * y;
    return x * x * y * y;
}

function trapezoid(level: number): { xs: number[]; ws: number[] } {
    if (level <= 1) return { xs: [0], ws: [2] };
    const count = 2 ** (level - 1) + 1;
    const h = 2 / (count - 1);
    const xs = Array.from({ length: count }, (_, i) => -1 + i * h);
    const ws = xs.map((_, i) => (i === 0 || i === count - 1 ? h / 2 : h));
    return { xs, ws };
}

/** Direct Smolyak sum without coalescing, as the independent oracle. */
function reference(
    level: number,
    fn: FunctionName,
): { estimate: number; nodes: number; totalWeight: number } {
    const q = level + 1;
    const weights = new Map<string, number>();
    for (let i1 = 1; i1 <= q; i1 += 1) {
        for (let i2 = 1; i2 <= q; i2 += 1) {
            const sum = i1 + i2;
            if (sum < q - 1 || sum > q) continue;
            const coefficient = (q - sum) % 2 === 0 ? 1 : -1;
            const rule1 = trapezoid(i1);
            const rule2 = trapezoid(i2);
            for (let a = 0; a < rule1.xs.length; a += 1) {
                for (let b = 0; b < rule2.xs.length; b += 1) {
                    const key = `${rule1.xs[a]},${rule2.xs[b]}`;
                    const weight = coefficient * (rule1.ws[a] ?? 0) * (rule2.ws[b] ?? 0);
                    weights.set(key, (weights.get(key) ?? 0) + weight);
                }
            }
        }
    }
    let estimate = 0;
    let totalWeight = 0;
    for (const [key, weight] of weights) {
        const [x, y] = key.split(",").map(Number) as [number, number];
        estimate += weight * evaluate(fn, x, y);
        totalWeight += weight;
    }
    return { estimate, nodes: weights.size, totalWeight };
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * 6);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(rows * 6);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("sparse-grid-quadrature", () => {
    it("matches an independent Smolyak expansion", () => {
        for (const level of [1, 2, 3, 4]) {
            for (const fn of ["constant", "bilinear", "x2y2"] as FunctionName[]) {
                const frames = [...mod.run({ level, fn })];
                const expected = reference(level, fn);
                checkFrames(frames, Number(frames[0]!.meta["rows"]));
                const final = frames[frames.length - 1]!;
                expect(Number(final.meta["nodeCount"])).toBe(expected.nodes);
                expect(Number(final.meta["totalWeight"])).toBeCloseTo(expected.totalWeight, 12);
                expect(Number(final.meta["estimate"])).toBeCloseTo(expected.estimate, 12);
            }
        }
    });

    it("integrates constants exactly and the bilinear function to zero", () => {
        const constant = [...mod.run({ level: 3, fn: "constant" })].pop()!;
        expect(Number(constant.meta["estimate"])).toBeCloseTo(4, 12);
        const bilinear = [...mod.run({ level: 3, fn: "bilinear" })].pop()!;
        expect(Number(bilinear.meta["estimate"])).toBeCloseTo(0, 12);
    });

    it("references every pseudocode line across the default run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
