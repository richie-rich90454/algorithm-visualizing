import { describe, expect, it } from "vitest";
import mod from "./2048-expectimax-dp";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalValue(input: unknown): number {
    const frames = collect(input);
    return Number(frames[frames.length - 1]?.meta.value);
}

describe("Expectimax2048Dp", () => {
    it("matches hand-computed shallow values", () => {
        const board = [
            [2, 2, 0, 0],
            [0, 0, 0, 0],
            [0, 0, 0, 0],
            [0, 0, 0, 0],
        ];
        // Depth 0 is the heuristic: 2 + 2 + 12·14 = 172.
        expect(finalValue({ board, depth: 0 })).toBe(172);
        // Depth 1: slide left or right gains 4, then the heuristic of [4,0,0,0] is 4 + 12·15.
        expect(finalValue({ board, depth: 1 })).toBe(188);
    });

    it("emits well-formed frames for every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(16);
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
        expect(first.map((frame) => [frame.stepNumber, frame.codeLineNumber, frame.description])).toEqual(
            second.map((frame) => [frame.stepNumber, frame.codeLineNumber, frame.description]),
        );
    });
});
