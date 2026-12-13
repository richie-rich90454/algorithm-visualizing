/**
 * crowding-distance-sort.test.ts - Independent distance oracle, frame shape,
 * termination, and determinism for Crowding Distance Sorting.
 */

import { describe, expect, it } from "vitest";
import mod from "./crowding-distance-sort";

type Point = [number, number];

/** Independent oracle: recompute the normalized neighbor-gap sum. */
function oracleDistances(points: Point[]): number[] {
    const distance = new Array<number>(points.length).fill(0);
    for (let objective = 0; objective < 2; objective += 1) {
        const order = points
            .map((_, index) => index)
            .sort(
                (a, b) =>
                    (points[a] as Point)[objective]! - (points[b] as Point)[objective]! || a - b,
            );
        const first = order[0] as number;
        const last = order[order.length - 1] as number;
        distance[first] = Number.POSITIVE_INFINITY;
        distance[last] = Number.POSITIVE_INFINITY;
        const span =
            (points[last] as Point)[objective]! - (points[first] as Point)[objective]!;
        if (span <= 0) {
            continue;
        }
        for (let k = 1; k < order.length - 1; k += 1) {
            const index = order[k] as number;
            const previous = order[k - 1] as number;
            const next = order[k + 1] as number;
            distance[index] =
                (distance[index] ?? 0) +
                ((points[next] as Point)[objective]! - (points[previous] as Point)[objective]!) /
                    span;
        }
    }
    return distance;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("CrowdingDistanceSort", () => {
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
                expect(entity.value as number).toBeGreaterThanOrEqual(0);
            });
        });
    });

    it("matches the independent crowding-distance oracle", () => {
        const points = (mod.defaultInput as { points: Point[] }).points;
        const expected = oracleDistances(points);
        const meta = collect(mod.defaultInput).at(-1)!.meta.crowding as number[];
        expected.forEach((value, index) => {
            if (Number.isFinite(value)) {
                expect(meta[index]).toBeCloseTo(value, 3);
            } else {
                expect(meta[index]).toBe(-1);
            }
        });
    });

    it("marks exactly the extremes of each objective as boundaries", () => {
        const points = (mod.defaultInput as { points: Point[] }).points;
        const last = collect(mod.defaultInput).at(-1)!;
        const boundaries = last.entities
            .filter((entity) => entity.metadata.boundary === true)
            .map((entity) => entity.metadata.index as number)
            .sort((a, b) => a - b);
        const expected = new Set<number>();
        for (let objective = 0; objective < 2; objective += 1) {
            const order = points
                .map((_, index) => index)
                .sort(
                    (a, b) =>
                        (points[a] as Point)[objective]! - (points[b] as Point)[objective]!,
                );
            expected.add(order[0] as number);
            expected.add(order[order.length - 1] as number);
        }
        expect(boundaries).toEqual([...expected].sort((a, b) => a - b));
    });

    it("returns points in non-increasing crowding order", () => {
        const meta = collect(mod.defaultInput).at(-1)!.meta;
        const order = String(meta.order)
            .split(",")
            .map((value) => Number(value));
        const crowding = (meta.crowding as number[]).map((value) =>
            value === -1 ? Number.POSITIVE_INFINITY : value,
        );
        for (let k = 1; k < order.length; k += 1) {
            const previous = crowding[order[k - 1] as number] as number;
            const current = crowding[order[k] as number] as number;
            expect(previous).toBeGreaterThanOrEqual(current);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.at(-1)!.meta.order).toEqual(second.at(-1)!.meta.order);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        const expected = (mod.pseudocode ?? []).map((_, index) => index);
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual(expected);
    });
});
