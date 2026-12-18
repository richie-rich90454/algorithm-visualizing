/**
 * or-opt-tsp.test.ts – Brute-force optimum, tour validity, local optimality,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./or-opt-tsp";

const CITIES = ["A", "B", "C", "D", "E", "F"];
const DISTANCES: number[][] = [
    [0, 2, 5, 3, 7, 4],
    [2, 0, 3, 4, 5, 6],
    [5, 3, 0, 3, 2, 5],
    [3, 4, 3, 0, 4, 2],
    [7, 5, 2, 4, 0, 4],
    [4, 6, 5, 2, 4, 0],
];

function length(tour: number[]): number {
    let total = 0;
    for (let i = 0; i < tour.length; i += 1) {
        total += DISTANCES[tour[i] as number]?.[tour[(i + 1) % tour.length] as number] ?? 0;
    }
    return total;
}

function bruteForceOptimal(): number {
    const rest = [1, 2, 3, 4, 5];
    let best = Number.POSITIVE_INFINITY;
    const permute = (prefix: number[], remaining: number[]): void => {
        if (remaining.length === 0) {
            best = Math.min(best, length([0, ...prefix]));
            return;
        }
        for (let i = 0; i < remaining.length; i += 1) {
            permute(
                [...prefix, remaining[i] as number],
                remaining.filter((_, index) => index !== i),
            );
        }
    };
    permute([], rest);
    return best;
}

function nearestNeighbor(): number[] {
    const tour = [0];
    const left = new Set([1, 2, 3, 4, 5]);
    while (left.size > 0) {
        const last = tour[tour.length - 1] as number;
        let best = -1;
        for (const v of left) {
            if (best === -1 || (DISTANCES[last]?.[v] ?? 0) < (DISTANCES[last]?.[best] ?? 0))
                best = v;
        }
        tour.push(best);
        left.delete(best);
    }
    return tour;
}

/** Independent check that no Or-opt relocation of length 1..3 improves the tour. */
function hasImprovingRelocation(tour: number[]): boolean {
    const n = tour.length;
    const current = length(tour);
    for (let size = 1; size <= Math.min(3, n - 1); size += 1) {
        for (let start = 0; start < n; start += 1) {
            const segment: number[] = [];
            const removed = new Set<number>();
            for (let k = 0; k < size; k += 1) {
                const index = (start + k) % n;
                segment.push(tour[index] as number);
                removed.add(index);
            }
            const rest = tour.filter((_, index) => !removed.has(index));
            for (let gap = 0; gap < rest.length; gap += 1) {
                for (const reversed of [false, true]) {
                    const insert = reversed ? [...segment].reverse() : segment;
                    const candidate = [
                        ...rest.slice(0, gap + 1),
                        ...insert,
                        ...rest.slice(gap + 1),
                    ];
                    if (length(candidate) < current - 1e-9) return true;
                }
            }
        }
    }
    return false;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function finalTour(frames: Frames): number[] {
    const names = String(frames.at(-1)?.meta.tour ?? "")
        .split("→")
        .filter(Boolean);
    return names.map((name) => CITIES.indexOf(name));
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("graph");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities).toHaveLength(6);
        expect(frame.edges).toHaveLength(15);
    });
}

describe("OrOptTSP", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
    });

    it("keeps the tour a permutation and never increases its length", () => {
        const frames = collect(mod.defaultInput);
        const tour = finalTour(frames);
        expect([...tour].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
        const finalLength = length(tour);
        expect(finalLength).toBeCloseTo(frames.at(-1)?.meta.length as number, 6);
    });

    it("is at least as good as nearest neighbor and no worse than the optimum", () => {
        const frames = collect(mod.defaultInput);
        const finalLength = length(finalTour(frames));
        expect(finalLength).toBeLessThanOrEqual(length(nearestNeighbor()));
        expect(finalLength).toBeGreaterThanOrEqual(bruteForceOptimal());
    });

    it("stops at an Or-opt local optimum", () => {
        const frames = collect(mod.defaultInput);
        expect(hasImprovingRelocation(finalTour(frames))).toBe(false);
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.at(-1)?.meta.tour).toBe(second.at(-1)?.meta.tour);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7,
        ]);
    });
});
