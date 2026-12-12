/**
 * robbins-monro.test.ts – Bisection root oracle, convergence property, frame
 * shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import robbinsMonro from "./robbins-monro";
import type { VisualFrame } from "@/types";

/** Same response curve the module documents. */
function response(theta: number): number {
    return theta ** 3 + theta;
}

/** Independent bisection oracle for the unique root of M(θ) = target. */
function root(target: number): number {
    let low = -10;
    let high = 10;
    for (let i = 0; i < 200; i += 1) {
        const middle = (low + high) / 2;
        if (response(middle) < target) {
            low = middle;
        } else {
            high = middle;
        }
    }
    return (low + high) / 2;
}

interface Case {
    start: number;
    target: number;
    step: number;
    iterations: number;
}

function checkFrames(frames: VisualFrame[], testCase: Case): void {
    const code = robbinsMonro.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        expect(frame.meta["iterations"]).toBe(testCase.iterations);
        expect(frame.meta["target"]).toBe(testCase.target);
        expect(frame.entities.length).toBe(2 * (testCase.iterations + 1));
        const estimates = frame.entities.filter((entity) => entity.metadata["row"] === 0);
        const observations = frame.entities.filter((entity) => entity.metadata["row"] === 1);
        expect(estimates.length).toBe(testCase.iterations + 1);
        expect(observations.length).toBe(testCase.iterations + 1);
    });
}

describe("Robbins-Monro Stochastic Approximation", () => {
    const cases: Case[] = [
        { start: 1.5, target: 0.5, step: 0.2, iterations: 20 },
        { start: 3, target: 2, step: 0.1, iterations: 20 },
        { start: -2, target: -1, step: 0.15, iterations: 20 },
        { start: 0.8, target: 0.1, step: 0.3, iterations: 20 },
    ];

    it("converges toward the bisection oracle without noise", () => {
        for (const testCase of cases) {
            const frames = [...robbinsMonro.run({ ...testCase, noise: 0 })];
            checkFrames(frames, testCase);
            const final = frames[frames.length - 1] as VisualFrame;
            const estimate = Number(final.meta["estimate"]);
            const expected = root(testCase.target);
            const initialError = Math.abs(testCase.start - expected);
            const finalError = Math.abs(estimate - expected);
            expect(finalError).toBeLessThan(initialError * 0.5);
            expect(finalError).toBeLessThan(Math.abs(response(testCase.start) - testCase.target));
        }
    });

    it("is deterministic for a fixed seed and varies with the seed", () => {
        const base = { start: 1.5, target: 0.5, step: 0.2, iterations: 14, noise: 0.2 };
        const first = [...robbinsMonro.run({ ...base, seed: 11 })];
        const second = [...robbinsMonro.run({ ...base, seed: 11 })];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const other = [...robbinsMonro.run({ ...base, seed: 12 })];
        expect(JSON.stringify(other)).not.toBe(JSON.stringify(first));
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...robbinsMonro.run(robbinsMonro.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (robbinsMonro.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = robbinsMonro.run(robbinsMonro.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
