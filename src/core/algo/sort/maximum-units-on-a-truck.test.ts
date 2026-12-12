/**
 * maximum-units-on-a-truck.test.ts – Expanded-slot oracle, frame shape,
 * termination, determinism, and full pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-units-on-a-truck";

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

/** Independent oracle: expand every box, sort the units, take the best slots. */
function oracle(boxTypes: Array<[number, number]>, truckSize: number): number {
    const units: number[] = [];
    for (const [count, perBox] of boxTypes) {
        for (let box = 0; box < count; box += 1) {
            units.push(perBox);
        }
    }
    units.sort((a, b) => b - a);
    return units.slice(0, truckSize).reduce((total, value) => total + value, 0);
}

function finalLoaded(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.loaded ?? -1);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("MaximumUnitsOnATruck", () => {
    it("matches the expanded-slot oracle on random inputs", () => {
        const rnd = seeded(313);
        for (let trial = 0; trial < 120; trial += 1) {
            const k = Math.floor(rnd() * 6);
            const boxTypes: Array<[number, number]> = Array.from({ length: k }, () => [
                Math.floor(rnd() * 5),
                Math.floor(rnd() * 6),
            ]);
            const truckSize = Math.floor(rnd() * 12);
            expect(finalLoaded(collect({ boxTypes, truckSize }))).toBe(oracle(boxTypes, truckSize));
        }
    });

    it("handles empty types and a zero-capacity truck", () => {
        expect(finalLoaded(collect({ boxTypes: [], truckSize: 5 }))).toBe(0);
        expect(finalLoaded(collect({ boxTypes: [[4, 9]], truckSize: 0 }))).toBe(0);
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
                loaded: frame.meta.loaded,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});
