/**
 * lagrangian-relaxation.test.ts – Property tests for Lagrangian Relaxation.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, {
    solveLagrangian,
    type KnapsackItem,
    type LagrangianProblem,
} from "./lagrangian-relaxation";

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

/** Independent oracle: exhaustive subset enumeration. */
function optimum(items: KnapsackItem[], capacity: number): number {
    let best = 0;
    for (let mask = 0; mask < 1 << items.length; mask += 1) {
        let weight = 0;
        let value = 0;
        items.forEach((item, index) => {
            if ((mask & (1 << index)) !== 0) {
                weight += item.weight;
                value += item.value;
            }
        });
        if (weight <= capacity && value > best) best = value;
    }
    return best;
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

describe("Lagrangian Relaxation", () => {
    it("brackets the default optimum", () => {
        const problem = mod.defaultInput as LagrangianProblem;
        const best = optimum(problem.items, problem.capacity);
        const solution = solveLagrangian(problem);
        expect(best).toBe(7);
        expect(solution.upperBound).toBeGreaterThanOrEqual(best - 1e-6);
        expect(solution.bestFeasible).toBeLessThanOrEqual(best + 1e-6);
        expect(solution.bestFeasible).toBe(7);
        expect(solution.upperBound).toBeLessThan(9);
    });

    it("keeps a valid bound and incumbent on seeded random problems", () => {
        const rng = mulberry32(86420);
        for (let trial = 0; trial < 40; trial += 1) {
            const count = 1 + Math.floor(rng() * 6);
            const items = Array.from({ length: count }, () => ({
                weight: 1 + Math.floor(rng() * 5),
                value: 1 + Math.floor(rng() * 8),
            }));
            const capacity = Math.floor(rng() * 9);
            const problem: LagrangianProblem = { items, capacity, iterations: 80 };
            const best = optimum(items, capacity);
            const solution = solveLagrangian(problem);
            expect(solution.upperBound, `trial ${trial} upper bound`).toBeGreaterThanOrEqual(
                best - 1e-6,
            );
            expect(solution.bestFeasible, `trial ${trial} incumbent`).toBeLessThanOrEqual(
                best + 1e-6,
            );
            const weight = solution.bestItems.reduce(
                (sum, index) => sum + (items[index] as KnapsackItem).weight,
                0,
            );
            expect(weight, `trial ${trial} incumbent must be feasible`).toBeLessThanOrEqual(
                capacity,
            );
            const value = solution.bestItems.reduce(
                (sum, index) => sum + (items[index] as KnapsackItem).value,
                0,
            );
            expect(value).toBe(solution.bestFeasible);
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
        expect(first.length).toBeLessThan(1000);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});
