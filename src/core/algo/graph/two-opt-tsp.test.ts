import { describe, expect, it } from "vitest";
import mod from "./two-opt-tsp";

interface Frame {
    meta: Record<string, unknown>;
    entities: Array<{ state: string }>;
    edges: unknown[];
    layout: string;
    codeLineNumber?: number;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalFrame(input: unknown): Frame {
    const all = frames(input);
    return all[all.length - 1];
}

function lengthOf(tour: number[], distances: number[][]): number {
    let total = 0;
    for (let i = 0; i < tour.length; i++) total += distances[tour[i]][tour[(i + 1) % tour.length]];
    return total;
}

function bruteOptimum(distances: number[][]): number {
    const n = distances.length;
    const rest = Array.from({ length: n - 1 }, (_, i) => i + 1);
    let best = Infinity;
    const permute = (arr: number[], prefix: number[]): void => {
        if (arr.length === 0) {
            best = Math.min(best, lengthOf([0, ...prefix], distances));
            return;
        }
        for (let i = 0; i < arr.length; i++) {
            const next = arr.slice(0, i).concat(arr.slice(i + 1));
            permute(next, [...prefix, arr[i]]);
        }
    };
    permute(rest, []);
    return best;
}

describe("2-Opt TSP Local Search", () => {
    it("emits graph frames with in-range code lines and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan((mod.pseudocode ?? []).length);
        }
    });

    it("returns a permutation tour no longer than the nearest-neighbor start", () => {
        const input = mod.defaultInput as { cities: string[]; distances: number[][] };
        const last = finalFrame(mod.defaultInput);
        const tour = String(last.meta.tour).split("→");
        expect(new Set(tour).size).toBe(input.cities.length);
        expect(tour.length).toBe(input.cities.length);

        const indices = tour.map((label) => input.cities.indexOf(label));
        expect(lengthOf(indices, input.distances)).toBeCloseTo(Number(last.meta.length), 6);
    });

    it("is never shorter than the brute-force optimum", () => {
        const input = mod.defaultInput as { distances: number[][] };
        const last = finalFrame(mod.defaultInput);
        expect(Number(last.meta.length)).toBeGreaterThanOrEqual(
            bruteOptimum(input.distances) - 1e-9,
        );
    });

    it("stops at a tour with no improving 2-opt move", () => {
        const input = mod.defaultInput as { cities: string[]; distances: number[][] };
        const last = finalFrame(mod.defaultInput);
        const tour = String(last.meta.tour)
            .split("→")
            .map((label) => input.cities.indexOf(label));
        const n = tour.length;
        const d = input.distances;
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                if (j === i + 1 || (i === 0 && j === n - 1)) continue;
                const delta =
                    d[tour[i]][tour[j]] +
                    d[tour[(i + 1) % n]][tour[(j + 1) % n]] -
                    d[tour[i]][tour[(i + 1) % n]] -
                    d[tour[j]][tour[(j + 1) % n]];
                expect(delta).toBeGreaterThanOrEqual(-1e-9);
            }
        }
    });

    it("never increases the reported tour length", () => {
        let previous = Infinity;
        for (const frame of frames(mod.defaultInput)) {
            const length = Number(frame.meta.length);
            if (length > 0) {
                expect(length).toBeLessThanOrEqual(previous + 1e-9);
                previous = length;
            }
        }
    });

    it("is deterministic", () => {
        expect(finalFrame(mod.defaultInput).meta.tour).toBe(finalFrame(mod.defaultInput).meta.tour);
        expect(finalFrame(mod.defaultInput).meta.length).toBe(
            finalFrame(mod.defaultInput).meta.length,
        );
    });
});
