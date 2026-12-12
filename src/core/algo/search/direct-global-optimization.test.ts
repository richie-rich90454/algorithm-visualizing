/**
 * direct-global-optimization.test.ts – Brute-force grid oracle, sampled-minimum
 * property, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import direct from "./direct-global-optimization";
import type { VisualFrame } from "@/types";

const OBJECTIVES = {
    sphere: (x: number, y: number): number => (x - 0.3) ** 2 + (y - 0.7) ** 2,
    himmelblau: (x: number, y: number): number => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
    rastrigin: (x: number, y: number): number => {
        const u = 10 * x - 5;
        const v = 10 * y - 5;
        return 20 + u * u - 10 * Math.cos(2 * Math.PI * u) + v * v - 10 * Math.cos(2 * Math.PI * v);
    },
} as const;

/** Independent dense-grid minimum over the unit square. */
function gridMinimum(fn: (x: number, y: number) => number, steps = 120): number {
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i <= steps; i += 1) {
        for (let j = 0; j <= steps; j += 1) {
            best = Math.min(best, fn(i / steps, j / steps));
        }
    }
    return best;
}

interface Case {
    objective: keyof typeof OBJECTIVES;
    evaluations: number;
}

function checkFrames(frames: VisualFrame[], testCase: Case): void {
    const code = direct.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(2);
    let previous: number | null = null;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        expect(frame.meta["objective"]).toBe(testCase.objective);
        const evaluations = Number(frame.meta["evaluations"]);
        if (previous !== null) {
            expect(evaluations).toBeGreaterThanOrEqual(previous);
            expect(evaluations - previous).toBeLessThanOrEqual(1);
        }
        expect(frame.entities.length).toBe(evaluations);
        previous = evaluations;
        expect(frame.meta["bestX"]).toBeGreaterThanOrEqual(0);
        expect(frame.meta["bestX"]).toBeLessThanOrEqual(1);
        expect(frame.meta["bestY"]).toBeGreaterThanOrEqual(0);
        expect(frame.meta["bestY"]).toBeLessThanOrEqual(1);
    });
    expect(previous).toBe(testCase.evaluations);
}

describe("DIRECT Global Optimization", () => {
    const cases: Case[] = [
        { objective: "sphere", evaluations: 24 },
        { objective: "rastrigin", evaluations: 20 },
        { objective: "himmelblau", evaluations: 30 },
    ];

    it("reports the minimum over everything it sampled", () => {
        for (const testCase of cases) {
            const frames = [...direct.run(testCase)];
            checkFrames(frames, testCase);
            const final = frames[frames.length - 1] as VisualFrame;
            const values = final.entities.map((entity) => Number(entity.value));
            const minimum = Math.min(...values);
            expect(Number(final.meta["bestValue"])).toBeCloseTo(minimum, 10);
            const champion = final.entities.find((entity) => Number(entity.value) === minimum);
            expect(Number(final.meta["bestX"])).toBeCloseTo(Number(champion?.metadata["x"]), 10);
            expect(Number(final.meta["bestY"])).toBeCloseTo(Number(champion?.metadata["y"]), 10);
        }
    });

    it("approaches the brute-force grid minimum on smooth objectives", () => {
        const sphere = [...direct.run({ objective: "sphere", evaluations: 24 })];
        const sphereFinal = sphere[sphere.length - 1] as VisualFrame;
        expect(Number(sphereFinal.meta["bestValue"])).toBeLessThanOrEqual(
            gridMinimum(OBJECTIVES.sphere) + 0.02,
        );

        const rastrigin = [...direct.run({ objective: "rastrigin", evaluations: 20 })];
        const rastriginFinal = rastrigin[rastrigin.length - 1] as VisualFrame;
        expect(Number(rastriginFinal.meta["bestValue"])).toBeLessThanOrEqual(
            gridMinimum(OBJECTIVES.rastrigin, 60) + 1e-9,
        );
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...direct.run(direct.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (direct.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...direct.run({ objective: "himmelblau", evaluations: 30 })];
        const second = [...direct.run({ objective: "himmelblau", evaluations: 30 })];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = direct.run(direct.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
