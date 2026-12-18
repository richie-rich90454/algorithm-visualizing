/**
 * bounds-consistency.test.ts – Property tests for Bounds Consistency.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { propagateBounds, type BoundsProblem } from "./bounds-consistency";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Independent oracle: enumerate every integer point in the initial box. */
function bruteForceSolutions(problem: BoundsProblem): number[][] {
    const ranges = problem.domains.map(([lo, hi]) =>
        Array.from({ length: hi - lo + 1 }, (_, index) => lo + index),
    );
    const results: number[][] = [];
    const assignment: number[] = new Array(problem.variables.length).fill(0);
    const place = (index: number): void => {
        if (index === problem.variables.length) {
            const satisfied = problem.constraints.every(
                (constraint) =>
                    constraint.coefficients.reduce(
                        (sum, coefficient, position) =>
                            sum + coefficient * (assignment[position] ?? 0),
                        0,
                    ) === constraint.bound,
            );
            if (satisfied) results.push([...assignment]);
            return;
        }
        for (const value of ranges[index] as number[]) {
            assignment[index] = value;
            place(index + 1);
        }
    };
    place(0);
    return results;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("Bounds Consistency", () => {
    it("tightens the default system and keeps its unique solution", () => {
        const problem = mod.defaultInput as BoundsProblem;
        const result = propagateBounds(problem);
        expect(result.consistent).toBe(true);
        expect(result.domains[0]?.[1]).toBeLessThanOrEqual(2);
        expect(result.domains[1]?.[0]).toBeGreaterThanOrEqual(2);
        expect(result.domains[2]?.[0]).toBeGreaterThanOrEqual(2);
        const solutions = bruteForceSolutions(problem);
        expect(solutions.length).toBeGreaterThan(0);
        for (const point of solutions) {
            point.forEach((value, index) => {
                const [lo, hi] = result.domains[index] as [number, number];
                expect(value).toBeGreaterThanOrEqual(lo);
                expect(value).toBeLessThanOrEqual(hi);
            });
        }
    });

    it("is sound on seeded random systems built around a known solution", () => {
        const rng = mulberry32(4242);
        for (let trial = 0; trial < 40; trial += 1) {
            const domains: Array<[number, number]> = [
                [0, 4],
                [0, 4],
                [0, 4],
            ];
            const witness = domains.map(([lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1)));
            const count = 1 + Math.floor(rng() * 3);
            const constraints = Array.from({ length: count }, () => {
                let coefficients = Array.from({ length: 3 }, () => Math.floor(rng() * 5) - 2);
                if (coefficients.every((value) => value === 0)) coefficients = [1, 0, 0];
                const bound = coefficients.reduce(
                    (sum, coefficient, index) => sum + coefficient * (witness[index] as number),
                    0,
                );
                return { coefficients, bound };
            });
            const problem: BoundsProblem = { variables: ["a", "b", "c"], domains, constraints };
            const result = propagateBounds(problem);
            expect(result.consistent, `trial ${trial} must stay consistent`).toBe(true);
            const solutions = bruteForceSolutions(problem);
            expect(solutions.length).toBeGreaterThan(0);
            for (const point of solutions) {
                point.forEach((value, index) => {
                    const [lo, hi] = result.domains[index] as [number, number];
                    expect(value, `trial ${trial} coordinate ${index}`).toBeGreaterThanOrEqual(lo);
                    expect(value, `trial ${trial} coordinate ${index}`).toBeLessThanOrEqual(hi);
                });
            }
            result.domains.forEach(([lo, hi], index) => {
                const [initialLo, initialHi] = domains[index] as [number, number];
                expect(lo).toBeGreaterThanOrEqual(initialLo);
                expect(hi).toBeLessThanOrEqual(initialHi);
            });
        }
    });

    it("detects an inconsistent constraint", () => {
        const result = propagateBounds({
            variables: ["x"],
            domains: [[0, 1]],
            constraints: [{ coefficients: [2], bound: 5 }],
        });
        expect(result.consistent).toBe(false);
        expect(
            bruteForceSolutions({
                variables: ["x"],
                domains: [[0, 1]],
                constraints: [{ coefficients: [2], bound: 5 }],
            }),
        ).toEqual([]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber as number));
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(500);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});
