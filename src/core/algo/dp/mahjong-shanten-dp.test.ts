import { describe, expect, it } from "vitest";
import mod from "./mahjong-shanten-dp";

function collect(input: unknown) {
    const frames = [...mod.run(input)];
    return frames;
}

describe("MahjongShantenDp", () => {
    it("reports known shanten values", () => {
        const last = (input: unknown) => {
            const frames = collect(input);
            const final = frames[frames.length - 1];
            return Number(final?.meta.shanten);
        };
        // Three melds, a pair, and a floating tile: one tile from ready.
        expect(last({ hand: [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 8] })).toBe(1);
        // Three melds, a pair, and a partial: ready hand.
        expect(last({ hand: [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 0, 1] })).toBe(0);
        // A complete 14-tile hand is a win, shanten -1.
        expect(last({ hand: [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 7, 8, 8] })).toBe(-1);
        // No pair, no run, no triplet anywhere.
        expect(
            last({ hand: [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 28, 29, 30] }),
        ).toBe(8);
    });

    it("emits well-formed frames for every pseudocode line", () => {
        const frames = collect({ hand: [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 8] });
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.meta).toBeTypeOf("object");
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
        expect(first.map((frame) => [frame.stepNumber, frame.codeLineNumber, frame.description])).toEqual(
            second.map((frame) => [frame.stepNumber, frame.codeLineNumber, frame.description]),
        );
    });
});
