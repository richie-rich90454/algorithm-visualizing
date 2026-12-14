/** Independent Tribonacci oracle, frame shape, line coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./tribonacci-numbers";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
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

function oracle(n: number): number[] {
    if (n === 0) return [0];
    if (n === 1) return [0, 1];
    const sequence = [0, 1, 1];
    for (let i = 3; i <= n; i += 1) {
        sequence.push((sequence[i - 1] ?? 0) + (sequence[i - 2] ?? 0) + (sequence[i - 3] ?? 0));
    }
    return sequence;
}

describe("Tribonacci Numbers", () => {
    for (const n of [0, 1, 2, 5, 12, 20]) {
        it(`matches the oracle for n = ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames, n >= 3);
            const expected = oracle(n);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["sequence"]).toEqual(expected);
            expect((final?.["sequence"] as number[]).length).toBe(n + 1);
            expect((final?.["sequence"] as number[])[n]).toBe(expected[n]);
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
