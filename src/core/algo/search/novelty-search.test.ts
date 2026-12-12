/**
 * novelty-search.test.ts – Independent k-nearest-neighbor oracle, archive
 * growth, empty-archive property, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import noveltySearch from "./novelty-search";
import type { VisualFrame } from "@/types";

type Point = [number, number];

function pairs(flat: unknown): Point[] {
    const values = flat as number[];
    const points: Point[] = [];
    for (let i = 0; i + 1 < values.length; i += 2) {
        points.push([values[i] as number, values[i + 1] as number]);
    }
    return points;
}

/** Independent mean distance to the k nearest archive points. */
function oracleNovelty(point: Point, archive: Point[], k: number): number {
    if (archive.length === 0) {
        return 1;
    }
    const distances = archive
        .map(([x, y]) => Math.hypot(point[0] - x, point[1] - y))
        .sort((a, b) => a - b);
    const nearest = distances.slice(0, Math.min(k, distances.length));
    return nearest.reduce((sum, distance) => sum + distance, 0) / nearest.length;
}

function checkFrames(frames: VisualFrame[], population: number): void {
    const code = noveltySearch.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        expect(frame.entities.length).toBe(population);
        expect(pairs(frame.meta["population"]).length).toBe(population);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("bar");
            const score = Number(entity.value);
            expect(score).toBeGreaterThanOrEqual(0);
            expect(score).toBeLessThanOrEqual(Math.SQRT2 + 1e-12);
        }
    });
}

describe("Novelty Search", () => {
    const input = { seed: 7, generations: 8, population: 8, mutation: 0.15, neighbors: 3 };

    it("matches an independent k-nearest-neighbor oracle on the final population", () => {
        const frames = [...noveltySearch.run(input)];
        checkFrames(frames, input.population);
        const final = frames[frames.length - 1] as VisualFrame;
        const population = pairs(final.meta["population"]);
        const archive = pairs(final.meta["archive"]);
        expect(archive.length).toBe(input.population * input.generations);
        final.entities.forEach((entity, index) => {
            const expected = oracleNovelty(population[index] as Point, archive, input.neighbors);
            expect(Number(entity.value)).toBeCloseTo(expected, 10);
        });
    });

    it("gives every individual novelty 1 when the archive is empty", () => {
        const frames = [...noveltySearch.run(input)];
        const firstScored = frames.find((frame) => frame.codeLineNumber === 2) as VisualFrame;
        expect(firstScored.meta["archiveSize"]).toBe(0);
        for (const entity of firstScored.entities) {
            expect(Number(entity.value)).toBe(1);
        }
    });

    it("grows the archive by one population per generation and selects half", () => {
        const frames = [...noveltySearch.run(input)];
        for (const frame of frames) {
            if (frame.codeLineNumber === 3) {
                expect(frame.meta["selected"]).toBe(input.population / 2);
            }
            if (frame.codeLineNumber === 4) {
                expect(frame.meta["archiveSize"]).toBe(
                    input.population * Number(frame.meta["generation"]),
                );
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...noveltySearch.run(noveltySearch.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (noveltySearch.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic for a seed and varies across seeds", () => {
        const first = [...noveltySearch.run(input)];
        const second = [...noveltySearch.run(input)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const other = [...noveltySearch.run({ ...input, seed: 8 })];
        expect(JSON.stringify(other)).not.toBe(JSON.stringify(first));
    });

    it("terminates cleanly", () => {
        const generator = noveltySearch.run(noveltySearch.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
