/**
 * aesa-metric-index.test.ts – Brute-force oracle and invariant tests for AESA.
 */

import { describe, expect, it } from "vitest";
import aesa, { aesaNearest } from "./aesa-metric-index";

const POINTS = [
    [0, 0],
    [10, 0],
    [4, 3],
    [12, 8],
    [1, 9],
];
const QUERY = [6, 2];

function euclid(a: number[], b: number[]): number {
    return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
}

describe("AESA Metric Index", () => {
    it("agrees with a brute-force nearest-neighbor oracle", () => {
        const result = aesaNearest(POINTS, QUERY);
        let bestIndex = -1;
        let bestDistance = Infinity;
        POINTS.forEach((point, index) => {
            const d = euclid(point, QUERY);
            if (d < bestDistance) {
                bestDistance = d;
                bestIndex = index;
            }
        });
        expect(result.bestIndex).toBe(bestIndex);
        expect(result.bestDistance).toBeCloseTo(bestDistance, 10);
    });

    it("keeps every lower bound admissible and every elimination justified", () => {
        const result = aesaNearest(POINTS, QUERY);
        POINTS.forEach((point, index) => {
            const truth = euclid(point, QUERY);
            expect(result.lowerBounds[index]!).toBeLessThanOrEqual(truth + 1e-9);
            if (result.eliminated.includes(index)) {
                expect(result.lowerBounds[index]!).toBeGreaterThanOrEqual(result.bestDistance - 1e-9);
            }
        });
    });

    it("builds a symmetric zero-diagonal distance matrix", () => {
        const result = aesaNearest(POINTS, QUERY);
        const n = POINTS.length;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                expect(result.distanceMatrix[i]![j]).toBeCloseTo(result.distanceMatrix[j]![i]!, 12);
            }
            expect(result.distanceMatrix[i]![i]).toBeCloseTo(0, 12);
        }
    });

    it("yields well-formed frames and terminates", () => {
        const generator = aesa.run(aesa.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(frames);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(aesa.pseudocode?.length ?? 0);
            expect(frame.meta.lowerBounds).toBeDefined();
            expect(frame.meta.distanceMatrix).toBeDefined();
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("is deterministic for the same input", () => {
        const first = [...aesa.run(aesa.defaultInput)];
        const second = [...aesa.run(aesa.defaultInput)];
        expect(second).toEqual(first);
    });
});
