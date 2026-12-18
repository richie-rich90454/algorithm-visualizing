/**
 * biogeography-based-optimization.test.ts – Oracle, frame contract, determinism.
 *
 * The oracle is a dense grid scan of the objective, independent of the
 * migration and mutation logic under test.
 */

import { describe, expect, it } from "vitest";
import bbo from "./biogeography-based-optimization";

function collect(input: unknown) {
    return [...bbo.run(input)];
}

const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

function oracleMinimum(): number {
    let best = Infinity;
    for (let i = 0; i <= 10000; i += 1) {
        best = Math.min(best, objective(i / 1000));
    }
    return best;
}

describe("BiogeographyBasedOptimization", () => {
    it("emits well-formed frames with in-range code lines", () => {
        const frames = collect(bbo.defaultInput);
        const lineCount = bbo.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(10);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(6);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toEqual([]);
            frame.entities.forEach((entity) => {
                expect(entity.type).toBe("bar");
                expect(entity.value as number).toBeGreaterThanOrEqual(0);
                expect(entity.value as number).toBeLessThanOrEqual(10);
            });
        });
    });

    it("never worsens the best objective and approaches the oracle", () => {
        const frames = collect(bbo.defaultInput);
        let best = Infinity;
        for (const frame of frames) {
            const value = frame.meta.bestObjective as number;
            expect(value).toBeLessThanOrEqual(best + 1e-9);
            best = Math.min(best, value);
        }
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        expect(Math.abs((last.meta.best as number) - 3)).toBeLessThanOrEqual(1);
        expect(last.meta.bestObjective as number).toBeLessThanOrEqual(oracleMinimum() + 1);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(bbo.defaultInput).map((frame) => frame.codeLineNumber));
        const lineCount = bbo.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic for the same seed and differs across seeds", () => {
        const first = collect(bbo.defaultInput);
        const second = collect(bbo.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));

        const other = collect({ generations: 12, population: 6, seed: 987654 });
        expect(other.map((frame) => frame.meta.best)).not.toEqual(
            first.map((frame) => frame.meta.best),
        );
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of bbo.run(bbo.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});
