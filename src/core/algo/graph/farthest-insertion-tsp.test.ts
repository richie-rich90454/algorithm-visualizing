/**
 * farthest-insertion-tsp.test.ts – Checks for the farthest insertion heuristic.
 */

import { describe, expect, it } from "vitest";
import module from "./farthest-insertion-tsp";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: Array<{ id: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

type Point = [number, number];

const POINTS: Point[] = [
    [0, 0],
    [4, 0],
    [4, 3],
    [0, 3],
    [2, 5],
    [-2, 2],
];

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

function lengthOf(points: Point[], tour: number[]): number {
    let total = 0;
    for (let i = 0; i < tour.length; i += 1) {
        const a = points[tour[i] as number] as Point;
        const b = points[tour[(i + 1) % tour.length] as number] as Point;
        total += Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
    return total;
}

/** Independent oracle: exact optimum by enumerating permutations that start at 0. */
function optimalLength(points: Point[]): number {
    const rest = points.map((_point, index) => index).filter((index) => index !== 0);
    let best = Number.POSITIVE_INFINITY;
    const permute = (order: number[], remaining: number[]): void => {
        if (remaining.length === 0) {
            best = Math.min(best, lengthOf(points, [0, ...order]));
            return;
        }
        for (let i = 0; i < remaining.length; i += 1) {
            const next = remaining[i] as number;
            permute(
                [...order, next],
                remaining.filter((_value, index) => index !== i),
            );
        }
    };
    permute([], rest);
    return best;
}

describe("Farthest Insertion TSP", () => {
    it("builds a permutation tour no shorter than the optimum", () => {
        const last = frames().at(-1) as Frame;
        const tour = last.meta.tour as number[];
        expect([...tour].sort((a, b) => a - b)).toEqual(POINTS.map((_point, index) => index));
        const independent = lengthOf(POINTS, tour);
        expect(last.meta.tourLength as number).toBeCloseTo(independent, 3);
        expect(independent).toBeGreaterThanOrEqual(optimalLength(POINTS) - 1e-9);
    });

    it("works on a second point set", () => {
        const points: Point[] = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
            [3, 3],
        ];
        const last = frames({ points }).at(-1) as Frame;
        const tour = last.meta.tour as number[];
        expect([...tour].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
        expect(last.meta.tourLength as number).toBeCloseTo(lengthOf(points, tour), 3);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("point");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
