/**
 * population-annealing.test.ts – Property-oracle test for Population
 * Annealing.
 *
 * The oracle re-implements the energy independently and checks that the best
 * energy never increases, that the reported best is feasible and consistent,
 * plus frame shape, pseudocode coverage, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import annealing from "./population-annealing";

const SIZE = 30;

function energy(x: number): number {
    return ((x - 13) * (x - 13)) / 2 + 8 * Math.sin(x * 0.5) + 0.3 * x;
}

function frames(input: unknown = annealing.defaultInput) {
    return [...annealing.run(input)];
}

describe("Population Annealing", () => {
    it("emits well-formed frames", () => {
        const all = frames();
        const lineCount = annealing.pseudocode?.length ?? 0;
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
        for (let line = 0; line < (annealing.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates", () => {
        let count = 0;
        for (const _frame of annealing.run(annealing.defaultInput)) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("never worsens the best energy and keeps the best feasible", () => {
        const all = frames();
        const first = all[0];
        const last = all[all.length - 1];
        const initialBest = Number(first?.meta["bestEnergy"]);
        const finalBest = Number(last?.meta["bestEnergy"]);
        const best = Number(last?.meta["best"]);
        expect(finalBest).toBeLessThanOrEqual(initialBest + 1e-9);
        expect(best).toBeGreaterThanOrEqual(0);
        expect(best).toBeLessThanOrEqual(SIZE - 1);
        expect(finalBest).toBeCloseTo(energy(best), 9);
    });

    it("increases the inverse temperature monotonically across frames", () => {
        const betas = frames()
            .filter((frame) => frame.codeLineNumber === 1)
            .map((frame) => Number(frame.meta["beta"]));
        for (let index = 1; index < betas.length; index += 1) {
            expect(betas[index] ?? 0).toBeGreaterThan(betas[index - 1] ?? 0);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
