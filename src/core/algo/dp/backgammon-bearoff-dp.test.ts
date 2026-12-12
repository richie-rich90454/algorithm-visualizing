import { describe, expect, it } from "vitest";
import mod from "./backgammon-bearoff-dp";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalValue(input: unknown): number {
    const frames = collect(input);
    const final = frames[frames.length - 1];
    return Number(final?.meta.expectedRolls);
}

describe("BackgammonBearoffDp", () => {
    it("matches hand-computed expected values", () => {
        // One checker always bears off on the first roll.
        expect(finalValue({ checkers: [1, 0, 0, 0, 0, 0] })).toBeCloseTo(1, 10);
        expect(finalValue({ checkers: [0, 1, 0, 0, 0, 0] })).toBeCloseTo(1, 10);
        // Three checkers on point 1: doubles finish at once, every other roll leaves one checker.
        // E = 1 + (30·1 + 6·0) / 36 = 11/6.
        expect(finalValue({ checkers: [3, 0, 0, 0, 0, 0] })).toBeCloseTo(11 / 6, 10);
    });

    it("emits well-formed frames for every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(7);
            expect(frame.edges).toEqual([]);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line), `missing frame for pseudocode line ${line}`).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => [frame.stepNumber, frame.description])).toEqual(
            second.map((frame) => [frame.stepNumber, frame.description]),
        );
    });
});
