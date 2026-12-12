import { describe, expect, it } from "vitest";
import mod from "./container-relocation-dp";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalAnswer(input: unknown): number {
    const frames = collect(input);
    return Number(frames[frames.length - 1]?.meta.answer);
}

describe("ContainerRelocationDp", () => {
    it("matches hand-checked relocation counts", () => {
        expect(finalAnswer({ stacks: [[1], [2]], targets: [1, 2] })).toBe(0);
        expect(finalAnswer({ stacks: [[3, 1, 2], [4], [5]], targets: [1, 2, 3, 4, 5] })).toBe(1);
        // C1 must move off C2, then off C3: two relocations.
        expect(finalAnswer({ stacks: [[2, 1], [3]], targets: [2, 3, 1] })).toBe(2);
    });

    it("emits well-formed frames for every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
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
