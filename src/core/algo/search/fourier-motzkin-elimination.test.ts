/**
 * fourier-motzkin-elimination.test.ts – Property tests for Fourier-Motzkin Elimination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, {
    eliminateFourierMotzkin,
    type FourierMotzkinProblem,
    type LinearInequality,
} from "./fourier-motzkin-elimination";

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

const dot = (coefficients: number[], point: number[]): number =>
    coefficients.reduce((sum, coefficient, index) => sum + coefficient * (point[index] ?? 0), 0);

const satisfies = (point: number[], inequalities: LinearInequality[]): boolean =>
    inequalities.every((inequality) => dot(inequality.coefficients, point) <= inequality.bound);

/** Independent oracle: enumerate integer points in a box. */
function bruteForce(problem: FourierMotzkinProblem, lo = -6, hi = 6): number[] | null {
    const point: number[] = new Array(problem.variables.length).fill(lo);
    const search = (index: number): number[] | null => {
        if (index === problem.variables.length) {
            return satisfies(point, problem.inequalities) ? [...point] : null;
        }
        for (let value = lo; value <= hi; value += 1) {
            point[index] = value;
            const found = search(index + 1);
            if (found) return found;
        }
        return null;
    };
    return search(0);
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

describe("Fourier-Motzkin Elimination", () => {
    it("reports the default system feasible with a witness", () => {
        const problem = mod.defaultInput as FourierMotzkinProblem;
        const solution = eliminateFourierMotzkin(problem);
        expect(solution.feasible).toBe(true);
        expect(satisfies([1, 1], problem.inequalities)).toBe(true);
        expect(bruteForce(problem)).not.toBeNull();
        for (const stage of solution.stages) {
            expect(satisfies([1, 1], stage)).toBe(true);
        }
    });

    it("stays feasible on seeded systems built around a witness", () => {
        const rng = mulberry32(2024);
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 2 + Math.floor(rng() * 2);
            const witness = Array.from({ length: n }, () => Math.floor(rng() * 7) - 3);
            const inequalities = Array.from({ length: 2 + Math.floor(rng() * 4) }, () => {
                let coefficients = Array.from({ length: n }, () => Math.floor(rng() * 5) - 2);
                if (coefficients.every((value) => value === 0))
                    coefficients = [1, ...new Array(n - 1).fill(0)];
                const bound = dot(coefficients, witness) + Math.floor(rng() * 4);
                return { coefficients, bound };
            });
            const problem: FourierMotzkinProblem = {
                variables: Array.from({ length: n }, (_, index) => `x${index}`),
                inequalities,
            };
            const solution = eliminateFourierMotzkin(problem);
            expect(solution.feasible, `trial ${trial} witness ${witness.join(",")}`).toBe(true);
            for (const stage of solution.stages) {
                expect(
                    satisfies(witness, stage),
                    `trial ${trial} projection must keep the witness`,
                ).toBe(true);
            }
        }
    });

    it("detects an infeasible system and agrees with brute force", () => {
        const problem: FourierMotzkinProblem = {
            variables: ["x", "y"],
            inequalities: [
                { coefficients: [1, 1], bound: 3 },
                { coefficients: [1, 0], bound: 0 },
                { coefficients: [-1, 0], bound: -1 },
                { coefficients: [0, 1], bound: 2 },
            ],
        };
        const solution = eliminateFourierMotzkin(problem);
        expect(solution.feasible).toBe(false);
        expect(bruteForce(problem)).toBeNull();
    });

    it("is sound on seeded arbitrary systems", () => {
        const rng = mulberry32(31337);
        for (let trial = 0; trial < 40; trial += 1) {
            const n = 1 + Math.floor(rng() * 3);
            const inequalities = Array.from({ length: 1 + Math.floor(rng() * 5) }, () => {
                const coefficients = Array.from({ length: n }, () => Math.floor(rng() * 5) - 2);
                return { coefficients, bound: Math.floor(rng() * 11) - 5 };
            });
            const problem: FourierMotzkinProblem = {
                variables: Array.from({ length: n }, (_, index) => `x${index}`),
                inequalities,
            };
            const solution = eliminateFourierMotzkin(problem);
            const witness = bruteForce(problem, -5, 5);
            if (witness) {
                expect(solution.feasible, `trial ${trial} found witness ${witness.join(",")}`).toBe(
                    true,
                );
            }
            if (!solution.feasible) {
                expect(witness, `trial ${trial} infeasible must have no witness`).toBeNull();
            }
        }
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
