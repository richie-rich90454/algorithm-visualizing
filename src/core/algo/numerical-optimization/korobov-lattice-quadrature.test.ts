/**
 * korobov-lattice-quadrature.test.ts - Independent point set, numerical integral, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod, {
    EXACT_INTEGRALS,
    evaluateIntegrand,
    korobovEstimate,
    korobovGeneratorVector,
    korobovPoints,
} from "./korobov-lattice-quadrature";
import type { VisualFrame } from "@/types";

/** Direct two-dimensional point formula, independent of the module's vector code. */
function pointsOracle(q: number, a: number): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    for (let k = 0; k < q; k += 1) {
        out.push([k / q, ((k * a) % q) / q]);
    }
    return out;
}

/** Midpoint-rule integral of exp(x + y) on the unit square. */
function midpointExpSum(cells: number): number {
    let total = 0;
    for (let i = 0; i < cells; i += 1) {
        for (let j = 0; j < cells; j += 1) {
            total += Math.exp((i + 0.5) / cells + (j + 0.5) / cells);
        }
    }
    return total / (cells * cells);
}

function checkFrames(frames: VisualFrame[], q: number): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(q);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            const x = Number(entity.metadata["x"]);
            const y = Number(entity.metadata["y"]);
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThan(1);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThan(1);
        }
    });
}

describe("Korobov lattice quadrature", () => {
    it("builds the generator vector and points from modular powers", () => {
        expect(korobovGeneratorVector(32, 13, 3)).toEqual([1, 13, 9]);
        const points = korobovPoints(32, 13, 2);
        const expected = pointsOracle(32, 13);
        expect(points.length).toBe(32);
        points.forEach((point, index) => {
            expect(point[0]).toBeCloseTo(expected[index]![0], 12);
            expect(point[1]).toBeCloseTo(expected[index]![1], 12);
        });
        expect(new Set(points.map((point) => point.join(","))).size).toBe(32);
    });

    it("matches an independent lattice sum and a numerical integral", () => {
        const q = 32;
        const a = 13;
        const independent =
            pointsOracle(q, a).reduce((sum, [x, y]) => sum + Math.exp(x + y), 0) / q;
        expect(korobovEstimate("exp-sum", q, a)).toBeCloseTo(independent, 12);
        const numerical = midpointExpSum(400);
        expect(numerical).toBeCloseTo(EXACT_INTEGRALS["exp-sum"], 4);
        expect(Math.abs(korobovEstimate("exp-sum", q, a) - numerical)).toBeLessThan(0.1);
    });

    it("approximates every named integrand", () => {
        for (const name of ["exp-sum", "product", "wave"] as const) {
            const estimate = korobovEstimate(name, 64, 13);
            expect(Number.isFinite(estimate)).toBe(true);
            expect(Math.abs(estimate - EXACT_INTEGRALS[name])).toBeLessThan(0.1);
        }
        expect(evaluateIntegrand("product", 0.5, 0.5)).toBeCloseTo(0.25, 12);
    });

    it("emits well-formed frames covering every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 32);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["estimate"])).toBeCloseTo(Number(final["sum"]) / 32, 10);
        expect(Number(final["error"])).toBeCloseTo(
            Math.abs(Number(final["estimate"]) - Number(final["exact"])),
            10,
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });
});
