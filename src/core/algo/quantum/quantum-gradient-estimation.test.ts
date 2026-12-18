/** quantum-gradient-estimation.test.ts - Closed-form Dirichlet oracle, peak accuracy, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, {
    derivative,
    estimateGradient,
    evaluatePolynomial,
    inverseQft,
} from "./quantum-gradient-estimation";
import type { VisualFrame } from "@/types";

/** Closed-form probability of frequency k for a linear phase with slope g. */
function dirichlet(g: number, k: number, size: number): number {
    const delta = g - k / size;
    const numerator = Math.sin(Math.PI * size * delta) ** 2;
    const denominator = size * size * Math.sin(Math.PI * delta) ** 2;
    if (Math.abs(denominator) < 1e-15) return 1;
    return numerator / denominator;
}

function checkFrames(frames: VisualFrame[], size: number, pseudocodeLength: number): void {
    expect(frames.length).toBeGreaterThan(3);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(size);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudocodeLength);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(
        Array.from({ length: pseudocodeLength }, (_, i) => i),
    );
}

describe("Quantum Gradient Estimation", () => {
    it("matches the closed-form Dirichlet distribution for linear phases", () => {
        for (const size of [4, 8, 16]) {
            for (const slope of [-0.4, -0.25, -0.1, 0, 0.1, 0.25, 0.4, 0.5]) {
                const result = estimateGradient([0, slope], size, 0);
                let total = 0;
                result.probabilities.forEach((probability, k) => {
                    expect(probability).toBeCloseTo(dirichlet(slope, k, size), 9);
                    total += probability;
                });
                expect(total).toBeCloseTo(1, 9);
            }
        }
    });

    it("peaks within one grid step of the true slope", () => {
        for (const size of [8, 16, 32]) {
            for (const slope of [-0.45, -0.2, 0.05, 0.3, 0.45]) {
                const result = estimateGradient([0, slope], size, 0);
                const gap = Math.abs(result.estimate - slope);
                expect(Math.min(gap, 1 - gap)).toBeLessThanOrEqual(1 / size + 1e-12);
                expect(result.trueGradient).toBeCloseTo(slope, 12);
            }
        }
    });

    it("evaluates polynomials and their derivatives", () => {
        const coefficients = [2, -3, 4];
        for (const x of [-2, -0.5, 0, 1, 3]) {
            expect(evaluatePolynomial(coefficients, x)).toBeCloseTo(2 - 3 * x + 4 * x * x, 12);
            expect(derivative(coefficients, x)).toBeCloseTo(-3 + 8 * x, 12);
        }
        const roundTrip = inverseQft(
            [
                { re: 1, im: 0 },
                { re: 0, im: 0 },
            ],
            2,
        );
        expect(roundTrip[0]!.re).toBeCloseTo(Math.SQRT1_2, 12);
        expect(roundTrip[1]!.re).toBeCloseTo(Math.SQRT1_2, 12);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as { size: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.size, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["done"]).toBe(true);
        expect(Number(final?.["error"])).toBeLessThanOrEqual(1 / input.size + 1e-12);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
