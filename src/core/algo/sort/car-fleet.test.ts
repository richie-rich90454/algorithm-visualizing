/**
 * car-fleet.test.ts – Exact-fraction oracle, frame shape, termination,
 * determinism, and full pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./car-fleet";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: count strict suffix maxima of arrival time. */
function oracle(target: number, positions: number[], speeds: number[]): number {
    const cars = positions
        .map((position, index) => ({ position, speed: speeds[index] as number }))
        .sort((a, b) => b.position - a.position);
    let fleets = 0;
    let bestNum = -1;
    let bestDen = 1;
    for (const car of cars) {
        const num = Math.max(0, target - car.position);
        const den = car.speed > 0 ? car.speed : 1;
        if (fleets === 0 || num * bestDen > bestNum * den) {
            fleets += 1;
            bestNum = num;
            bestDen = den;
        }
    }
    return fleets;
}

function finalFleets(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.fleets ?? -1);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("CarFleet", () => {
    it("matches the suffix-maximum oracle on random inputs", () => {
        const rnd = seeded(1207);
        for (let trial = 0; trial < 120; trial += 1) {
            const n = Math.floor(rnd() * 10);
            const positions = Array.from({ length: n }, () => Math.floor(rnd() * 21));
            const speeds = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 5));
            const target = 20;
            expect(finalFleets(collect({ target, positions, speeds }))).toBe(
                oracle(target, positions, speeds),
            );
        }
    });

    it("handles the empty fleet and a single car", () => {
        expect(finalFleets(collect({ target: 10, positions: [], speeds: [] }))).toBe(0);
        expect(finalFleets(collect({ target: 10, positions: [4], speeds: [2] }))).toBe(1);
    });

    it("treats equal arrival times as one fleet", () => {
        expect(finalFleets(collect({ target: 10, positions: [6, 2], speeds: [2, 4] }))).toBe(1);
        expect(finalFleets(collect({ target: 10, positions: [2, 6], speeds: [4, 2] }))).toBe(1);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.meta).toBeDefined();
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^bar-/);
                expect(typeof entity.value).toBe("number");
                expect(VALID.has(entity.state)).toBe(true);
            }
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((frame) => ({
                step: frame.stepNumber,
                description: frame.description,
                line: frame.codeLineNumber,
                values: frame.entities.map((entity) => entity.value),
                states: frame.entities.map((entity) => entity.state),
                fleets: frame.meta.fleets,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});
