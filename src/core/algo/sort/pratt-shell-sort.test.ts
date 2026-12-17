/**
 * pratt-shell-sort.test.ts – Property checks against an independent sort.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pratt-shell-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(typeof frame.description).toBe("string");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.meta).toBeDefined();
    });
}

function checkEveryLineReferenced(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Pratt Shell Sort", () => {
    it("exposes the documented frame shape on the default input", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
    });

    it("matches an independent sort across edge cases", () => {
        const cases: number[][] = [
            [],
            [1],
            [2, 1],
            [3, 1, 2, 1],
            [5, 4, 3, 2, 1],
            [0, -3, 7, -3, 2],
            [1, 1, 1],
            [9, 8, 7, 6, 5, 4, 3, 2, 1],
        ];
        for (const values of cases) {
            const frames = collect(values);
            checkShape(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["sorted"]).toEqual([...values].sort((a, b) => a - b));
        }
    });

    it("uses a descending 3-smooth gap sequence", () => {
        const frames = collect(mod.defaultInput);
        const gaps = frames
            .filter((frame) => frame.codeLineNumber === 1)
            .map((frame) => frame.meta["gap"] as number);
        expect(gaps.length).toBeGreaterThan(0);
        for (let i = 1; i < gaps.length; i += 1) {
            expect(gaps[i]).toBeLessThan(gaps[i - 1] as number);
        }
        for (const gap of gaps) {
            let rest = gap;
            while (rest % 2 === 0) rest /= 2;
            while (rest % 3 === 0) rest /= 3;
            expect(rest).toBe(1);
        }
        expect(gaps[gaps.length - 1]).toBe(1);
    });

    it("is deterministic across two runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
