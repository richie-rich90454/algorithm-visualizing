/**
 * rao-score-test.test.ts - Numerical-integration oracle for the normal tail,
 * statistic identity, decision rule, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./rao-score-test";
import type { VisualFrame } from "@/types";

interface Input {
    observations: number[];
    theta0: number;
    alpha: number;
}

/** Independent oracle: Simpson integration of the standard normal density. */
function normalCdf(x: number): number {
    const pdf = (t: number): number => Math.exp(-0.5 * t * t) / Math.sqrt(2 * Math.PI);
    const sign = x < 0 ? -1 : 1;
    const limit = Math.abs(x);
    const n = 2000;
    const h = limit / n;
    if (h === 0) return 0.5;
    let sum = pdf(0) + pdf(limit);
    for (let i = 1; i < n; i += 1) sum += pdf(i * h) * (i % 2 === 1 ? 4 : 2);
    const area = (h / 3) * sum;
    return sign > 0 ? 0.5 + area : 0.5 - area;
}

function criticalValue(alpha: number): number {
    let lo = 0;
    let hi = 10;
    for (let i = 0; i < 80; i += 1) {
        const mid = (lo + hi) / 2;
        if (normalCdf(Math.sqrt(mid)) < 1 - alpha / 2) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Rao Score Test", () => {
    it("matches the closed-form statistic and an integrated p-value", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const n = input.observations.length;
        const successes = input.observations.reduce((a, b) => a + b, 0);
        const expectedStatistic =
            ((successes - n * input.theta0) ** 2) / (n * input.theta0 * (1 - input.theta0));
        expect(Number(final["statistic"])).toBeCloseTo(expectedStatistic, 12);
        const expectedP = 2 * (1 - normalCdf(Math.sqrt(expectedStatistic)));
        expect(Number(final["pValue"])).toBeCloseTo(expectedP, 5);
        expect(Number(final["critical"])).toBeCloseTo(criticalValue(input.alpha), 4);
        expect(Boolean(final["reject"])).toBe(expectedStatistic > criticalValue(input.alpha));
    });

    it("has a zero score and zero statistic when the null matches the sample", () => {
        const input: Input = { observations: [1, 1, 0, 0], theta0: 0.5, alpha: 0.05 };
        const final = [...mod.run(input)].pop()!.meta;
        expect(Number(final["statistic"])).toBeCloseTo(0, 12);
        expect(Number(final["pValue"])).toBeCloseTo(1, 6);
        expect(Boolean(final["reject"])).toBe(false);
    });

    it("tallies each observation exactly once", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const tallies = frames.filter((frame) => frame.codeLineNumber === 1);
        expect(tallies.length).toBe(input.observations.length);
        tallies.forEach((frame, index) => {
            expect(Number(frame.meta["successes"])).toBe(
                input.observations.slice(0, index + 1).reduce((a, b) => a + b, 0),
            );
        });
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
