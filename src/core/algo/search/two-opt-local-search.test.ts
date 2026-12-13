/**
 * two-opt-local-search.test.ts - Correctness and frame-contract tests.
 *
 * The oracle does not repeat the search. It checks properties that any
 * correct 2-opt result must satisfy: a valid permutation tour, a length that
 * matches the tour, and the absence of any improving 2-opt reversal.
 */

import { describe, expect, it } from "vitest";
import twoOptLocalSearch from "./two-opt-local-search";

function collect(input: unknown) {
    return [...twoOptLocalSearch.run(input)];
}

function distance(points: [number, number][], u: number, v: number): number {
    const du = (points[u]?.[0] ?? 0) - (points[v]?.[0] ?? 0);
    const dv = (points[u]?.[1] ?? 0) - (points[v]?.[1] ?? 0);
    return Math.hypot(du, dv);
}

function tourLength(points: [number, number][], tour: number[]): number {
    let total = 0;
    for (let i = 0; i < tour.length; i += 1) {
        total += distance(points, tour[i] as number, tour[(i + 1) % tour.length] as number);
    }
    return total;
}

/** True when some 2-opt reversal would shorten the tour. */
function hasImprovingMove(points: [number, number][], tour: number[]): boolean {
    const n = tour.length;
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 2; j < n; j += 1) {
            if (i === 0 && j === n - 1) continue;
            const a = tour[i] as number;
            const b = tour[(i + 1) % n] as number;
            const c = tour[j] as number;
            const d = tour[(j + 1) % n] as number;
            const delta =
                distance(points, a, c) +
                distance(points, b, d) -
                distance(points, a, b) -
                distance(points, c, d);
            if (delta < -1e-9) return true;
        }
    }
    return false;
}

describe("2-Opt Local Search", () => {
    it("ends with a valid tour whose length matches its own edges", () => {
        const input = twoOptLocalSearch.defaultInput as { points: [number, number][] };
        const frames = collect(input);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        const tour = last.meta.tour as number[];
        expect([...tour].sort((a, b) => a - b)).toEqual(input.points.map((_, index) => index));
        expect(last.meta.length as number).toBeCloseTo(tourLength(input.points, tour), 5);
    });

    it("ends at a genuine 2-opt local optimum", () => {
        const input = twoOptLocalSearch.defaultInput as { points: [number, number][] };
        const frames = collect(input);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        const tour = last.meta.tour as number[];
        expect(hasImprovingMove(input.points, tour)).toBe(false);
        expect(last.meta.moves as number).toBeGreaterThan(0);
    });

    it("improves or preserves the initial tour length", () => {
        const input = twoOptLocalSearch.defaultInput as { points: [number, number][] };
        const frames = collect(input);
        const first = frames[0];
        const last = frames[frames.length - 1];
        if (!first || !last) throw new Error("no frames");
        const initial = tourLength(input.points, first.meta.tour as number[]);
        expect(last.meta.length as number).toBeLessThanOrEqual(initial + 1e-9);
    });

    it("emits well-formed graph frames with resolvable edges", () => {
        const frames = collect(twoOptLocalSearch.defaultInput);
        const lineCount = twoOptLocalSearch.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("graph");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(twoOptLocalSearch.defaultInput).map((f) => f.codeLineNumber));
        const lineCount = twoOptLocalSearch.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = JSON.stringify(collect(twoOptLocalSearch.defaultInput));
        const second = JSON.stringify(collect(twoOptLocalSearch.defaultInput));
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of twoOptLocalSearch.run(twoOptLocalSearch.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});
