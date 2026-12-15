/** Round-trip oracle, frame shape, line coverage, determinism, and termination for base36. */
import { describe, expect, it } from "vitest";
import mod from "./base36-encoding";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Base36 Encoding", () => {
    for (const value of [0, 1, 35, 36, 1234, 123456789, 2 ** 40 + 7]) {
        it(`matches the platform oracle for ${value}`, () => {
            const frames = [...mod.run({ value })];
            checkFrames(frames, value > 0);
            const expected = value.toString(36);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["encoded"]).toBe(expected);
            expect(final?.["decoded"]).toBe(Number.parseInt(expected, 36));
            expect(final?.["decoded"]).toBe(value);
        });
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
