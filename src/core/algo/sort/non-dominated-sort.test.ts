/**
 * non-dominated-sort.test.ts - Brute-force front oracle, frame shape,
 * termination, and determinism for Non-Dominated Sorting.
 */

import { describe, expect, it } from "vitest";
import mod from "./non-dominated-sort";

type Point = [number, number];

function dominates(a: Point, b: Point): boolean {
    return a[0] <= b[0] && a[1] <= b[1] && (a[0] < b[0] || a[1] < b[1]);
}

/** Independent oracle: repeatedly peel the points nothing remaining dominates. */
function oracleFronts(points: Point[]): number[] {
    const remaining = new Set(points.map((_, index) => index));
    const fronts = new Array<number>(points.length).fill(0);
    let front = 1;
    while (remaining.size > 0) {
        const ids = [...remaining];
        const layer = ids.filter(
            (index) =>
                !ids.some(
                    (other) =>
                        other !== index &&
                        dominates(points[other] as Point, points[index] as Point),
                ),
        );
        for (const index of layer) {
            fronts[index] = front;
            remaining.delete(index);
        }
        front += 1;
    }
    return fronts;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("NonDominatedSort", () => {
    it("produces well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            frame.entities.forEach((entity) => {
                expect(entity.type).toBe("bar");
                expect(Number.isFinite(entity.value as number)).toBe(true);
            });
        });
    });

    it("matches the brute-force front oracle", () => {
        const points = (mod.defaultInput as { points: Point[] }).points;
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        expect(last.meta.fronts).toEqual(oracleFronts(points));
    });

    it("never places a dominated point in an earlier front", () => {
        const points = (mod.defaultInput as { points: Point[] }).points;
        const last = collect(mod.defaultInput).at(-1)!;
        const fronts = last.meta.fronts as number[];
        for (let i = 0; i < points.length; i += 1) {
            for (let j = 0; j < points.length; j += 1) {
                if (dominates(points[i] as Point, points[j] as Point)) {
                    expect(fronts[i]).toBeLessThan(fronts[j] as number);
                }
            }
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.at(-1)!.meta.fronts).toEqual(second.at(-1)!.meta.fronts);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        const expected = (mod.pseudocode ?? []).map((_, index) => index);
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual(expected);
    });
});
