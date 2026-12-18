/**
 * big-bang-big-crunch.test.ts – Oracle, frame contract, determinism.
 *
 * The oracle is a dense grid scan of the objective, independent of the
 * crunch-and-bang iteration under test.
 */

import { describe, expect, it } from "vitest";
import bbbc from "./big-bang-big-crunch";

function collect(input: unknown) {
    return [...bbbc.run(input)];
}

const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

function oracleMinimum(): number {
    let best = Infinity;
    for (let i = 0; i <= 10000; i += 1) {
        best = Math.min(best, objective(i / 1000));
    }
    return best;
}

describe("BigBangBigCrunch", () => {
    it("emits well-formed frames with in-range code lines", () => {
        const frames = collect(bbbc.defaultInput);
        const lineCount = bbbc.pseudocode?.length ?? 0;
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

    it("converges near the oracle minimum", () => {
        const frames = collect(bbbc.defaultInput);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        expect(Math.abs((last.meta.best as number) - 3)).toBeLessThanOrEqual(1);
        expect(last.meta.bestObjective as number).toBeLessThanOrEqual(oracleMinimum() + 1);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(bbbc.defaultInput).map((frame) => frame.codeLineNumber));
        const lineCount = bbbc.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic for the same seed and differs across seeds", () => {
        const first = collect(bbbc.defaultInput);
        const second = collect(bbbc.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));

        const other = collect({ cycles: 12, population: 6, seed: 987654 });
        expect(other.map((frame) => frame.meta.best)).not.toEqual(
            first.map((frame) => frame.meta.best),
        );
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of bbbc.run(bbbc.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});
