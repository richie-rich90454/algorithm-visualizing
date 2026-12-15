/**
 * grasshopper-optimization.test.ts – Property-oracle test for the Grasshopper
 * Optimization Algorithm.
 *
 * The oracle re-implements the objective independently and checks the
 * documented properties: a monotone best target, feasibility, frame shape,
 * pseudocode coverage, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import grasshopper from "./grasshopper-optimization";

const SIZE = 30;

function objective(x: number): number {
    return (x - 8) * (x - 8) + 5 * Math.cos(x * 0.7) + 0.1 * x;
}

function frames(input: unknown = grasshopper.defaultInput) {
    return [...grasshopper.run(input)];
}

describe("Grasshopper Optimization Algorithm", () => {
    it("emits well-formed frames", () => {
        const all = frames();
        const lineCount = grasshopper.pseudocode?.length ?? 0;
        expect(all.length).toBeGreaterThan(0);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.meta).toBeTypeOf("object");
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (grasshopper.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates", () => {
        let count = 0;
        for (const _frame of grasshopper.run(grasshopper.defaultInput)) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("keeps the best target monotone and inside the domain", () => {
        const all = frames();
        const first = all[0];
        const last = all[all.length - 1];
        const initialPositions = (first?.meta["positions"] as number[]) ?? [];
        const initialBest = Math.min(...initialPositions.map(objective));
        const best = Number(last?.meta["best"]);
        const bestValue = Number(last?.meta["bestValue"]);
        expect(bestValue).toBeLessThanOrEqual(initialBest + 1e-9);
        expect(best).toBeGreaterThanOrEqual(0);
        expect(best).toBeLessThanOrEqual(SIZE - 1);
        expect(bestValue).toBeCloseTo(objective(best), 9);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
