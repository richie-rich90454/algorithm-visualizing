/** car-pooling.test.ts - Direct load-definition oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./car-pooling";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalPossible(frames: ReturnType<typeof collect>): boolean {
    return Boolean(frames[frames.length - 1]!.meta.possible);
}

/**
 * Independent oracle straight from the definition: for every unit interval
 * between locations, add up the passengers whose trip covers it.
 */
function oracle(trips: number[][], capacity: number): boolean {
    if (trips.length === 0) return true;
    const min = Math.min(...trips.map((t) => t[1] as number));
    const max = Math.max(...trips.map((t) => t[2] as number));
    for (let position = min; position < max; position += 1) {
        let load = 0;
        for (const [passengers, start, end] of trips as [number, number, number][]) {
            if (start <= position && position < end) load += passengers;
        }
        if (load > capacity) return false;
    }
    return true;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("CarPooling", () => {
    it("matches the direct load oracle on random inputs", () => {
        const rnd = seeded(1234);
        for (let t = 0; t < 120; t += 1) {
            const n = Math.floor(rnd() * 6);
            const trips: number[][] = [];
            for (let i = 0; i < n; i += 1) {
                const start = Math.floor(rnd() * 8);
                const end = start + 1 + Math.floor(rnd() * 4);
                trips.push([1 + Math.floor(rnd() * 4), start, end]);
            }
            const capacity = 1 + Math.floor(rnd() * 8);
            expect(finalPossible(collect({ trips, capacity }))).toBe(oracle(trips, capacity));
        }
    });

    it("detects an overload and accepts a tight fit", () => {
        const trips = [
            [2, 1, 5],
            [3, 3, 7],
        ];
        expect(finalPossible(collect({ trips, capacity: 5 }))).toBe(true);
        expect(finalPossible(collect({ trips, capacity: 4 }))).toBe(false);
        expect(finalPossible(collect({ trips: [], capacity: 1 }))).toBe(true);
    });

    it("emits well-formed frames and terminates on the default input", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("number");
                expect(typeof e.label).toBe("string");
            }
        });
        expect(finalPossible(frames)).toBe(true);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                values: f.entities.map((e) => e.value),
                states: f.entities.map((e) => e.state),
                load: f.meta.load,
                possible: f.meta.possible,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});
