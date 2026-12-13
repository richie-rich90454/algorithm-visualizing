/**
 * moth-flame-optimization.test.ts - Grid oracle, frame shape, termination, and
 * determinism for Moth-Flame Optimization.
 */

import { describe, expect, it } from "vitest";
import mod from "./moth-flame-optimization";

const LOW = 0;
const HIGH = 10;
const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

/** Independent oracle: the best value on a fine grid over the interval. */
function gridMinimum(): number {
    let best = Number.POSITIVE_INFINITY;
    for (let x = LOW; x <= HIGH; x += 0.01) {
        best = Math.min(best, objective(x));
    }
    return best;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("MothFlameOptimization", () => {
    it("produces well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(10);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            frame.entities.forEach((entity) => {
                expect(entity.type).toBe("bar");
                const value = entity.value as number;
                expect(Number.isFinite(value)).toBe(true);
                expect(value).toBeGreaterThanOrEqual(LOW);
                expect(value).toBeLessThanOrEqual(HIGH);
            });
        });
    });

    it("converges near the analytic minimum", () => {
        const last = collect(mod.defaultInput).at(-1)!;
        const bestObjective = last.meta.bestObjective as number;
        expect(bestObjective).toBeGreaterThanOrEqual(0.5 - 1e-9);
        expect(bestObjective).toBeLessThanOrEqual(gridMinimum() + 0.2);
    });

    it("never worsens the recorded best objective", () => {
        let previous = Number.POSITIVE_INFINITY;
        for (const frame of collect(mod.defaultInput)) {
            const value = frame.meta.bestObjective as number;
            expect(value).toBeLessThanOrEqual(previous + 1e-9);
            previous = value;
        }
    });

    it("shrinks the flame count over the run", () => {
        const counts = collect(mod.defaultInput)
            .filter((frame) => frame.meta.flameCount !== undefined)
            .map((frame) => frame.meta.flameCount as number);
        expect(counts.length).toBeGreaterThan(0);
        expect(counts[0]).toBe(8);
        expect(counts[counts.length - 1]).toBe(1);
        for (let index = 1; index < counts.length; index += 1) {
            expect(counts[index]).toBeLessThanOrEqual(counts[index - 1] as number);
        }
    });

    it("is deterministic for one seed and varies across seeds", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );

        const other = collect({ moths: 8, iterations: 24, seed: 987654 });
        expect(other.map((frame) => frame.meta.bestObjective)).not.toEqual(
            first.map((frame) => frame.meta.bestObjective),
        );
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        const expected = (mod.pseudocode ?? []).map((_, index) => index);
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual(expected);
    });
});
