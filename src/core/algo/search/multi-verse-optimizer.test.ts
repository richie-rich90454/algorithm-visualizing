/**
 * multi-verse-optimizer.test.ts – Oracle, shape, termination and determinism
 * checks for the Multi-Verse Optimizer.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./multi-verse-optimizer";

const SIZE = 30;

/** Independent statement of the objective used by the module. */
function objective(x: number): number {
    return (x - 11) * (x - 11) + 6 * Math.sin(x * 0.8) + 0.2 * x;
}

/** Brute-force oracle: the global minimum over the whole domain. */
function bruteForceMinimum(): number {
    let best = 0;
    for (let x = 1; x < SIZE; x += 1) {
        if (objective(x) < objective(best)) {
            best = x;
        }
    }
    return best;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Multi-Verse Optimizer", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(10);
        checkShape(frames);
    });

    it("keeps universes in range and the rates bounded", () => {
        for (const frame of collect()) {
            const best = frame.meta["best"] as number;
            expect(best).toBeGreaterThanOrEqual(0);
            expect(best).toBeLessThan(SIZE);
            expect(frame.meta["bestFitness"]).toBeCloseTo(objective(best), 10);
            for (const point of frame.meta["population"] as number[]) {
                expect(point).toBeGreaterThanOrEqual(0);
                expect(point).toBeLessThan(SIZE);
            }
            expect(frame.meta["wep"] as number).toBeGreaterThanOrEqual(0);
            expect(frame.meta["wep"] as number).toBeLessThanOrEqual(1);
            expect(frame.meta["tdr"] as number).toBeGreaterThanOrEqual(0);
            expect(frame.meta["tdr"] as number).toBeLessThanOrEqual(1);
        }
    });

    it("never worsens the recorded best", () => {
        let previous = Number.POSITIVE_INFINITY;
        for (const frame of collect()) {
            const value = frame.meta["bestFitness"] as number;
            expect(value).toBeLessThanOrEqual(previous + 1e-12);
            previous = value;
        }
    });

    it("matches a brute-force oracle on the default landscape", () => {
        const oracle = bruteForceMinimum();
        const frames = collect();
        const best = frames[frames.length - 1]?.meta["best"] as number;
        expect(best).toBe(oracle);
        expect(objective(best)).toBeCloseTo(objective(oracle), 10);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ universes: 5, iterations: 6, seed: 9 }))).toBe(
            JSON.stringify(collect({ universes: 5, iterations: 6, seed: 9 })),
        );
    });
});
