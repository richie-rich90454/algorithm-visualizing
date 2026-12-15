/** Independent set enumeration, frame shape, determinism, and termination for Leyland numbers. */
import { describe, expect, it } from "vitest";
import mod from "./leyland-numbers";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function reference(limit: number): number[] {
    const values = new Set<number>();
    for (let x = 2; x <= limit; x += 1) {
        for (let y = x; y <= limit; y += 1) values.add(x ** y + y ** x);
    }
    return [...values].sort((a, b) => a - b);
}

describe("Leyland Numbers", () => {
    for (const limit of [4, 2, 3, 5, 8]) {
        it(`matches the reference set for limit ${limit}`, () => {
            const frames = [...mod.run({ limit })];
            checkFrames(frames, limit === 4);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["sorted"]).toEqual(reference(limit));
            expect(final?.["count"]).toBe(reference(limit).length);
        });
    }

    it("deduplicates repeated values", () => {
        const frames = [...mod.run({ limit: 6 })];
        const sorted = frames[frames.length - 1]?.meta["sorted"] as number[];
        expect(new Set(sorted).size).toBe(sorted.length);
    });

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
