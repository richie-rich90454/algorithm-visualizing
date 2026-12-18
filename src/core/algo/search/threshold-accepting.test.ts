/**
 * threshold-accepting.test.ts – Brute-force oracle, frame contract, determinism.
 *
 * The oracle scans the same continuous objective on a dense grid, independent
 * of the module's walk, and reports the global minimum value.
 */

import { describe, expect, it } from "vitest";
import thresholdAccepting from "./threshold-accepting";

function collect(input: unknown) {
    return [...thresholdAccepting.run(input)];
}

const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

/** Independent oracle: dense grid scan of the objective. */
function oracleMinimum(): number {
    let best = Infinity;
    for (let i = 0; i <= 10000; i += 1) {
        best = Math.min(best, objective(i / 1000));
    }
    return best;
}

describe("ThresholdAccepting", () => {
    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const frames = collect(thresholdAccepting.defaultInput);
        const lineCount = thresholdAccepting.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(10);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(21);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toEqual([]);
            frame.entities.forEach((entity) => {
                expect(entity.type).toBe("bar");
                expect(Number.isFinite(entity.value as number)).toBe(true);
            });
        });
    });

    it("never worsens the best objective and gets close to the oracle", () => {
        const frames = collect(thresholdAccepting.defaultInput);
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
        const used = new Set(
            collect(thresholdAccepting.defaultInput).map((frame) => frame.codeLineNumber),
        );
        const lineCount = thresholdAccepting.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic for the same seed and differs across seeds", () => {
        const first = collect(thresholdAccepting.defaultInput);
        const second = collect(thresholdAccepting.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));

        const other = collect({ iterations: 20, seed: 987654 });
        expect(other.map((frame) => frame.meta.best)).not.toEqual(
            first.map((frame) => frame.meta.best),
        );
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of thresholdAccepting.run(thresholdAccepting.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});
