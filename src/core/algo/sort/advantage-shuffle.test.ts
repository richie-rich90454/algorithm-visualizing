/**
 * advantage-shuffle.test.ts – Brute-force matching oracle, frame shape,
 * termination, determinism, and full pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./advantage-shuffle";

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

/** Independent oracle: try every permutation of A and keep the best win count. */
function oracle(a: number[], b: number[]): number {
    const used = new Array<boolean>(a.length).fill(false);
    let best = 0;
    const walk = (index: number, wins: number): void => {
        if (index === a.length) {
            best = Math.max(best, wins);
            return;
        }
        for (let pick = 0; pick < a.length; pick += 1) {
            if (used[pick]) continue;
            used[pick] = true;
            walk(index + 1, wins + ((a[pick] as number) > (b[index] as number) ? 1 : 0));
            used[pick] = false;
        }
    };
    walk(0, 0);
    return best;
}

function winsOf(result: number[], b: number[]): number {
    return result.reduce(
        (total, value, index) => total + (value > (b[index] as number) ? 1 : 0),
        0,
    );
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("AdvantageShuffle", () => {
    it("matches the brute-force matching oracle on random inputs", () => {
        const rnd = seeded(870);
        for (let trial = 0; trial < 40; trial += 1) {
            const n = Math.floor(rnd() * 6);
            const a = Array.from({ length: n }, () => Math.floor(rnd() * 12));
            const b = Array.from({ length: n }, () => Math.floor(rnd() * 12));
            const frames = collect({ a, b });
            const final = frames[frames.length - 1]!;
            const result = final.entities.map((entity) => Number(entity.value));
            expect(Number(final.meta.wins)).toBe(oracle(a, b));
            expect(winsOf(result, b)).toBe(oracle(a, b));
            expect([...result].sort((x, y) => x - y)).toEqual([...a].sort((x, y) => x - y));
        }
    });

    it("handles empty input", () => {
        const frames = collect({ a: [], b: [] });
        expect(Number(frames[frames.length - 1]!.meta.wins)).toBe(0);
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
                labels: frame.entities.map((entity) => entity.label),
                states: frame.entities.map((entity) => entity.state),
                wins: frame.meta.wins,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});
